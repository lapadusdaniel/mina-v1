import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  PURGE_NOW_DELETED_AT,
  deleteAccount,
  galleryPaths,
  isRecentLogin,
  subscriptionsToCancel,
} = require('../../functions/src/services/account-deletion.service.js')

// Minimal in-memory Firestore: enough for get/set/delete/where/recursiveDelete.
function fakeDb(initial = {}) {
  const docs = new Map(Object.entries(initial))
  const log = []
  const ref = (path) => ({
    path,
    get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
    set: async (data, opts) => { log.push(['set', path]); docs.set(path, opts?.merge ? { ...(docs.get(path) || {}), ...data } : data) },
    delete: async () => { log.push(['delete', path]); docs.delete(path) },
  })
  const db = {
    docs,
    log,
    doc: ref,
    collection: (name) => ({
      doc: (id) => ref(`${name}/${id}`),
      where: (field, _op, value) => ({
        get: async () => {
          const matches = [...docs.entries()]
            .filter(([path, data]) => path.split('/').length === 2 && path.startsWith(`${name}/`) && data?.[field] === value)
            .map(([path, data]) => ({ id: path.split('/')[1], ref: ref(path), data: () => data }))
          return { docs: matches, size: matches.length }
        },
      }),
    }),
    recursiveDelete: async (docRef) => {
      log.push(['recursiveDelete', docRef.path])
      for (const path of [...docs.keys()]) {
        if (path === docRef.path || path.startsWith(`${docRef.path}/`)) docs.delete(path)
      }
    },
  }
  return db
}

function fakeStripe(subscriptions, { failList = false } = {}) {
  const cancelled = []
  return {
    cancelled,
    subscriptions: {
      list: async () => { if (failList) throw new Error('stripe down'); return { data: subscriptions } },
      cancel: async (id, params) => { cancelled.push({ id, params }) },
    },
  }
}

const seed = () => ({
  'users/u1': { email: 'a@b.ro' },
  'users/u1/invoices/i1': { total: 19 },
  'customers/u1': { stripeId: 'cus_1' },
  'customers/u1/subscriptions/sub_1': { status: 'active' },
  'profiles/u1': { brandName: 'Studio' },
  'subscriptions/u1': { plan: 'Start' },
  'photographerSites/u1': { slug: 'studio' },
  'siteSlugs/studio': { uid: 'u1' },
  'galerii/g1': { userId: 'u1', slug: 'nunta-ana' },
  'galerii/g1/photos/p1': { key: 'x' },
  'slugs/nunta-ana': { galleryId: 'g1' },
  'galleryPrivate/g1': { clientEmail: 'c@d.ro' },
  'gallerySelections/g1': {},
  'gallerySelections/g1/clients/c1': { clientName: 'Ana' },
  'galleryReviews/g1/items/r1': { name: 'Ana' },
  'galerii/g2': { userId: 'u1', status: 'trash' },
  'contactMessages/m1': { photographerUid: 'u1', email: 'x@y.ro' },
  // Someone else's data must survive.
  'galerii/other': { userId: 'u2', slug: 'alt' },
  'users/u2': { email: 'u2@b.ro' },
  'contactMessages/m2': { photographerUid: 'u2' },
})

test('recent login: within 10 minutes only', () => {
  const now = 1_000_000_000_000
  assert.equal(isRecentLogin(now / 1000 - 60, now), true)
  assert.equal(isRecentLogin(now / 1000 - 11 * 60, now), false)
  assert.equal(isRecentLogin(undefined, now), false)
})

test('only live subscriptions are cancelled', () => {
  assert.deepEqual(
    subscriptionsToCancel([
      { id: 'a', status: 'active' }, { id: 'b', status: 'canceled' },
      { id: 'c', status: 'past_due' }, { id: 'd', status: 'incomplete_expired' }, { id: 'e', status: 'trialing' },
    ]),
    ['a', 'c', 'e'],
  )
})

test('gallery paths cover photos, selections, reviews, secrets and the slug', () => {
  const paths = galleryPaths({ id: 'g1', slug: 'Nunta-Ana' })
  assert.equal(paths.b2Prefix, 'galerii/g1/')
  assert.deepEqual(paths.recursive, ['galerii/g1', 'gallerySelections/g1', 'galleryReviews/g1'])
  assert.deepEqual(paths.plain, ['galleryPrivate/g1', 'gallerySecrets/g1', 'slugs/nunta-ana'])
})

test('deletes everything of the account, cancels Stripe, keeps other users, removes login last', async () => {
  const db = fakeDb(seed())
  const stripe = fakeStripe([{ id: 'sub_1', status: 'active' }, { id: 'sub_old', status: 'canceled' }])
  const b2 = []
  const order = []
  const summary = await deleteAccount({
    uid: 'u1', db, stripe, stripeCustomerId: 'cus_1',
    deleteB2Prefix: async (p) => { b2.push(p); order.push('b2') },
    deleteAuthUser: async (uid) => { order.push(`auth:${uid}`) },
    serverTimestamp: () => 'ts',
    logger: {},
  })

  assert.deepEqual(stripe.cancelled.map((c) => c.id), ['sub_1'])
  assert.deepEqual(stripe.cancelled[0].params, { prorate: false, invoice_now: false })
  assert.deepEqual(b2.sort(), ['galerii/g1/', 'galerii/g2/'])
  assert.equal(order.at(-1), 'auth:u1')
  assert.equal(summary.galleriesDeleted, 2)

  const left = [...db.docs.keys()].sort()
  assert.deepEqual(left, ['contactMessages/m2', 'deletedAccounts/u1', 'galerii/other', 'users/u2'])
  assert.deepEqual(db.docs.get('deletedAccounts/u1'), { uid: 'u1', stripeCustomerId: 'cus_1', deletedAt: 'ts' })
})

test('if Stripe fails, nothing is deleted', async () => {
  const db = fakeDb(seed())
  let authDeleted = false
  await assert.rejects(deleteAccount({
    uid: 'u1', db, stripe: fakeStripe([], { failList: true }), stripeCustomerId: 'cus_1',
    deleteB2Prefix: async () => { throw new Error('should not run') },
    deleteAuthUser: async () => { authDeleted = true },
    serverTimestamp: () => 'ts',
  }), /stripe down/)
  assert.equal(authDeleted, false)
  assert.equal(db.docs.size, Object.keys(seed()).length)
})

test('when time runs short, remaining galleries go to Trash for the nightly purge', async () => {
  const db = fakeDb(seed())
  let clock = 0
  const summary = await deleteAccount({
    uid: 'u1', db, stripe: null, stripeCustomerId: '',
    deleteB2Prefix: async () => { clock += 7 * 60 * 1000 },
    deleteAuthUser: async () => {},
    serverTimestamp: () => 'ts',
    now: () => clock,
    logger: {},
  })
  assert.equal(summary.galleriesDeleted, 1)
  assert.equal(summary.galleriesQueued, 1)
  const queued = ['galerii/g1', 'galerii/g2'].map((p) => db.docs.get(p)).find(Boolean)
  assert.equal(queued.status, 'trash')
  assert.equal(queued.deletedAt, PURGE_NOW_DELETED_AT)
})
