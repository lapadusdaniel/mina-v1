import assert from 'node:assert/strict'
import test from 'node:test'
import { createLimiter, createSingleFlight, runPool } from '../../src/modules/media/upload-pool.js'

const tick = (ms = 1) => new Promise((resolve) => setTimeout(resolve, ms))

test('the pool keeps a fixed number of photos in flight and starts the next as soon as one ends', async () => {
  let active = 0
  let peak = 0
  const order = []
  // Photo 0 is slow: with batches the others would wait for it; in the pool they do not.
  await runPool([30, 1, 1, 1, 1, 1], 3, async (ms, index) => {
    active += 1
    peak = Math.max(peak, active)
    await tick(ms)
    order.push(index)
    active -= 1
  })
  assert.equal(peak, 3)
  assert.equal(order.length, 6)
  assert.equal(order[order.length - 1], 0)
})

test('the pool stops handing out photos once cancelled', async () => {
  let started = 0
  let stop = false
  await runPool(Array.from({ length: 20 }), 2, async () => {
    started += 1
    if (started === 4) stop = true
    await tick()
  }, { shouldStop: () => stop })
  assert.ok(started <= 5)
})

test('the limiter runs at most N tasks at once', async () => {
  const limited = createLimiter(2)
  let active = 0
  let peak = 0
  await Promise.all(Array.from({ length: 6 }, () => limited(async () => {
    active += 1
    peak = Math.max(peak, active)
    await tick(3)
    active -= 1
  })))
  assert.equal(peak, 2)
})

test('callers arriving during a presign share it instead of starting another', async () => {
  const once = createSingleFlight()
  let runs = 0
  await Promise.all([1, 2, 3].map(() => once(async () => { runs += 1; await tick(5) })))
  assert.equal(runs, 1)
  await once(async () => { runs += 1 })
  assert.equal(runs, 2)
})
