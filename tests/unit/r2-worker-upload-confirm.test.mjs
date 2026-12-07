import assert from 'node:assert/strict'
import test from 'node:test'

import { __workerTestables } from '../../worker/r2-worker.js'

const { waitForObjectAfterUpload } = __workerTestables

test('an upload that Backblaze shows only after a few seconds is still confirmed', async () => {
  const pauses = []
  let calls = 0
  const meta = await waitForObjectAfterUpload(
    async () => {
      calls += 1
      return calls >= 3 ? { contentLength: 4 } : null
    },
    { sleep: async (ms) => { pauses.push(ms) } },
  )
  assert.deepEqual(meta, { contentLength: 4 })
  assert.equal(calls, 3)
  assert.deepEqual(pauses, [700, 1300])
})

test('an object found at once is confirmed without waiting', async () => {
  const pauses = []
  const meta = await waitForObjectAfterUpload(async () => ({ contentLength: 1 }), { sleep: async (ms) => { pauses.push(ms) } })
  assert.deepEqual(meta, { contentLength: 1 })
  assert.deepEqual(pauses, [])
})

test('an object that never appears is reported missing after about 11 seconds of retries', async () => {
  const pauses = []
  let calls = 0
  const meta = await waitForObjectAfterUpload(async () => { calls += 1; return null }, { sleep: async (ms) => { pauses.push(ms) } })
  assert.equal(meta, null)
  assert.equal(calls, 6)
  assert.equal(pauses.reduce((sum, ms) => sum + ms, 0), 11000)
})
