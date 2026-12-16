import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { isQaWorkerGalleryId } = require('../../functions/src/services/qa-test-files.service.js')

test('only automated Worker test galleries are recognised', () => {
  assert.equal(isQaWorkerGalleryId('qa-worker-1785956497148'), true)
  assert.equal(isQaWorkerGalleryId('BCufkPmxD5p7xBieQFoW'), false)
  assert.equal(isQaWorkerGalleryId('qa-worker-'), false)
  assert.equal(isQaWorkerGalleryId('my-qa-worker-1'), false)
  assert.equal(isQaWorkerGalleryId(''), false)
})
