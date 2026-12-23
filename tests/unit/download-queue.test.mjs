import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createDownloadQueue,
  formatDownloadBytes,
  processDownloadQueue,
} from '../../src/modules/galleries/download-queue.js'

test('coada raportează progresul și păstrează fișierele eșuate pentru reîncercare', async () => {
  const queue = createDownloadQueue([
    { key: 'galerii/g/originals/a.jpg', size: 100 },
    { key: 'galerii/g/originals/b.jpg', size: 200 },
  ])

  const result = await processDownloadQueue(queue, {
    downloadItem: async (item) => {
      if (item.key.endsWith('b.jpg')) throw new Error('network')
      return item.size
    },
  })

  assert.equal(result.status, 'warning')
  assert.equal(result.completedCount, 1)
  assert.equal(result.failures.length, 1)
  assert.equal(result.failures[0].item.key, 'galerii/g/originals/b.jpg')
})

test('oprirea nu marchează fișierul curent ca finalizat', async () => {
  const queue = createDownloadQueue([{ key: 'a.jpg', size: 100 }])
  const abortError = new Error('aborted')
  abortError.name = 'AbortError'

  const result = await processDownloadQueue(queue, {
    downloadItem: async () => {
      queue.stopRequested = true
      throw abortError
    },
  })

  assert.equal(result.status, 'stopped')
  assert.equal(result.completedCount, 0)
  assert.equal(queue.index, 0)
})

test('dimensiunile sunt afișate compact', () => {
  assert.equal(formatDownloadBytes(1536), '1.5 KB')
  assert.equal(formatDownloadBytes(2.5 * 1024 ** 3), '2.5 GB')
})

test('o coadă de reîncercare păstrează progresul sesiunii inițiale', async () => {
  const retryQueue = createDownloadQueue([{ key: 'b.jpg', size: 200 }], {
    completedCount: 1,
    completedBytes: 100,
    totalCount: 2,
    totalBytes: 300,
  })

  const result = await processDownloadQueue(retryQueue, {
    downloadItem: async (item) => item.size,
  })

  assert.equal(result.status, 'complete')
  assert.equal(result.completedCount, 2)
  assert.equal(result.completedBytes, 300)
})

test('încărcarea în paralel respectă limita, ordinea și fișierele eșuate', async () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ key: `${i}.jpg`, size: 1 }))
  const queue = createDownloadQueue(items)
  let active = 0
  let peak = 0
  const loadsPerKey = {}
  const added = []

  const result = await processDownloadQueue(queue, {
    parallelLoads: 3,
    loadItem: async (item) => {
      loadsPerKey[item.key] = (loadsPerKey[item.key] || 0) + 1
      active += 1
      peak = Math.max(peak, active)
      await new Promise((resolve) => setTimeout(resolve, (10 - Number.parseInt(item.key, 10)) % 4))
      active -= 1
      if (item.key === '4.jpg') throw new Error('network')
      return `blob ${item.key}`
    },
    downloadItem: async (item, loaded) => {
      assert.equal(loaded, `blob ${item.key}`)
      added.push(item.key)
      return 1
    },
  })

  assert.equal(peak, 3)
  assert.deepEqual(added, items.map((i) => i.key).filter((key) => key !== '4.jpg'))
  assert.deepEqual(result.failures.map((f) => f.item.key), ['4.jpg'])
  assert.ok(Object.values(loadsPerKey).every((count) => count === 1))
})

test('după oprire, reluarea continuă de unde a rămas, fără poze lipsă sau dublate', async () => {
  const items = Array.from({ length: 8 }, (_, i) => ({ key: `${i}.jpg`, size: 1 }))
  const queue = createDownloadQueue(items)
  const added = []
  const run = (stopAt) => {
    const controller = new AbortController()
    return processDownloadQueue(queue, {
      parallelLoads: 4,
      loadItem: (item) => new Promise((resolve, reject) => {
        controller.signal.addEventListener('abort', () => reject(new Error('aborted')))
        setTimeout(() => resolve(item.key), 2)
      }),
      downloadItem: async (item) => {
        added.push(item.key)
        if (item.key === stopAt) { queue.stopRequested = true; controller.abort() }
        return 1
      },
    })
  }

  assert.equal((await run('2.jpg')).status, 'stopped')
  queue.stopRequested = false
  const result = await run()
  assert.equal(result.status, 'complete')
  assert.equal(result.failures.length, 0)
  assert.deepEqual(added, items.map((i) => i.key))
})
