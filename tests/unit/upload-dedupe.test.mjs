import assert from 'node:assert/strict'
import test from 'node:test'
import { safeUploadName, splitAlreadyUploaded, uploadedNameFromKey } from '../../src/modules/media/upload-dedupe.js'

const file = (name, lastModified) => ({ name, lastModified })

test('the stored key gives back the uploaded file name', () => {
  assert.equal(uploadedNameFromKey('galerii/g1/originals/1796672580000-12-Nicoleta_Marian-0013.jpg'), 'Nicoleta_Marian-0013.jpg')
  assert.equal(safeUploadName('Nicoleta Marian-0013.jpg'), 'Nicoleta_Marian-0013.jpg')
})

test('resuming skips photos already uploaded and keeps the rest', () => {
  const existing = [
    { key: 'galerii/g1/originals/1796672580000-0-A_0001.jpg', lastModified: { toMillis: () => 1000 } },
    { key: 'galerii/g1/originals/1796672580000-1-A_0002.jpg', lastModified: new Date(2000) },
  ]
  const { fresh, duplicates } = splitAlreadyUploaded(
    [file('A 0001.jpg', 1000), file('A 0002.jpg', 2000), file('A 0003.jpg', 3000)],
    existing,
  )
  assert.deepEqual(duplicates.map((f) => f.name), ['A 0001.jpg', 'A 0002.jpg'])
  assert.deepEqual(fresh.map((f) => f.name), ['A 0003.jpg'])
})

test('a different photo with the same name (another export) is not skipped', () => {
  const existing = [{ key: 'galerii/g1/originals/1-0-IMG_0001.jpg', lastModified: new Date(1000) }]
  const { fresh } = splitAlreadyUploaded([file('IMG_0001.jpg', 5000)], existing)
  assert.equal(fresh.length, 1)
})

test('older photos stored without a modification time match by name', () => {
  const existing = [{ key: 'galerii/g1/originals/1-0-IMG_0001.jpg', lastModified: null }]
  const { duplicates } = splitAlreadyUploaded([file('IMG_0001.jpg', 5000)], existing)
  assert.equal(duplicates.length, 1)
})
