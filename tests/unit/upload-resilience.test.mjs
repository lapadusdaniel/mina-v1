import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PRESIGN_MAX_AGE_MS,
  fetchWithRateLimitRetry,
  needsFreshPresign,
  summarizeFailedNames,
  withRetry,
} from '../../src/modules/media/upload-resilience.js'

const noSleep = async () => {}

test('a photo that fails once is uploaded on the second try', async () => {
  let calls = 0
  const result = await withRetry(async () => {
    calls += 1
    if (calls === 1) throw new Error('network')
    return 'ok'
  }, { sleep: noSleep })
  assert.equal(result, 'ok')
  assert.equal(calls, 2)
})

test('a photo that keeps failing gives up after two tries, and not at all once cancelled', async () => {
  let calls = 0
  await assert.rejects(withRetry(async () => { calls += 1; throw new Error('bad') }, { sleep: noSleep }), /bad/)
  assert.equal(calls, 2)
  calls = 0
  await assert.rejects(withRetry(async () => { calls += 1; throw new Error('bad') }, { sleep: noSleep, shouldRetry: () => false }))
  assert.equal(calls, 1)
})

test('a 429 from the worker is waited out using Retry-After', async () => {
  const waits = []
  const responses = [
    { status: 429, headers: new Headers({ 'Retry-After': '3' }) },
    { status: 200, headers: new Headers() },
  ]
  const response = await fetchWithRateLimitRetry(async () => responses.shift(), { sleep: async (ms) => { waits.push(ms) } })
  assert.equal(response.status, 200)
  assert.deepEqual(waits, [3000])
})

test('other errors are returned at once, without waiting', async () => {
  const waits = []
  const response = await fetchWithRateLimitRetry(async () => ({ status: 404, headers: new Headers() }), { sleep: async (ms) => { waits.push(ms) } })
  assert.equal(response.status, 404)
  assert.deepEqual(waits, [])
})

test('presigned URLs are requested for photos not yet signed and renewed before they expire', () => {
  const now = 10_000_000
  assert.equal(needsFreshPresign({ batchEnd: 5, presignedUntilIndex: 0, presignedAt: 0, now }), true)
  assert.equal(needsFreshPresign({ batchEnd: 50, presignedUntilIndex: 50, presignedAt: now - 60_000, now }), false)
  assert.equal(needsFreshPresign({ batchEnd: 55, presignedUntilIndex: 50, presignedAt: now - 60_000, now }), true)
  assert.equal(needsFreshPresign({ batchEnd: 50, presignedUntilIndex: 50, presignedAt: now - PRESIGN_MAX_AGE_MS - 1, now }), true)
})

test('the end message lists a few failed photos and counts the rest', () => {
  const failures = ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg', 'e.jpg', 'f.jpg', 'g.jpg'].map((name) => ({ name }))
  assert.deepEqual(summarizeFailedNames(failures), { shown: 'a.jpg, b.jpg, c.jpg, d.jpg, e.jpg', rest: 2 })
  assert.deepEqual(summarizeFailedNames([{ name: 'x.jpg' }]), { shown: 'x.jpg', rest: 0 })
})
