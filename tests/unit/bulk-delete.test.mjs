import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import worker from '../../worker/r2-worker.js'
import { deleteRequestXml, failedKeysFromXml, photoFileKeys } from '../../worker/bulk-delete.js'
import { deletePhotosInGroups } from '../../src/modules/media/bulk-delete.js'

const env = {
  STORAGE_SYNC_SECRET: 'test-secret', FIREBASE_PROJECT_ID: 'p', FIREBASE_API_KEY: 'k',
  B2_ENDPOINT: 's3.us-east-005.backblazeb2.com', B2_BUCKET_NAME: 'b', B2_KEY_ID: 'id', B2_APPLICATION_KEY: 'app',
}
const original = (galleryId, n) => `galerii/${galleryId}/originals/1797970216669-${String(n).padStart(5, '0')}-A & B_${n}.jpg`

function setup(t, { owner = 'me', bulkStatus = 200, stuck = '', count = 3, galleryId = 'gal1' } = {}) {
  // Node has no MD5 in crypto.subtle; Cloudflare does.
  const digest = crypto.subtle.digest.bind(crypto.subtle)
  t.mock.method(crypto.subtle, 'digest', async (name, data) => (
    name === 'MD5' ? new Uint8Array(createHash('md5').update(data).digest()).buffer : digest(name, data)
  ))
  const keys = Array.from({ length: count }, (_, i) => original(galleryId, i))
  const stored = new Map([...keys.flatMap(photoFileKeys), `galerii/${galleryId}/originals/ramane.jpg`].map((key) => [key, 10]))
  const calls = { bulk: 0, single: 0, storage: [] }
  t.mock.method(globalThis, 'fetch', async (input, init = {}) => {
    const url = new URL(String(input))
    if (url.hostname === 'identitytoolkit.googleapis.com') return Response.json({ users: [{ localId: 'me' }] })
    if (url.hostname === 'firestore.googleapis.com') return Response.json({ fields: { userId: { stringValue: owner } } })
    if (url.pathname === '/updateStorageUsed') {
      calls.storage.push(JSON.parse(init.body).deltaBytes)
      return Response.json({ ok: true })
    }
    if (url.searchParams.has('list-type')) {
      return new Response(`<R>${[...stored].map(([key, size]) => `<Key>${key.replace(/&/g, '&amp;')}</Key><LastModified>2026-12-23T00:00:00Z</LastModified><Size>${size}</Size>`).join('')}<IsTruncated>false</IsTruncated></R>`)
    }
    if (url.searchParams.has('delete')) {
      calls.bulk += 1
      if (bulkStatus !== 200) return new Response('no', { status: bulkStatus })
      const wanted = [...init.body.matchAll(/<Key>(.*?)<\/Key>/g)].map((m) => m[1].replace(/&amp;/g, '&'))
      const failed = wanted.filter((key) => stuck && key.includes(stuck))
      wanted.filter((key) => !failed.includes(key)).forEach((key) => stored.delete(key))
      return new Response(`<DeleteResult>${failed.map((key) => `<Error><Key>${key.replace(/&/g, '&amp;')}</Key><Code>InternalError</Code></Error>`).join('')}</DeleteResult>`)
    }
    if (init.method === 'DELETE') {
      calls.single += 1
      const key = decodeURIComponent(url.pathname.slice(1))
      if (stuck && key.includes(stuck)) return new Response('no', { status: 500 })
      stored.delete(key)
      return new Response(null, { status: 204 })
    }
    return new Response('unexpected', { status: 500 })
  })
  const ask = (body, token = 'token') => worker.fetch(new Request('https://worker.test/delete-photos', {
    method: 'POST', body: JSON.stringify(body), headers: token ? { Authorization: `Bearer ${token}` } : {},
  }), env)
  return { keys, stored, calls, ask }
}

test('100 photos are deleted with one storage call, with all their files', async (t) => {
  const { keys, stored, calls, ask } = setup(t, { count: 100 })
  const response = await ask({ galleryId: 'gal1', keys })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { deleted: keys, bytes: 3000 })
  assert.deepEqual([...stored.keys()], ['galerii/gal1/originals/ramane.jpg'])
  assert.deepEqual(calls, { bulk: 1, single: 0, storage: [-3000] })
})

test('when the bulk call is refused, files are deleted one by one', async (t) => {
  const { keys, stored, calls, ask } = setup(t, { bulkStatus: 400 })
  assert.deepEqual((await (await ask({ galleryId: 'gal1', keys })).json()).deleted, keys)
  assert.equal(stored.size, 1)
  assert.equal(calls.single, 9)
})

test('a photo with a file that stays is reported as not deleted', async (t) => {
  const { keys, calls, ask } = setup(t, { stuck: 'medium/1797970216669-00001' })
  const result = await (await ask({ galleryId: 'gal1', keys })).json()
  assert.deepEqual(result.deleted, [keys[0], keys[2]])
  assert.equal(result.bytes, 80)
  assert.deepEqual(calls.storage, [-80])
})

test('only the owner can delete, and only originals of that gallery', async (t) => {
  const { keys, stored, ask } = setup(t, { owner: 'someone-else', galleryId: 'gal9' })
  assert.equal((await ask({ galleryId: 'gal9', keys })).status, 403)
  assert.equal((await ask({ galleryId: 'gal9', keys }, '')).status, 401)
  assert.equal((await ask({ galleryId: 'gal2', keys })).status, 400)
  assert.equal((await ask({ galleryId: 'gal9', keys: ['galerii/gal9/medium/x.webp'] })).status, 400)
  assert.equal((await ask({ galleryId: 'gal9', keys: [] })).status, 400)
  assert.equal((await ask({ galleryId: 'gal9', keys: Array.from({ length: 201 }, (_, i) => original('gal9', i)) })).status, 400)
  assert.equal(stored.size, 10)
})

test('the delete request and its answer handle special characters', () => {
  assert.match(deleteRequestXml(['a&<b>.jpg']), /<Key>a&amp;&lt;b&gt;\.jpg<\/Key>/)
  assert.deepEqual(failedKeysFromXml('<R><Error><Key>a&amp;b.jpg</Key></Error></R>'), ['a&b.jpg'])
})

test('the page deletes in groups and reports each group', async () => {
  const keys = Array.from({ length: 250 }, (_, i) => `k${i}`)
  const groups = []
  const result = await deletePhotosInGroups(keys, {
    getIdToken: async () => 't',
    deleteGroup: async (group) => ({ deleted: group.filter((key) => key !== 'k5') }),
    deleteOne: async () => assert.fail('not needed'),
    onDeleted: async (done) => groups.push(done.length),
  })
  assert.deepEqual(groups, [99, 100, 50])
  assert.equal(result.deleted.length, 249)
  assert.deepEqual(result.failed, ['k5'])
})

test('without the server route, photos are deleted separately, six at a time', async () => {
  let active = 0
  let most = 0
  const result = await deletePhotosInGroups(Array.from({ length: 20 }, (_, i) => `k${i}`), {
    getIdToken: async () => 't',
    deleteGroup: async () => { throw new Error('404') },
    deleteOne: async (key) => {
      active += 1
      most = Math.max(most, active)
      await new Promise((resolve) => setTimeout(resolve, 2))
      active -= 1
      if (key === 'k3') throw new Error('no')
    },
  })
  assert.equal(most, 6)
  assert.deepEqual(result.failed, ['k3'])
})
