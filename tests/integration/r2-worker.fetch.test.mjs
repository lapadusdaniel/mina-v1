import assert from 'node:assert/strict'
import test from 'node:test'

import worker from '../../worker/r2-worker.js'

function createMemoryBucket(seed = {}) {
  const store = new Map(Object.entries(seed))

  return {
    _store: store,
    async get(key) {
      const found = store.get(key)
      if (!found) return null
      return {
        body: found.body,
        httpMetadata: { contentType: found.contentType || 'application/octet-stream' },
      }
    },
    async put(key, body, opts = {}) {
      const buffer = body instanceof Uint8Array ? body : new Uint8Array([1])
      store.set(key, {
        body: buffer,
        contentType: opts?.httpMetadata?.contentType || 'application/octet-stream',
      })
    },
    async delete(key) {
      store.delete(key)
    },
    async list({ prefix, cursor } = {}) {
      const all = [...store.entries()]
        .filter(([key]) => String(key).startsWith(prefix || ''))
        .map(([key, value]) => ({
          key,
          size: value.body?.byteLength || value.body?.length || 0,
          uploaded: new Date('2026-01-01T00:00:00.000Z'),
        }))

      return {
        objects: all,
        truncated: false,
        cursor: cursor || undefined,
      }
    },
  }
}

function createWorkerEnv(overrides = {}) {
  return {
    FIREBASE_API_KEY: 'fake-key',
    FIREBASE_PROJECT_ID: 'fake-project',
    B2_ENDPOINT: 's3.test.example',
    B2_BUCKET_NAME: 'fake-bucket',
    B2_KEY_ID: 'fake-key-id',
    B2_APPLICATION_KEY: 'fake-application-key',
    STORAGE_SYNC_SECRET: 'test-storage-sync-secret',
    ...overrides,
  }
}

function toFirestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null }
  if (typeof value === 'string') return { stringValue: value }
  if (typeof value === 'boolean') return { booleanValue: value }
  if (typeof value === 'number') {
    if (Number.isInteger(value)) return { integerValue: String(value) }
    return { doubleValue: value }
  }
  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map((item) => toFirestoreValue(item)),
      },
    }
  }
  if (typeof value === 'object') {
    const fields = {}
    for (const [k, v] of Object.entries(value)) {
      fields[k] = toFirestoreValue(v)
    }
    return { mapValue: { fields } }
  }
  return { stringValue: String(value) }
}

function toFirestoreDoc(name, data) {
  const fields = {}
  for (const [k, v] of Object.entries(data || {})) {
    fields[k] = toFirestoreValue(v)
  }
  return { name, fields }
}

