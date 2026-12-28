// Saving a client's chosen photos: one request at a time, always with the
// newest state, so quick taps on several hearts never overwrite each other.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const FINAL_CODES = ['permission-denied', 'failed-precondition', 'invalid-argument', 'not-found']

const errorCode = (error) => String(error?.code || '').replace(/^functions\//, '')

/** 'taken' (name used on another device), 'sent', 'closed' or 'network'. */
export function selectionErrorKind(error) {
  const code = errorCode(error)
  if (code === 'permission-denied') {
    return /altei sesiuni/i.test(String(error?.message || '')) ? 'taken' : 'closed'
  }
  if (code === 'failed-precondition') return 'sent'
  return 'network'
}

/**
 * push(job) resolves once that change, or a newer one that includes it, is saved.
 * job.key says whose selection it is; waiting jobs with the same key are merged.
 */
export function createSelectionSaver({ save, gapMs = 200, retryMs = 1200, sleep } = {}) {
  const wait = sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
  const queue = []
  let running = false

  const run = async () => {
    if (running) return
    running = true
    while (queue.length > 0) {
      const batch = queue.shift()
      let retried = false
      for (;;) {
        try {
          await save(batch.job)
          batch.waiters.forEach(({ resolve }) => resolve(batch.job))
          break
        } catch (error) {
          // A newer state is already waiting: it includes these changes too.
          if (queue[0]?.job.key === batch.job.key) {
            queue[0].waiters.unshift(...batch.waiters)
            break
          }
          if (retried || FINAL_CODES.includes(errorCode(error))) {
            batch.waiters.forEach(({ reject }) => reject(error))
            break
          }
          retried = true
          await wait(retryMs)
          if (queue[0]?.job.key === batch.job.key) {
            queue[0].waiters.unshift(...batch.waiters)
            break
          }
        }
      }
      // The server refuses changes that come too close together.
      if (queue.length > 0) await wait(gapMs)
    }
    running = false
  }

  return {
    push(job) {
      return new Promise((resolve, reject) => {
        const last = queue[queue.length - 1]
        if (last?.job.key === job.key) {
          last.job = job
          last.waiters.push({ resolve, reject })
        } else {
          queue.push({ job, waiters: [{ resolve, reject }] })
        }
        void run()
      })
    },
  }
}

/** Puts a photo in a list or takes it out; `wanted` forces one of the two. */
export function togglePhotoInLists(lists, listId, photoKey, wanted) {
  return lists.map((list) => {
    if (list.id !== listId) return list
    const keys = (list.keys || []).filter((key) => key !== photoKey)
    const add = wanted ?? keys.length === (list.keys || []).length
    return { ...list, keys: add ? [...keys, photoKey] : keys }
  })
}

/** Leaves out photos the photographer has deleted since they were chosen. */
export function dropMissingPhotos(lists, photoKeys) {
  if (!photoKeys || photoKeys.size === 0) return lists
  return lists.map((list) => (
    (list.keys || []).every((key) => photoKeys.has(key))
      ? list
      : { ...list, keys: list.keys.filter((key) => photoKeys.has(key)) }
  ))
}

/** First detail that still needs filling in: 'email', 'email-invalid', 'phone', 'info' or ''. */
export function missingClientDetail(meta = {}, required = {}) {
  const email = String(meta.clientEmail || '').trim()
  if (required.email && !email) return 'email'
  if (email && !EMAIL_PATTERN.test(email)) return 'email-invalid'
  if (required.phone && !String(meta.clientPhone || '').trim()) return 'phone'
  if (required.info && !String(meta.clientAdditionalInfo || '').trim()) return 'info'
  return ''
}
