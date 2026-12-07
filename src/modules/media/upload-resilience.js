// Helpers that let a large upload (a whole wedding, 1000+ photos, often more
// than an hour) keep going: retry a photo once, wait out rate limits, and ask
// for fresh presigned URLs before the old ones expire.

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Presigned URLs from the worker are valid for one hour; renew well before.
export const PRESIGN_MAX_AGE_MS = 40 * 60 * 1000

export async function withRetry(task, { attempts = 2, delayMs = 2000, sleep = defaultSleep, shouldRetry = () => true } = {}) {
  let lastError = null
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await task(attempt)
    } catch (error) {
      lastError = error
      if (attempt >= attempts || !shouldRetry(error)) break
      await sleep(delayMs * attempt)
    }
  }
  throw lastError
}

// Repeats a request while the worker answers 429 (Too Many Requests),
// waiting as long as its Retry-After header asks (capped), then returns
// the last response.
export async function fetchWithRateLimitRetry(doFetch, { attempts = 4, sleep = defaultSleep, maxWaitMs = 30000 } = {}) {
  let response = null
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    response = await doFetch()
    if (response?.status !== 429 || attempt >= attempts) return response
    const retryAfterSeconds = Number(response.headers?.get?.('Retry-After'))
    const waitMs = Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0
      ? Math.min(retryAfterSeconds * 1000, maxWaitMs)
      : Math.min(5000 * attempt, maxWaitMs)
    await sleep(waitMs)
  }
  return response
}

// True when the photos of this batch need presigned URLs: they were never
// presigned, or the URLs are getting close to their one-hour expiry.
export function needsFreshPresign({ batchEnd, presignedUntilIndex, presignedAt, now, maxAgeMs = PRESIGN_MAX_AGE_MS }) {
  if (batchEnd > presignedUntilIndex) return true
  return !presignedAt || (now - presignedAt) > maxAgeMs
}

// "a.jpg, b.jpg, c.jpg and 4 more" style list for the end-of-upload message.
export function summarizeFailedNames(failures = [], maxNames = 5) {
  const names = failures.map((failure) => failure?.name).filter(Boolean)
  const shown = names.slice(0, maxNames).join(', ')
  const rest = names.length - Math.min(names.length, maxNames)
  return { shown, rest }
}
