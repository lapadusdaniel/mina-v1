import test from 'node:test'
import assert from 'node:assert/strict'
import { queueProgressPercent, waitingFolderNames, withoutQueuedFiles } from '../../src/modules/media/upload-queue.js'

const file = (name, size = 100, lastModified = 1) => ({ name, size, lastModified })

test('files already in the queue are not queued again', () => {
  const jobs = [{ files: [file('a.jpg'), file('b.jpg')] }]
  const { fresh, repeated } = withoutQueuedFiles([file('b.jpg'), file('c.jpg'), file('a.jpg', 100, 2)], jobs)
  assert.deepEqual(fresh.map((f) => `${f.name}:${f.lastModified}`), ['c.jpg:1', 'a.jpg:2'])
  assert.deepEqual(repeated.map((f) => f.name), ['b.jpg'])
})

test('overall percent counts finished jobs and the running one against the whole queue', () => {
  // 216 done in Pregătiri, Ceremonie (403) half done, Petrecere (100) waiting.
  assert.equal(queueProgressPercent(216, 403 * 50, 719), Math.round((21600 + 20150) / 719))
  assert.equal(queueProgressPercent(0, 0, 0), 0)
  assert.equal(queueProgressPercent(10, 0, 10), 100)
  assert.equal(queueProgressPercent(10, 500, 10), 100)
})

test('waiting folders are listed once, in order, without the current one', () => {
  const jobs = [
    { folderName: 'Ceremonie' },
    { folderName: 'Petrecere' },
    { folderName: 'Ceremonie' },
    { folderName: 'Pregătiri' },
  ]
  assert.deepEqual(waitingFolderNames(jobs, 'Pregătiri'), ['Ceremonie', 'Petrecere'])
  assert.deepEqual(waitingFolderNames([], 'x'), [])
})
