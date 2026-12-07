import assert from 'node:assert/strict'
import test from 'node:test'
import { imageFilesFrom } from '../../src/hooks/useFileDrop.js'

test('only images are taken from a drop; sidecar and other files are left out', () => {
  const files = [
    new File(['x'], 'IMG_0001.jpg', { type: 'image/jpeg' }),
    new File(['x'], 'IMG_0001.xmp', { type: 'application/rdf+xml' }),
    new File(['x'], 'notes.txt', { type: 'text/plain' }),
    new File(['x'], 'IMG_0002.png', { type: 'image/png' }),
  ]
  assert.deepEqual(imageFilesFrom(files).map((file) => file.name), ['IMG_0001.jpg', 'IMG_0002.png'])
  assert.deepEqual(imageFilesFrom(null), [])
})
