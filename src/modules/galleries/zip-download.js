import { Zip, ZipPassThrough } from 'fflate'

// Photos are already compressed (JPEG/HEIC), so files are stored, not deflated:
// building the archive stays fast and light on the CPU, even on phones.

// A part is closed once it reaches this size, so a very large selection never
// has to be held by the browser as one huge archive. Phones get smaller parts:
// they have less room, both in memory and for the browser's temporary files.
export const ZIP_PART_LIMIT_DESKTOP = 1536 * 1024 * 1024
export const ZIP_PART_LIMIT_MOBILE = 256 * 1024 * 1024

// Control characters are stripped on purpose: they are not allowed in file names.
// eslint-disable-next-line no-control-regex
const INVALID_NAME_CHARS =/[\\/:*?"<>|\u0000-\u001f]+/g

export function sanitizeZipBaseName(value, fallback = 'galerie') {
  const clean = String(value || '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(INVALID_NAME_CHARS, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    .replace(/[. ]+$/, '')
  return clean || fallback
}

export function zipPartFileName(baseName, partNumber, multiPart) {
  return multiPart ? `${baseName} - partea ${partNumber}.zip` : `${baseName}.zip`
}

/** Returns a unique file name for the archive, adding " (2)", " (3)"… before the extension. */
export function uniqueEntryName(name, usedNames) {
  const base = String(name || '').replace(INVALID_NAME_CHARS, '_').trim() || 'foto.jpg'
  const withExt = base.includes('.') ? base : `${base}.jpg`
  let candidate = withExt
  let counter = 2
  while (usedNames.has(candidate.toLowerCase())) {
    const dot = withExt.lastIndexOf('.')
    candidate = `${withExt.slice(0, dot)} (${counter})${withExt.slice(dot)}`
    counter += 1
  }
  usedNames.add(candidate.toLowerCase())
  return candidate
}

function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob)
  try {
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  } finally {
    // Give the browser time to start reading a large blob before releasing it.
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}

/**
 * Collects photos into ZIP archives and saves each one when it is finished.
 * `save(blob, fileName)` can be replaced in tests.
 */
export function createZipSession(options = {}) {
  const baseName = sanitizeZipBaseName(options.baseName)
  const partLimitBytes = Math.max(1, Number(options.partLimitBytes) || ZIP_PART_LIMIT_DESKTOP)
  const save = options.save || saveBlob

  let part = null
  let source = null // the photo being added now: { blob, data }
  let partNumber = 0
  let savedParts = 0
  let multiPart = Boolean(options.multiPart)
  const usedNames = new Set()

  const openPart = () => {
    const chunks = []
    let failure = null
    const zip = new Zip((error, chunk) => {
      if (error) { failure = error; return }
      // The photo itself stays in its Blob, which the browser can keep on disk.
      // Holding the bytes here instead put the whole archive in the page's
      // memory, and Chrome on Android closed the page ("Aw, Snap!").
      chunks.push(source && chunk === source.data ? source.blob : chunk)
    })
    partNumber += 1
    // Once one archive has been saved, every later one is numbered.
    if (savedParts > 0) multiPart = true
    part = { zip, chunks, bytes: 0, files: 0, getError: () => failure }
  }

  const closePart = () => {
    if (!part) return null
    const current = part
    part = null
    if (current.files === 0) return null
    current.zip.end()
    const error = current.getError()
    if (error) throw error
    const blob = new Blob(current.chunks, { type: 'application/zip' })
    const fileName = zipPartFileName(baseName, partNumber, multiPart)
    savedParts += 1
    save(blob, fileName)
    return { fileName, size: blob.size }
  }

  return {
    /** Adds one photo; closes the current part first if this photo would overflow it. */
    async addFile(name, blob) {
      const size = Number(blob?.size) || 0
      // Read first: a photo that cannot be read must not leave a broken entry.
      const data = new Uint8Array(await blob.arrayBuffer())
      if (part && part.files > 0 && part.bytes + size > partLimitBytes) {
        multiPart = true
        closePart()
      }
      if (!part) openPart()

      const entry = new ZipPassThrough(uniqueEntryName(name, usedNames))
      entry.mtime = new Date()
      // Marked as made on Unix with ordinary read/write rights (rw-r--r--), as
      // archives made on a Mac are. Without it the archive says MS-DOS with no
      // rights, and the Files app on iPhone stops with "error 513".
      entry.os = 3
      entry.attrs = (0o100644 << 16) >>> 0
      part.zip.add(entry)
      source = { blob, data }
      try {
        entry.push(data, true)
      } finally {
        source = null
      }
      const error = part.getError()
      if (error) throw error
      part.bytes += size
      part.files += 1
      return size
    },

    /** Saves whatever has been collected so far (if anything). */
    finish() {
      return closePart()
    },

    get savedParts() { return savedParts },
    get pendingFiles() { return part?.files || 0 },
  }
}
