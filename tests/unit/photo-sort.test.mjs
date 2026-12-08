import assert from 'node:assert/strict'
import test from 'node:test'
import { sortGalleryPhotos } from '../../src/modules/galleries/photo-sort.js'
import { isExpiringSoon } from '../../src/modules/galleries/expiring-galleries.js'

const photos = [
  { key: 'galerii/g/originals/1796672535513-0-IMG_10.jpg', downloads: 1 },
  { key: 'galerii/g/originals/1796672535511-0-IMG_2.jpg', downloads: 0 },
  { key: 'galerii/g/originals/1796672535512-0-IMG_1.jpg', downloads: 5 },
]
const names = (list) => list.map((p) => p.key.split('-').pop())

test('photos sort by upload, file name (2 before 10) or most downloaded', () => {
  assert.deepEqual(names(sortGalleryPhotos(photos, 'upload')), ['IMG_10.jpg', 'IMG_2.jpg', 'IMG_1.jpg'])
  assert.deepEqual(names(sortGalleryPhotos(photos, 'name')), ['IMG_1.jpg', 'IMG_2.jpg', 'IMG_10.jpg'])
  assert.deepEqual(names(sortGalleryPhotos(photos, 'downloads')), ['IMG_1.jpg', 'IMG_10.jpg', 'IMG_2.jpg'])
})

test('expiring soon means active and ending within 30 days', () => {
  const now = Date.parse('2026-12-08T12:00:00Z')
  const day = 24 * 60 * 60 * 1000
  assert.equal(isExpiringSoon({ status: 'active', dataExpirare: new Date(now + 10 * day) }, now), true)
  assert.equal(isExpiringSoon({ status: 'active', dataExpirare: new Date(now + 40 * day) }, now), false)
  assert.equal(isExpiringSoon({ status: 'archived', dataExpirare: new Date(now + 10 * day) }, now), false)
  assert.equal(isExpiringSoon({ status: 'active' }, now), false)
})
