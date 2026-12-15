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

test('photos upload in file-name order, numbers in natural order', async () => {
  const { orderForUpload } = await import('../../src/modules/media/upload-queue.js')
  const picked = [file('IMG_0010.jpg'), file('IMG_0002.jpg'), file('img_0001.jpg'), file('DSC_9.jpg'), file('DSC_10.jpg')]
  assert.deepEqual(orderForUpload(picked).map((f) => f.name), ['DSC_9.jpg', 'DSC_10.jpg', 'img_0001.jpg', 'IMG_0002.jpg', 'IMG_0010.jpg'])
})

test('stored names keep upload order when listed alphabetically', async () => {
  const { uploadBaseName } = await import('../../src/modules/media/upload-queue.js')
  const { uploadedNameFromKey } = await import('../../src/modules/media/upload-dedupe.js')
  const names = [0, 1, 2, 9, 10, 11, 100, 215].map((i) => uploadBaseName(1765800000000, i, `p${i}.jpg`))
  assert.deepEqual([...names].sort(), names)
  assert.equal(uploadedNameFromKey(`galerii/g/originals/${names[4]}`), 'p10.jpg')
})

test('withUploadedPhoto adds a finished photo in key order, once', async () => {
  const { withUploadedPhoto } = await import('../../src/modules/media/upload-queue.js')
  const list = [{ key: 'g/originals/1-00000-a.jpg' }, { key: 'g/originals/1-00002-c.jpg' }]
  const added = withUploadedPhoto(list, { key: 'g/originals/1-00001-b.jpg' })
  assert.deepEqual(added.map((p) => p.key), [
    'g/originals/1-00000-a.jpg',
    'g/originals/1-00001-b.jpg',
    'g/originals/1-00002-c.jpg',
  ])
  assert.equal(withUploadedPhoto(added, { key: 'g/originals/1-00001-b.jpg' }), added)
  assert.equal(withUploadedPhoto(added, null), added)
})
