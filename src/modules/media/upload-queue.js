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

/**
 * Photos go up in file-name order (2 before 10), whatever order the browser
 * handed them over in: Finder drags and the file picker can give them reversed.
 * Camera and Lightroom names follow the order the photos were taken.
 */
export function orderForUpload(files = []) {
  return Array.from(files || []).sort((a, b) => String(a?.name || '').localeCompare(
    String(b?.name || ''),
    undefined,
    { numeric: true, sensitivity: 'base' },
  ))
}

/**
 * Stored file name: {timestamp}-{position}-{name}. The gallery lists photos in
 * the order of these names, so the position is padded (00002 before 00010).
 */
export function uploadBaseName(stamp, position, safeName) {
  return `${stamp}-${String(Math.max(0, Number(position) || 0)).padStart(5, '0')}-${safeName}`
}

// Adds a photo that just finished uploading to the list shown in the dashboard,
// in storage-key order (the order the gallery uses). A photo already listed is
// left as it is.
export function withUploadedPhoto(photos = [], photo) {
  if (!photo?.key || photos.some((item) => item?.key === photo.key)) return photos
  const next = [...photos, photo]
  next.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  return next
}
