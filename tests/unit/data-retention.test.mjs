import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  contactMessageCutoff,
  deleteGalleryFirestoreData,
  orphanIds,
  purgeOldContactMessages,
  sweepOrphanGalleryData,
} = require('../../functions/src/services/data-retention.service.js')

function fakeDb(initial = {}) {
  const docs = new Map(Object.entries(initial))
  const ref = (path) => ({
    path,
    id: path.split('/').pop(),
    get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
    delete: async () => { docs.delete(path) },
  })
  return {
    docs,
    doc: ref,
    collection: (name) => ({
      // Like Firestore, lists top-level ids even when only subcollections exist.
      listDocuments: async () => {
        const ids = new Set([...docs.keys()].filter((p) => p.startsWith(`${name}/`)).map((p) => p.split('/')[1]))
        return [...ids].map((id) => ref(`${name}/${id}`))
      },
      where: (field, op, value) => ({
        limit: (n) => ({
          get: async () => {
            const hits = [...docs.entries()]
              .filter(([p, d]) => p.split('/').length === 2 && p.startsWith(`${name}/`) && op === '<' && d[field] < value)
              .slice(0, n)
              .map(([p]) => ({ ref: ref(p) }))
            return { docs: hits, size: hits.length }
          },
        }),
      }),
    }),
    recursiveDelete: async (docRef) => {
      for (const p of [...docs.keys()]) if (p === docRef.path || p.startsWith(`${docRef.path}/`)) docs.delete(p)
    },
  }
}

test('contact messages older than 24 months are past the cutoff', () => {
  const now = Date.UTC(2026, 11, 10)
  assert.equal(contactMessageCutoff(now).toISOString(), '2024-12-10T00:00:00.000Z')
})

test('orphan ids: only those without a live gallery, once each', () => {
  assert.deepEqual(orphanIds(['a', 'b', 'b', 'c', ''], new Set(['a'])), ['b', 'c'])
})

test('purging a gallery removes selections, reviews, secrets, private data and subcollections', async () => {
  const db = fakeDb({
    'galerii/g1': { slug: 'nunta' },
    'galerii/g1/folders/f1': {},
    'slugs/nunta': { galleryId: 'g1' },
    'gallerySelections/g1/clients/c1': { clientName: 'Ana' },
    'galleryReviews/g1/items/r1': { name: 'Ana' },
    'gallerySecrets/g1': { passwordHash: 'x' },
    'galleryPrivate/g1': {},
    'galerii/g2': { slug: 'alta' },
    'gallerySelections/g2/clients/c2': { clientName: 'Ion' },
  })
  await deleteGalleryFirestoreData(db, { id: 'g1', slug: 'nunta' })
  assert.deepEqual([...db.docs.keys()].sort(), ['galerii/g2', 'gallerySelections/g2/clients/c2'])
})

test('orphan sweep deletes leftovers of missing galleries, never those of existing ones', async () => {
  const db = fakeDb({
    'galerii/live': {},
    'gallerySelections/live/clients/c1': { clientName: 'Ana' },
    'gallerySelections/gone/clients/c2': { clientName: 'Ion' },
    'galleryReviews/gone/items/r1': { name: 'Ion' },
    'gallerySecrets/gone': {},
    'galleryPrivate/gone': {},
    // Gallery document deleted, its photo list and folders left behind.
    'galerii/gone/photos/p1': { key: 'x' },
    'galerii/gone/folders/f1': { name: 'Ceremonie' },
    'galerii/live/photos/p2': { key: 'y' },
    // Created after the gallery list was read: re-check finds it and keeps its data.
    'galerii/brandnew': {},
    'gallerySecrets/brandnew': { passwordHash: 'y' },
  })
  const deleted = await sweepOrphanGalleryData({ db, liveGalleryIds: new Set(['live']) })
  assert.deepEqual(deleted.sort(), ['galerii/gone', 'galleryPrivate/gone', 'galleryReviews/gone', 'gallerySecrets/gone', 'gallerySelections/gone'])
  assert.ok(!db.docs.has('galerii/gone/photos/p1'))
  assert.ok(db.docs.has('galerii/live/photos/p2'))
  assert.ok(db.docs.has('gallerySelections/live/clients/c1'))
  assert.ok(db.docs.has('gallerySecrets/brandnew'))
})

test('orphan sweep respects the per-run limit', async () => {
  const db = fakeDb({ 'gallerySecrets/a': {}, 'gallerySecrets/b': {}, 'gallerySecrets/c': {} })
  const deleted = await sweepOrphanGalleryData({ db, liveGalleryIds: new Set(), limit: 2 })
  assert.equal(deleted.length, 2)
})

test('old contact messages are deleted, recent ones kept', async () => {
  const now = Date.UTC(2026, 11, 10)
  const db = fakeDb({
    'contactMessages/old': { createdAt: new Date(Date.UTC(2024, 0, 1)) },
    'contactMessages/new': { createdAt: new Date(Date.UTC(2026, 5, 1)) },
  })
  assert.equal(await purgeOldContactMessages({ db, nowMs: now }), 1)
  assert.deepEqual([...db.docs.keys()], ['contactMessages/new'])
})
