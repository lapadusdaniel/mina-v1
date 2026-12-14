// Upload queue: the photographer can pick photos for several folders one after
// another (Pregătiri, Ceremonie, Petrecere) without waiting. Each pick becomes a
// job; jobs upload one at a time, in order, and the panel shows the total.

const fileStamp = (file) => `${file?.name || ''}|${Number(file?.size || 0)}|${Number(file?.lastModified || 0)}`

/** Files already waiting in (or uploading from) the queue are not added twice. */
export function withoutQueuedFiles(files = [], queuedJobs = []) {
  const queued = new Set()
  queuedJobs.forEach((job) => (job?.files || []).forEach((file) => queued.add(fileStamp(file))))
  const fresh = []
  const repeated = []
  Array.from(files || []).forEach((file) => {
    if (queued.has(fileStamp(file))) repeated.push(file)
    else fresh.push(file)
  })
  return { fresh, repeated }
}

/**
 * Overall percent for the whole queue.
 * doneFiles: photos finished in earlier jobs; currentProgressSum: sum of the
 * per-photo percents (0–100 each) of the job running now; totalFiles: all photos
 * queued so far, finished ones included.
 */
export function queueProgressPercent(doneFiles, currentProgressSum, totalFiles) {
  const total = Math.max(0, Number(totalFiles) || 0)
  if (total === 0) return 0
  const raw = ((Math.max(0, Number(doneFiles) || 0) * 100) + Math.max(0, Number(currentProgressSum) || 0)) / total
  return Math.max(0, Math.min(100, Math.round(raw)))
}

/** Folder names still waiting after the current job, without repeats, in order. */
export function waitingFolderNames(queuedJobs = [], currentFolderName = '') {
  const names = []
  queuedJobs.forEach((job) => {
    const name = String(job?.folderName || '').trim()
    if (name && name !== currentFolderName && !names.includes(name)) names.push(name)
  })
  return names
}
