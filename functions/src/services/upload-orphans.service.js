'use strict'

// Leftovers of interrupted uploads: a photo whose files reached Backblaze but
// whose upload stopped before Mina recorded it (galerii/{id}/photos). When the
// same photo was uploaded again and recorded, the leftover is a duplicate the
// dashboard and the client gallery still show. Only such duplicates are
// removed, and only after a day, so an upload in progress is never touched.

const ORPHAN_MIN_AGE_MS = 24 * 60 * 60 * 1000
const VARIANT_FOLDERS = new Set(['originals', 'medium', 'thumbnails'])

// galerii/{id}/{variant}/{timestamp}-{index}-{name}.{ext}
function parseVariantKey(fileName = '') {
  const parts = String(fileName || '').split('/')
  if (parts.length !== 4 || parts[0] !== 'galerii' || !VARIANT_FOLDERS.has(parts[2])) return null
  const file = parts[3]
  const stem = file.replace(/\.[^.]+$/, '')
  if (!stem) return null
  return { galleryId: parts[1], variant: parts[2], stem }
}

// The photo's own name, without Mina's upload prefix and extension.
function plainName(stem = '') {
  return String(stem || '').replace(/^\d+-\d+-/, '').replace(/\.[^.]+$/, '')
}

function createOrphanCollector() {
  const galleries = new Map()
  function add(version) {
    const parsed = parseVariantKey(version?.fileName)
    if (!parsed) return
    if (String(version?.action || 'upload') !== 'upload') return
    if (!galleries.has(parsed.galleryId)) galleries.set(parsed.galleryId, new Map())
    const stems = galleries.get(parsed.galleryId)
    if (!stems.has(parsed.stem)) stems.set(parsed.stem, { newestUploadAt: 0, versions: [] })
    const entry = stems.get(parsed.stem)
    entry.newestUploadAt = Math.max(entry.newestUploadAt, Number(version?.uploadTimestamp || 0))
    entry.versions.push({
      fileId: version.fileId,
      fileName: version.fileName,
      bytes: Math.max(0, Number(version?.contentLength || 0)),
    })
  }
  return { add, galleries }
}

// Galleries worth checking: more photo files in storage than photos recorded.
function galleriesWithExtraFiles(collected, galleries = []) {
  const recordedCount = new Map(galleries.map((gallery) => [gallery.id, Math.max(0, Number(gallery?.poze || 0))]))
  const result = []
  for (const [galleryId, stems] of collected || []) {
    if (!recordedCount.has(galleryId)) continue
    if (stems.size > recordedCount.get(galleryId)) result.push(galleryId)
  }
  return result
}

// File versions to delete in one gallery: unrecorded photos whose name is
// already recorded (a duplicate), last written more than a day ago.
// A gallery with no recorded photos (older galleries) is never touched.
function duplicateOrphanVersions({ stems, recordedKeys, now = Date.now(), minAgeMs = ORPHAN_MIN_AGE_MS }) {
  const recordedStems = new Set()
  const recordedNames = new Set()
  for (const key of recordedKeys || []) {
    const parsed = parseVariantKey(key)
    if (!parsed) continue
    recordedStems.add(parsed.stem)
    recordedNames.add(plainName(parsed.stem))
  }
  if (recordedStems.size === 0) return { versions: [], photos: 0, bytes: 0 }

  const versions = []
  let photos = 0
  let bytes = 0
  for (const [stem, entry] of stems || []) {
    if (recordedStems.has(stem)) continue
    if (!recordedNames.has(plainName(stem))) continue
    if (now - entry.newestUploadAt < minAgeMs) continue
    photos += 1
    for (const version of entry.versions) {
      versions.push(version)
      bytes += version.bytes
    }
  }
  return { versions, photos, bytes }
}

module.exports = {
  ORPHAN_MIN_AGE_MS,
  createOrphanCollector,
  duplicateOrphanVersions,
  galleriesWithExtraFiles,
  parseVariantKey,
  plainName,
}
