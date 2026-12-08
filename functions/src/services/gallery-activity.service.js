'use strict'

// Counts client activity on a gallery: how many times it was opened and how
// many photos were downloaded. Clients cannot write to galerii/{id} directly,
// so the counters go through the recordGalleryActivity function.

const ACTIVITY_FIELDS = {
  view: 'vizualizari',
  download: 'descarcari',
}

const MAX_DOWNLOADS_PER_REPORT = 5000

// When a client last opened the gallery (shown in the dashboard list).
const LAST_VIEW_FIELD = 'ultimaVizualizare'

function timestampToMillis(value) {
  if (!value) return NaN
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  const parsed = Date.parse(String(value))
  return Number.isFinite(parsed) ? parsed : NaN
}

// Returns { kind, field, count } for a valid report, or null.
// A view always counts as 1; a download report carries the number of photos
// downloaded, capped at the number of photos in the gallery.
function normalizeActivityReport(data = {}, galleryData = {}) {
  const kind = String(data?.kind || '').trim().toLowerCase()
  const field = ACTIVITY_FIELDS[kind]
  if (!field) return null
  if (kind === 'view') return { kind, field, count: 1 }

  const raw = Math.floor(Number(data?.count))
  if (!Number.isFinite(raw) || raw < 1) return null
  const photoCount = Math.floor(Number(galleryData?.poze))
  const cap = Number.isFinite(photoCount) && photoCount > 0
    ? Math.min(photoCount, MAX_DOWNLOADS_PER_REPORT)
    : MAX_DOWNLOADS_PER_REPORT
  return { kind, field, count: Math.min(raw, cap) }
}

// Only galleries a client can actually open are counted, and the photographer's
// own visits (signed in as the owner) are left out.
function shouldCountGalleryActivity(galleryData = {}, viewerUid = '', nowMs = Date.now()) {
  if (!galleryData || typeof galleryData !== 'object') return false
  const status = String(galleryData.status || '').trim().toLowerCase()
  if (status === 'trash') return false
  if (galleryData.statusActiv === false) return false
  const ownerUid = String(galleryData.userId || '').trim()
  if (viewerUid && ownerUid && viewerUid === ownerUid) return false
  const expiryMs = timestampToMillis(galleryData.dataExpirareTs || galleryData.dataExpirare)
  if (Number.isFinite(expiryMs) && expiryMs < nowMs) return false
  return true
}

// The downloaded photos of a report, for the per-photo counts: only originals
// of this gallery, no duplicates, at most MAX_DOWNLOADS_PER_REPORT.
function normalizeDownloadedPhotoKeys(keys, galleryId) {
  if (!Array.isArray(keys) || !galleryId) return []
  const prefix = `galerii/${galleryId}/originals/`
  const unique = new Set()
  for (const key of keys) {
    const value = String(key || '').trim()
    if (!value.startsWith(prefix) || value.length > 600 || value.includes('..')) continue
    unique.add(value)
    if (unique.size >= MAX_DOWNLOADS_PER_REPORT) break
  }
  return [...unique]
}

module.exports = {
  normalizeDownloadedPhotoKeys,
  ACTIVITY_FIELDS,
  LAST_VIEW_FIELD,
  MAX_DOWNLOADS_PER_REPORT,
  normalizeActivityReport,
  shouldCountGalleryActivity,
}