function createFirebaseFetchStub({
  tokenToUid = {},
  tokenEmailVerified = {},
  galleryOwnerById = {},
  galleryDataById = {},
  adminOverridesByUid = {},
  usersByUid = {},
  subscriptionsByUid = {},
  b2Store = new Map(),
  storageSyncSecret = 'test-storage-sync-secret',
  galleryUnlockTokensById = {},
} = {}) {
  return async function fetchStub(url, options = {}) {
    const u = String(url)
    const method = String(options.method || 'GET').toUpperCase()

    if (u.includes('cloudfunctions.net/updateStorageUsed') && method === 'POST') {
      const requestHeaders = new Headers(options.headers || {})
      const providedSecret = requestHeaders.get('X-Worker-Secret') || ''
      if (!providedSecret || providedSecret !== storageSyncSecret) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    if (u.includes('cloudfunctions.net/verifyGalleryMediaAccess') && method === 'POST') {
      const requestHeaders = new Headers(options.headers || {})
      const providedSecret = requestHeaders.get('X-Worker-Secret') || ''
      if (!providedSecret || providedSecret !== storageSyncSecret) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        })
      }

      const payload = JSON.parse(options.body || '{}')
      const galleryData = galleryDataById[payload.galleryId] || {}
      const expectedShareHash = String(galleryData.publicShareTokenHash || '')
      const shareRequired = galleryData.publicShareRequired === true || !!expectedShareHash
      const incomingShareHash = payload.shareToken ? await sha256Hex(payload.shareToken) : ''
      const passwordProtected = galleryData?.settings?.privacy?.passwordProtected === true
      const expectedUnlockToken = String(galleryUnlockTokensById[payload.galleryId] || '')
      const allowed = (!shareRequired || incomingShareHash === expectedShareHash)
        && (!passwordProtected || (
          !!expectedUnlockToken
          && payload.unlockToken === expectedUnlockToken
        ))

      return new Response(JSON.stringify(allowed ? { ok: true } : { error: 'Forbidden' }), {
        status: allowed ? 200 : 403,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    if (u.startsWith('https://fake-bucket.s3.test.example')) {
      const parsedUrl = new URL(u)
      const isList = parsedUrl.searchParams.get('list-type') === '2'

      if (method === 'GET' && isList) {
        const prefix = parsedUrl.searchParams.get('prefix') || ''
        const contents = [...b2Store.entries()]
          .filter(([key]) => key.startsWith(prefix))
          .map(([key, value]) => {
            const size = value.body?.byteLength || value.body?.length || 0
            return `<Contents><Key>${key}</Key><LastModified>2026-01-01T00:00:00.000Z</LastModified><Size>${size}</Size></Contents>`
          })
          .join('')
        return new Response(
          `<ListBucketResult>${contents}<IsTruncated>false</IsTruncated></ListBucketResult>`,
          { status: 200, headers: { 'Content-Type': 'application/xml' } }
        )
      }

      const key = decodeURIComponent(parsedUrl.pathname.slice(1))
      const existing = b2Store.get(key)

      if (method === 'GET') {
        if (!existing) return new Response('Not found', { status: 404 })
        return new Response(existing.body, {
          status: 200,
          headers: { 'Content-Type': existing.contentType || 'application/octet-stream' },
        })
      }
      if (method === 'HEAD') {
        if (!existing) return new Response(null, { status: 404 })
        const size = existing.body?.byteLength || existing.body?.length || 0
        return new Response(null, {
          status: 200,
          headers: {
            'Content-Length': String(size),
            'Content-Type': existing.contentType || 'application/octet-stream',
          },
        })
      }
      if (method === 'PUT') {
        const body = new Uint8Array(await new Response(options.body).arrayBuffer())
        b2Store.set(key, {
          body,
          contentType: options.headers?.['content-type'] || options.headers?.get?.('content-type') || 'application/octet-stream',
        })
        return new Response('', { status: 200 })
      }
      if (method === 'DELETE') {
        b2Store.delete(key)
        return new Response('', { status: 204 })
      }
    }

    if (u.includes('identitytoolkit.googleapis.com') && u.includes('accounts:lookup')) {
      const parsed = JSON.parse(options.body || '{}')
      const uid = tokenToUid[parsed.idToken]
      if (!uid) {
        return new Response(JSON.stringify({ users: [] }), { status: 400, headers: { 'Content-Type': 'application/json' } })
      }
      return new Response(JSON.stringify({
        users: [{
          localId: uid,
          emailVerified: tokenEmailVerified[parsed.idToken] !== false,
        }],
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    if (u.includes('firestore.googleapis.com') && u.includes('/documents:runQuery') && method === 'POST') {
      const parsed = JSON.parse(options.body || '{}')
      const queryUid = parsed?.structuredQuery?.where?.fieldFilter?.value?.stringValue || ''
      const results = Object.entries(galleryOwnerById)
        .filter(([, ownerUid]) => ownerUid === queryUid)
        .map(([galleryId, ownerUid]) => ({
          document: toFirestoreDoc(
            `projects/fake-project/databases/(default)/documents/galerii/${galleryId}`,
            { userId: ownerUid }
          ),
        }))
      return new Response(JSON.stringify(results), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    if (u.includes('firestore.googleapis.com') && u.includes('/documents/adminOverrides/')) {
      const uid = decodeURIComponent((u.match(/\/documents\/adminOverrides\/([^/?]+)/) || [])[1] || '')
      const data = adminOverridesByUid[uid]
      if (!data) return new Response('Not found', { status: 404 })
      return new Response(
        JSON.stringify(toFirestoreDoc(`projects/fake-project/databases/(default)/documents/adminOverrides/${uid}`, data)),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }

    if (u.includes('firestore.googleapis.com') && u.includes('/documents/users/')) {
      const uid = decodeURIComponent((u.match(/\/documents\/users\/([^/?]+)/) || [])[1] || '')
      const data = usersByUid[uid]
      if (!data) return new Response('Not found', { status: 404 })
      return new Response(
        JSON.stringify(toFirestoreDoc(`projects/fake-project/databases/(default)/documents/users/${uid}`, data)),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }

    if (u.includes('firestore.googleapis.com') && u.includes('/documents/customers/') && u.includes('/subscriptions')) {
      const uid = decodeURIComponent((u.match(/\/documents\/customers\/([^/]+)\/subscriptions/) || [])[1] || '')
      const docs = (subscriptionsByUid[uid] || []).map((sub, idx) =>
        toFirestoreDoc(
          `projects/fake-project/databases/(default)/documents/customers/${uid}/subscriptions/sub-${idx + 1}`,
          sub
        )
      )
      return new Response(JSON.stringify({ documents: docs }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }

    if (u.includes('firestore.googleapis.com') && u.includes('/documents/galerii/')) {
      const galleryId = decodeURIComponent((u.match(/\/documents\/galerii\/([^/?]+)/) || [])[1] || '')
      const ownerUid = galleryOwnerById[galleryId]
      const galleryData = galleryDataById[galleryId]
      const authHeader = new Headers(options.headers || {}).get('Authorization') || ''
      const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : ''
      const requesterUid = tokenToUid[idToken]
      if (ownerUid && requesterUid && requesterUid !== ownerUid) {
        return new Response('Forbidden', { status: 403 })
      }
      if (!ownerUid && !galleryData) {
        return new Response('Not found', { status: 404 })
      }
      return new Response(
        JSON.stringify(
          toFirestoreDoc(`projects/fake-project/databases/(default)/documents/galerii/${galleryId}`, {
            ...(ownerUid ? { userId: ownerUid } : {}),
            ...(galleryData || {}),
          })
        ),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }

    return new Response('Unhandled fetch URL', { status: 500 })
  }
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(value || '')))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

test('GET list allows public gallery originals prefix', async () => {
  const originalFetch = globalThis.fetch
  const galleryId = 'g-public'
  const key = `galerii/${galleryId}/originals/a.jpg`
  const b2Store = new Map([[key, { body: new Uint8Array([1, 2, 3]), contentType: 'image/jpeg' }]])
  globalThis.fetch = createFirebaseFetchStub({
    galleryDataById: { [galleryId]: { statusActiv: true, publicShareRequired: false } },
    b2Store,
  })

  try {
    const req = new Request(`https://worker.example/?prefix=${encodeURIComponent(`galerii/${galleryId}/originals/`)}`)
    const res = await worker.fetch(req, createWorkerEnv())

    assert.equal(res.status, 200)
    const json = await res.json()
    assert.equal(Array.isArray(json), true)
    assert.equal(json.length, 1)
    assert.equal(json[0].key, key)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('GET is blocked with 429 when READ_RATE_LIMITER rejects the request', async () => {
  const env = {
    READ_RATE_LIMITER: {
      async limit() {
        return { success: false }
      },
    },
    R2_BUCKET: createMemoryBucket(),
  }

  const req = new Request('https://worker.example/galerii/g1/originals/a.jpg')
  const res = await worker.fetch(req, env)

  assert.equal(res.status, 429)
  assert.equal(res.headers.get('Retry-After'), '60')
})

test('PUT is blocked with 429 when WRITE_RATE_LIMITER rejects the request', async () => {
  const env = {
    WRITE_RATE_LIMITER: {
      async limit() {
        return { success: false }
      },
    },
    R2_BUCKET: createMemoryBucket(),
  }

  const req = new Request('https://worker.example/galerii/g1/originals/a.jpg', {
    method: 'PUT',
    body: new Uint8Array([1, 2, 3]),
  })
  const res = await worker.fetch(req, env)

  assert.equal(res.status, 429)
  assert.equal(res.headers.get('Retry-After'), '60')
})

test('PUT without auth is rejected with 401', async () => {
  const env = {
    FIREBASE_API_KEY: 'fake-key',
    FIREBASE_PROJECT_ID: 'fake-project',
    R2_BUCKET: createMemoryBucket(),
  }

  const req = new Request('https://worker.example/galerii/g1/originals/new.jpg', {
    method: 'PUT',
    headers: { 'Content-Type': 'image/jpeg' },
    body: new Uint8Array([1, 2, 3]),
  })

  const res = await worker.fetch(req, env)
  assert.equal(res.status, 401)
})

test('PUT with non-owner token is rejected with 403', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = createFirebaseFetchStub({
    tokenToUid: { ownerToken: 'owner-uid', otherToken: 'other-uid' },
    galleryOwnerById: { g1: 'owner-uid' },
  })

  try {
    const env = createWorkerEnv()

    const req = new Request('https://worker.example/galerii/g1/originals/new.jpg', {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer otherToken',
        'Content-Type': 'image/jpeg',
      },
      body: new Uint8Array([1, 2, 3]),
    })

    const res = await worker.fetch(req, env)
    assert.equal(res.status, 403)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('PUT with unverified email is rejected with 403 before upload', async () => {
  const originalFetch = globalThis.fetch
  const b2Store = new Map()
  globalThis.fetch = createFirebaseFetchStub({
    tokenToUid: { unverifiedToken: 'owner-uid' },
    tokenEmailVerified: { unverifiedToken: false },
    galleryOwnerById: { g1: 'owner-uid' },
    b2Store,
  })

  try {
    const req = new Request('https://worker.example/galerii/g1/originals/new.jpg', {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer unverifiedToken',
        'Content-Type': 'image/jpeg',
      },
      body: new Uint8Array([1, 2, 3]),
    })

    const res = await worker.fetch(req, createWorkerEnv())
    assert.equal(res.status, 403)
    assert.match(await res.text(), /Confirmă adresa de email/)
    assert.equal(b2Store.size, 0)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('PUT with owner token succeeds and writes object', async () => {
  const originalFetch = globalThis.fetch
  const b2Store = new Map()
  globalThis.fetch = createFirebaseFetchStub({
    tokenToUid: { ownerToken: 'owner-uid' },
    galleryOwnerById: { g1: 'owner-uid' },
    b2Store,
  })

  try {
    const env = createWorkerEnv()

    const req = new Request('https://worker.example/galerii/g1/originals/new.jpg', {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ownerToken',
        'Content-Type': 'image/jpeg',
      },
      body: new Uint8Array([9, 8, 7]),
    })

    const res = await worker.fetch(req, env)
    assert.equal(res.status, 200)
    assert.equal(b2Store.has('galerii/g1/originals/new.jpg'), true)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('PUT fails closed and removes the object when storage sync secret is missing', async () => {
  const originalFetch = globalThis.fetch
  const b2Store = new Map()
  globalThis.fetch = createFirebaseFetchStub({
    tokenToUid: { ownerToken: 'owner-uid' },
    galleryOwnerById: { g1: 'owner-uid' },
    b2Store,
  })

  try {
    const env = createWorkerEnv({ STORAGE_SYNC_SECRET: '' })
    const req = new Request('https://worker.example/galerii/g1/originals/no-secret.jpg', {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ownerToken',
        'Content-Type': 'image/jpeg',
      },
      body: new Uint8Array([9, 8, 7]),
    })

    const res = await worker.fetch(req, env)
    assert.equal(res.status, 500)
    assert.match(await res.text(), /Storage sync failed/)
    assert.equal(b2Store.has('galerii/g1/originals/no-secret.jpg'), false)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('PUT fails closed and removes the object when storage sync secret is rejected', async () => {
  const originalFetch = globalThis.fetch
  const b2Store = new Map()
  globalThis.fetch = createFirebaseFetchStub({
    tokenToUid: { ownerToken: 'owner-uid' },
    galleryOwnerById: { g1: 'owner-uid' },
    b2Store,
    storageSyncSecret: 'expected-storage-sync-secret',
  })

  try {
    const env = createWorkerEnv({ STORAGE_SYNC_SECRET: 'wrong-storage-sync-secret' })
    const req = new Request('https://worker.example/galerii/g1/originals/wrong-secret.jpg', {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ownerToken',
        'Content-Type': 'image/jpeg',
      },
      body: new Uint8Array([9, 8, 7]),
    })

    const res = await worker.fetch(req, env)
    assert.equal(res.status, 500)
    assert.match(await res.text(), /Storage sync failed/)
    assert.equal(b2Store.has('galerii/g1/originals/wrong-secret.jpg'), false)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('PUT is rejected with 403 when storage quota is exceeded', async () => {
  const originalFetch = globalThis.fetch
  const quotaUid = 'owner-uid-quota'
  const quotaGalleryId = 'g-quota'
  const b2Store = new Map()
  globalThis.fetch = createFirebaseFetchStub({
    tokenToUid: { ownerTokenQuota: quotaUid },
    galleryOwnerById: { [quotaGalleryId]: quotaUid },
    usersByUid: {
      [quotaUid]: { plan: 'Free' },
    },
    b2Store,
  })

  try {
    const env = createWorkerEnv({
      STORAGE_LIMIT_FREE_GB: '0.000000001',
    })

    const req = new Request(`https://worker.example/galerii/${quotaGalleryId}/originals/new.jpg`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer ownerTokenQuota',
        'Content-Type': 'image/jpeg',
      },
      body: new Uint8Array([9, 8, 7]),
    })

    const res = await worker.fetch(req, env)
    assert.equal(res.status, 403)
    assert.equal(await res.text(), 'Quota Exceeded')
    assert.equal(b2Store.has(`galerii/${quotaGalleryId}/originals/new.jpg`), false)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('GET list enforces share token when gallery is protected', async () => {
  const originalFetch = globalThis.fetch
  const galleryId = 'g-protected'
  const token = 'public-token-123'
  const tokenHash = await sha256Hex(token)
  const key = `galerii/${galleryId}/originals/a.jpg`
  const b2Store = new Map([[key, { body: new Uint8Array([1, 2, 3]), contentType: 'image/jpeg' }]])
  globalThis.fetch = createFirebaseFetchStub({
    galleryDataById: {
      [galleryId]: {
        statusActiv: true,
        publicShareRequired: true,
        publicShareTokenHash: tokenHash,
      },
    },
    b2Store,
  })

  try {
    const env = createWorkerEnv()
    const prefix = `galerii/${galleryId}/originals/`

    const withoutToken = await worker.fetch(
      new Request(`https://worker.example/?prefix=${encodeURIComponent(prefix)}`),
      env
    )
    assert.equal(withoutToken.status, 403)

    const withToken = await worker.fetch(
      new Request(`https://worker.example/?prefix=${encodeURIComponent(prefix)}&st=${encodeURIComponent(token)}`),
      env
    )
    assert.equal(withToken.status, 200)
    const listed = await withToken.json()
    assert.equal(Array.isArray(listed), true)
    assert.equal(listed.length, 1)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('password-protected gallery media requires a valid unlock token', async () => {
  const originalFetch = globalThis.fetch
  const galleryId = 'g-password-protected'
  const unlockToken = 'signed-gallery-unlock-token'
  const key = `galerii/${galleryId}/originals/a.jpg`
  const prefix = `galerii/${galleryId}/originals/`
  const b2Store = new Map([[key, {
    body: new Uint8Array([1, 2, 3]),
    contentType: 'image/jpeg',
  }]])
  globalThis.fetch = createFirebaseFetchStub({
    galleryDataById: {
      [galleryId]: {
        statusActiv: true,
        publicShareRequired: false,
        settings: {
          privacy: {
            passwordProtected: true,
          },
        },
      },
    },
    galleryUnlockTokensById: {
      [galleryId]: unlockToken,
    },
    b2Store,
  })

  try {
    const env = createWorkerEnv()
    const withoutToken = await worker.fetch(
      new Request(`https://worker.example/?prefix=${encodeURIComponent(prefix)}`),
      env
    )
    assert.equal(withoutToken.status, 403)

    const withWrongToken = await worker.fetch(
      new Request(`https://worker.example/?prefix=${encodeURIComponent(prefix)}`, {
        headers: { 'X-Gallery-Unlock': 'wrong-token' },
      }),
      env
    )
    assert.equal(withWrongToken.status, 403)

    const withToken = await worker.fetch(
      new Request(`https://worker.example/?prefix=${encodeURIComponent(prefix)}`, {
        headers: { 'X-Gallery-Unlock': unlockToken },
      }),
      env
    )
    assert.equal(withToken.status, 200)
    assert.equal((await withToken.json()).length, 1)

    const objectWithoutToken = await worker.fetch(
      new Request(`https://worker.example/${key}`),
      env
    )
    assert.equal(objectWithoutToken.status, 403)

    const objectWithToken = await worker.fetch(
      new Request(`https://worker.example/${key}`, {
        headers: { 'X-Gallery-Unlock': unlockToken },
      }),
      env
    )
    assert.equal(objectWithToken.status, 200)
    assert.deepEqual(
      [...new Uint8Array(await objectWithToken.arrayBuffer())],
      [1, 2, 3]
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('password-protected media fails closed when the internal Worker secret is missing', async () => {
  const originalFetch = globalThis.fetch
  const galleryId = 'g-password-no-secret'
  globalThis.fetch = createFirebaseFetchStub({
    galleryDataById: {
      [galleryId]: {
        statusActiv: true,
        publicShareRequired: false,
        settings: { privacy: { passwordProtected: true } },
      },
    },
    galleryUnlockTokensById: {
      [galleryId]: 'signed-gallery-unlock-token',
    },
  })

  try {
    const prefix = `galerii/${galleryId}/originals/`
    const res = await worker.fetch(
      new Request(
        `https://worker.example/?prefix=${encodeURIComponent(prefix)}`,
        { headers: { 'X-Gallery-Unlock': 'signed-gallery-unlock-token' } }
      ),
      createWorkerEnv({ STORAGE_SYNC_SECRET: '' })
    )
    assert.equal(res.status, 403)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('POST /share-token creates token for owner', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, options = {}) => {
    const u = String(url)
    const method = String(options.method || 'GET').toUpperCase()

    if (u.includes('identitytoolkit.googleapis.com') && u.includes('accounts:lookup')) {
      return new Response(
        JSON.stringify({ users: [{ localId: 'owner-uid' }] }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }

    if (u.includes('firestore.googleapis.com') && u.includes('/documents/galerii/g1') && method === 'GET') {
      return new Response(
        JSON.stringify({
          fields: {
            userId: { stringValue: 'owner-uid' },
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    }

    if (u.includes('firestore.googleapis.com') && u.includes('/documents/galerii/g1') && method === 'PATCH') {
      return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }

    return new Response('Unhandled URL', { status: 500 })
  }

  try {
    const env = createWorkerEnv()

    const req = new Request('https://worker.example/share-token?galleryId=g1&ttlHours=12', {
      method: 'POST',
      headers: { Authorization: 'Bearer owner-token' },
    })

    const res = await worker.fetch(req, env)
    assert.equal(res.status, 200)
    const data = await res.json()
    assert.equal(typeof data.token, 'string')
    assert.equal(data.token.length > 20, true)
    assert.equal(typeof data.expiresAt, 'string')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('originals are blocked publicly when the photographer disabled downloads', async () => {
  const originalFetch = globalThis.fetch
  const galleryId = 'g-no-downloads'
  const ownerUid = 'owner-no-downloads'
  const originalKey = `galerii/${galleryId}/originals/a.jpg`
  const mediumKey = `galerii/${galleryId}/medium/a.webp`
  const b2Store = new Map([
    [originalKey, { body: new Uint8Array([1, 2, 3]), contentType: 'image/jpeg' }],
    [mediumKey, { body: new Uint8Array([4, 5]), contentType: 'image/webp' }],
  ])
  globalThis.fetch = createFirebaseFetchStub({
    tokenToUid: { ownerTokenNoDownloads: ownerUid },
    galleryOwnerById: { [galleryId]: ownerUid },
    galleryDataById: {
      [galleryId]: {
        statusActiv: true,
        publicShareRequired: false,
        settings: { main: { allowOriginalDownloads: false } },
      },
    },
    b2Store,
  })

  try {
    const env = createWorkerEnv()
    const publicOriginal = await worker.fetch(new Request(`https://worker.example/${originalKey}`), env)
    assert.equal(publicOriginal.status, 403)

    const publicMedium = await worker.fetch(new Request(`https://worker.example/${mediumKey}`), env)
    assert.equal(publicMedium.status, 200)

    const publicList = await worker.fetch(
      new Request(`https://worker.example/?prefix=${encodeURIComponent(`galerii/${galleryId}/originals/`)}`),
      env
    )
    assert.equal(publicList.status, 200)

    const ownerOriginal = await worker.fetch(new Request(`https://worker.example/${originalKey}`, {
      headers: { Authorization: 'Bearer ownerTokenNoDownloads' },
    }), env)
    assert.equal(ownerOriginal.status, 200)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('POST /presign is rejected when declared sizes exceed the remaining quota', async () => {
  const originalFetch = globalThis.fetch
  const uid = 'owner-presign-quota'
  const galleryId = 'g-presign-quota'
  globalThis.fetch = createFirebaseFetchStub({
    tokenToUid: { ownerTokenPresign: uid },
    galleryOwnerById: { [galleryId]: uid },
    usersByUid: { [uid]: { plan: 'Free', storageUsedBytes: 900 } },
  })

  try {
    const env = createWorkerEnv({ STORAGE_LIMIT_FREE_GB: String(1000 / (1024 ** 3)) })
    const presign = (maxBytes) => worker.fetch(new Request('https://worker.example/presign', {
      method: 'POST',
      headers: { Authorization: 'Bearer ownerTokenPresign', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        galleryId,
        files: [
          { key: `galerii/${galleryId}/originals/a.jpg`, contentType: 'image/jpeg', maxBytes },
          { key: `galerii/${galleryId}/medium/a.webp`, contentType: 'image/webp', maxBytes },
        ],
      }),
    }), env)

    const tooBig = await presign(500)
    assert.equal(tooBig.status, 403)
    assert.equal(await tooBig.text(), 'Quota Exceeded')

    const fits = await presign(50)
    assert.equal(fits.status, 200)
    const payload = await fits.json()
    assert.equal(payload.urls.length, 2)
  } finally {
    globalThis.fetch = originalFetch
  }
})
