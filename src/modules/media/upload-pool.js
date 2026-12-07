// Continuous upload pool: a fixed number of photos are in flight at all times.
// As soon as one finishes the next one starts, instead of waiting for the
// slowest photo of a batch (which left the connection idle).

export const UPLOAD_CONCURRENCY = 8
// Making the web-size copies decodes a full-size photo; a few at a time keeps
// memory in check while the network is busy with the others.
export const COMPRESSION_CONCURRENCY = 3

// Runs worker(item, index) over items with at most `concurrency` running.
// Stops handing out new items once shouldStop() is true. Never rejects:
// the worker is expected to handle its own errors.
export async function runPool(items, concurrency, worker, { shouldStop = () => false } = {}) {
  const list = Array.isArray(items) ? items : []
  let next = 0
  const lanes = Math.max(1, Math.min(Number(concurrency) || 1, list.length))
  const lane = async () => {
    while (next < list.length && !shouldStop()) {
      const index = next
      next += 1
      await worker(list[index], index)
    }
  }
  await Promise.all(Array.from({ length: lanes }, lane))
}

// Limits how many calls of a task run at the same time.
export function createLimiter(maxActive) {
  const limit = Math.max(1, Number(maxActive) || 1)
  let active = 0
  const waiting = []
  const release = () => {
    active -= 1
    const resume = waiting.shift()
    if (resume) resume()
  }
  return async function limited(task) {
    if (active >= limit) await new Promise((resolve) => waiting.push(resolve))
    active += 1
    try {
      return await task()
    } finally {
      release()
    }
  }
}

// Runs task() only once at a time; callers arriving while it runs wait for
// that same run instead of starting another (used for presigning).
export function createSingleFlight() {
  let inFlight = null
  return async function once(task) {
    if (inFlight) return inFlight
    inFlight = (async () => {
      try {
        return await task()
      } finally {
        inFlight = null
      }
    })()
    return inFlight
  }
}
