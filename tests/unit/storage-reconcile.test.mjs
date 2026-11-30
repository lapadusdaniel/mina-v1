import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  galleryIdFromKey,
  createVersionAccumulator,
  computeReconciliation,
  isTrashExpired,
} = require('../../functions/src/services/storage-reconcile.service.js')

test('galleryIdFromKey extracts the gallery id only for gallery keys', () => {
  assert.equal(galleryIdFromKey('galerii/abc/originals/a.jpg'), 'abc')
  assert.equal(galleryIdFromKey('branding/u1/logo.png'), '')
})

test('version accumulator counts newest uploads as live and older versions as stale', () => {
  const acc = createVersionAccumulator()
  // B2 order: by name, newest first
  acc.add({ fileName: 'galerii/g1/originals/a.jpg', action: 'upload', contentLength: 100, fileId: 'a2' })
  acc.add({ fileName: 'galerii/g1/originals/a.jpg', action: 'upload', contentLength: 80, fileId: 'a1' })
  acc.add({ fileName: 'galerii/g1/originals/b.jpg', action: 'hide', contentLength: 0, fileId: 'b2' })
  acc.add({ fileName: 'galerii/g1/originals/b.jpg', action: 'upload', contentLength: 50, fileId: 'b1' })
  acc.add({ fileName: 'galerii/g2/thumbnails/c.webp', action: 'upload', contentLength: 7, fileId: 'c1' })

  const g1 = acc.galleries.get('g1')
  assert.equal(g1.liveBytes, 100)
  assert.equal(g1.liveObjects, 1)
  assert.equal(g1.staleBytes, 130)
  assert.equal(g1.staleVersions, 3)
  assert.equal(acc.galleries.get('g2').liveBytes, 7)
  assert.deepEqual(acc.staleVersions.map((v) => v.fileId), ['a1', 'b2', 'b1'])
})

test('computeReconciliation corrects drift, zeroes users without files and reports orphans', () => {
  const galleryStats = new Map([
    ['g1', { liveBytes: 1000, liveObjects: 3, staleBytes: 0 }],
    ['g2', { liveBytes: 500, liveObjects: 2, staleBytes: 10 }],
    ['ghost', { liveBytes: 42, liveObjects: 1, staleBytes: 0 }],
  ])
  const galleries = [
    { id: 'g1', userId: 'u1' },
    { id: 'g2', userId: 'u1' },
    { id: 'g3', userId: 'u2' },
  ]
  const counted = new Map([['u1', 200], ['u2', 999], ['u3', 0]])
  const result = computeReconciliation({ galleryStats, galleries, countedBytesByUser: counted })

  assert.equal(result.actualBytesByUser.get('u1'), 1500)
  assert.equal(result.actualBytesByUser.get('u2'), 0)
  assert.deepEqual(
    result.userUpdates.map((u) => [u.uid, u.actualBytes]).sort(),
    [['u1', 1500], ['u2', 0]]
  )
  assert.deepEqual(result.orphans, [{ galleryId: 'ghost', bytes: 42, objects: 1 }])
  assert.equal(result.totals.liveBytes, 1542)
  assert.equal(result.totals.orphanBytes, 42)
})

test('isTrashExpired only matches trash older than the retention period', () => {
  const now = Date.parse('2026-11-29T00:00:00Z')
  assert.equal(isTrashExpired({ status: 'trash', deletedAt: '2026-10-01T00:00:00Z' }, now, 30), true)
  assert.equal(isTrashExpired({ status: 'trash', deletedAt: '2026-11-20T00:00:00Z' }, now, 30), false)
  assert.equal(isTrashExpired({ status: 'trash' }, now, 30), false)
  assert.equal(isTrashExpired({ status: 'active', deletedAt: '2026-01-01T00:00:00Z' }, now, 30), false)
  assert.equal(isTrashExpired({ status: 'trash', deletedAt: { toMillis: () => now - 31 * 86400000 } }, now, 30), true)
})

test('counts real photos from live originals only', () => {
  const acc = createVersionAccumulator()
  for (const v of [
    { fileName: 'galerii/g9/medium/a.webp', fileId: 'm1', contentLength: 10 },
    { fileName: 'galerii/g9/originals/a.jpg', fileId: 'o1', contentLength: 100 },
    { fileName: 'galerii/g9/originals/b.jpg', fileId: 'o2', contentLength: 100, action: 'hide' },
    { fileName: 'galerii/g9/originals/c.jpg', fileId: 'o3', contentLength: 100 },
  ]) acc.add(v)
  assert.equal(acc.galleries.get('g9').livePhotos, 2)
})
