import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  normalizeActivityReport,
  downloadBreakdown,
  shouldCountGalleryActivity,
  MAX_DOWNLOADS_PER_REPORT,
} = require('../../functions/src/services/gallery-activity.service.js')

const gallery = { userId: 'owner-1', status: 'active', poze: 120 }

test('a view always counts as one, whatever count is sent', () => {
  assert.deepEqual(normalizeActivityReport({ kind: 'view', count: 50 }, gallery), { kind: 'view', field: 'vizualizari', count: 1 })
})

test('downloads count the photos downloaded, capped at the photos in the gallery', () => {
  assert.equal(normalizeActivityReport({ kind: 'download', count: 7 }, gallery).count, 7)
  assert.equal(normalizeActivityReport({ kind: 'download', count: 999 }, gallery).field, 'descarcari')
  assert.equal(normalizeActivityReport({ kind: 'download', count: 999 }, gallery).count, 120)
  assert.equal(normalizeActivityReport({ kind: 'download', count: 1e9 }, {}).count, MAX_DOWNLOADS_PER_REPORT)
})

test('unknown kinds and empty download counts are ignored', () => {
  assert.equal(normalizeActivityReport({ kind: 'like' }, gallery), null)
  assert.equal(normalizeActivityReport({ kind: 'download', count: 0 }, gallery), null)
  assert.equal(normalizeActivityReport({ kind: 'download', count: 'abc' }, gallery), null)
  assert.equal(normalizeActivityReport({}, gallery), null)
})

test('clients opening an active gallery are counted', () => {
  assert.equal(shouldCountGalleryActivity(gallery, ''), true)
  assert.equal(shouldCountGalleryActivity(gallery, 'someone-else'), true)
})

test("the photographer's own visits are not counted", () => {
  assert.equal(shouldCountGalleryActivity(gallery, 'owner-1'), false)
})

test('trashed, inactive and expired galleries are not counted', () => {
  const now = Date.parse('2026-12-07T12:00:00Z')
  assert.equal(shouldCountGalleryActivity({ ...gallery, status: 'trash' }, ''), false)
  assert.equal(shouldCountGalleryActivity({ ...gallery, statusActiv: false }, ''), false)
  assert.equal(shouldCountGalleryActivity({ ...gallery, dataExpirare: '2026-12-01T00:00:00Z' }, '', now), false)
  assert.equal(shouldCountGalleryActivity({ ...gallery, dataExpirare: '2027-03-01T00:00:00Z' }, '', now), true)
})

test('downloaded photo keys are limited to originals of the same gallery, without duplicates', async () => {
  const { createRequire } = await import('node:module')
  const req = createRequire(import.meta.url)
  const { normalizeDownloadedPhotoKeys } = req('../../functions/src/services/gallery-activity.service.js')
  assert.deepEqual(normalizeDownloadedPhotoKeys([
    'galerii/g1/originals/1-0-A.jpg',
    'galerii/g1/originals/1-0-A.jpg',
    'galerii/g2/originals/1-0-B.jpg',
    'galerii/g1/medium/1-0-A.webp',
    'galerii/g1/originals/../../x',
    42,
  ], 'g1'), ['galerii/g1/originals/1-0-A.jpg'])
  assert.deepEqual(normalizeDownloadedPhotoKeys('nope', 'g1'), [])
})

test('gallery downloads count once per ZIP, single photos count each photo', () => {
  assert.deepEqual(downloadBreakdown({ source: 'bulk', bulkStart: true }, 300), { field: 'descarcariGalerie', increment: 1 })
  // A stopped and resumed ZIP reports again without bulkStart: not a new download.
  assert.equal(downloadBreakdown({ source: 'bulk' }, 120), null)
  assert.deepEqual(downloadBreakdown({ source: 'single' }, 1), { field: 'descarcariIndividuale', increment: 1 })
  // Older pages send no source: only the photo total counts.
  assert.equal(downloadBreakdown({}, 5), null)
})
