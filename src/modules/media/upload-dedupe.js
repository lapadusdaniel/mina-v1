// Resuming an upload without duplicates: photos already in the gallery are
// recognised by file name and last-modified time and left out.
// Stored keys look like galerii/{id}/originals/{timestamp}-{index}-{safe name}.

export function safeUploadName(name = '') {
  return String(name || 'image').replace(/[^a-zA-Z0-9.-]/g, '_')
}

export function uploadedNameFromKey(key = '') {
  const fileName = String(key || '').split('/').pop() || ''
  return fileName.replace(/^\d+-\d+-/, '')
}

function toMillis(value) {
  if (!value) return null
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (value instanceof Date) return value.getTime()
  if (typeof value.seconds === 'number') return value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6)
  const parsed = typeof value === 'number' ? value : Date.parse(String(value))
  return Number.isFinite(parsed) ? parsed : null
}

// Splits the chosen files into those not in the gallery yet and those already
// uploaded. A stored photo without a saved modification time matches by name.
export function splitAlreadyUploaded(files = [], existingPhotos = []) {
  const known = new Map()
  existingPhotos.forEach((photo) => {
    const name = uploadedNameFromKey(photo?.key)
    if (!name) return
    if (!known.has(name)) known.set(name, new Set())
    const millis = toMillis(photo?.lastModified)
    known.get(name).add(millis === null ? 'any' : millis)
  })

  const fresh = []
  const duplicates = []
  ;(Array.isArray(files) ? files : Array.from(files || [])).forEach((file) => {
    const stamps = known.get(safeUploadName(file?.name))
    const isDuplicate = Boolean(stamps) && (stamps.has('any') || stamps.has(Number(file?.lastModified)))
    if (isDuplicate) duplicates.push(file)
    else fresh.push(file)
  })
  return { fresh, duplicates }
}
