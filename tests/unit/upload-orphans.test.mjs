import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  createOrphanCollector,
  duplicateOrphanVersions,
  galleriesWithExtraFiles,
} = require('../../functions/src/services/upload-orphans.service.js')

const DAY = 24 * 60 * 60 * 1000
const now = Date.parse('2026-12-08T04:00:00Z')
const old = now - 2 * DAY

function collect(files) {
  const collector = createOrphanCollector()
  files.forEach(([fileName, uploadTimestamp], index) => collector.add({
    fileName, fileId: `id-${index}`, action: 'upload', uploadTimestamp, contentLength: 100,
  }))
  return collector
}

test('an unrecorded copy of a recorded photo is removed with all its variants', () => {
  const collector = collect([
    ['galerii/g1/originals/111-0-00001_M_N.jpg', old],
    ['galerii/g1/medium/111-0-00001_M_N.webp', old],
    ['galerii/g1/thumbnails/111-0-00001_M_N.webp', old],
    ['galerii/g1/originals/222-0-00001_M_N.jpg', old],
    ['galerii/g1/medium/222-0-00001_M_N.webp', old],
    ['galerii/g1/thumbnails/222-0-00001_M_N.webp', old],
  ])
  const found = duplicateOrphanVersions({
    stems: collector.galleries.get('g1'),
    recordedKeys: ['galerii/g1/originals/222-0-00001_M_N.jpg'],
    now,
  })
  assert.equal(found.photos, 1)
  assert.deepEqual(found.versions.map((v) => v.fileName).sort(), [
    'galerii/g1/medium/111-0-00001_M_N.webp',
    'galerii/g1/originals/111-0-00001_M_N.jpg',
    'galerii/g1/thumbnails/111-0-00001_M_N.webp',
  ])
})

test('a recent leftover (an upload may still be running) is left alone', () => {
  const collector = collect([
    ['galerii/g1/originals/111-0-A.jpg', now - 60 * 60 * 1000],
    ['galerii/g1/originals/222-0-A.jpg', old],
  ])
  const found = duplicateOrphanVersions({ stems: collector.galleries.get('g1'), recordedKeys: ['galerii/g1/originals/222-0-A.jpg'], now })
  assert.equal(found.photos, 0)
})

test('an unrecorded photo with no recorded twin is kept (it is the only copy)', () => {
  const collector = collect([['galerii/g1/originals/111-0-B.jpg', old], ['galerii/g1/originals/222-0-A.jpg', old]])
  const found = duplicateOrphanVersions({ stems: collector.galleries.get('g1'), recordedKeys: ['galerii/g1/originals/222-0-A.jpg'], now })
  assert.equal(found.photos, 0)
})

test('older galleries without any recorded photos are never touched', () => {
  const collector = collect([['galerii/g1/originals/111-0-A.jpg', old], ['galerii/g1/originals/222-0-A.jpg', old]])
  const found = duplicateOrphanVersions({ stems: collector.galleries.get('g1'), recordedKeys: [], now })
  assert.equal(found.versions.length, 0)
})

test('only galleries with more files than recorded photos are checked', () => {
  const collector = collect([
    ['galerii/g1/originals/1-0-A.jpg', old], ['galerii/g1/originals/2-0-A.jpg', old],
    ['galerii/g2/originals/1-0-B.jpg', old],
  ])
  assert.deepEqual(galleriesWithExtraFiles(collector.galleries, [{ id: 'g1', poze: 1 }, { id: 'g2', poze: 1 }]), ['g1'])
})
