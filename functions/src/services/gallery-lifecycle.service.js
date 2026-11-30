'use strict'

// Gallery storage lifecycle, wfolio-style:
// - every gallery has an expiry date: 3 months by default, at most 12 months ahead;
// - photographers get a reminder 7 days before expiry;
// - expired galleries move to Trash (restorable for 30 days), then are purged.
// Pure helpers so the nightly job can be unit-tested.

const DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_GALLERY_STORAGE_MONTHS = 3
const MAX_GALLERY_STORAGE_MONTHS = 12
const EXPIRY_REMINDER_DAYS = 7
// Galleries whose expiry passed before this rule existed were only archived,
// never deleted. Instead of trashing them on the first run, they get a grace
// period (and the 7-day reminder) so nothing old disappears without warning.
const LIFECYCLE_ROLLOUT_MS = Date.parse('2026-12-01T00:00:00.000Z')
const ROLLOUT_GRACE_DAYS = 30

function addMonths(baseMs, months) {
  const date = new Date(baseMs)
  date.setMonth(date.getMonth() + months)
  return date.getTime()
}

function toMillis(value) {
  if (!value) return null
  if (typeof value?.toMillis === 'function') return value.toMillis()
  if (typeof value?.toDate === 'function') return value.toDate().getTime()
  if (value instanceof Date) return value.getTime()
  const parsed = Date.parse(String(value))
  return Number.isFinite(parsed) ? parsed : null
}

function galleryExpiryMs(gallery) {
  return toMillis(gallery?.dataExpirareTs) ?? toMillis(gallery?.dataExpirare)
}

function maxExpiryMs(nowMs) {
  // One extra day of slack so a date picked as "1 year from today" is accepted.
  return addMonths(nowMs, MAX_GALLERY_STORAGE_MONTHS) + DAY_MS
}

/**
 * Normalizes an expiry chosen by the photographer: missing or invalid → default,
 * past → default, beyond the maximum → clamped to the maximum.
 * @returns {number} expiry in ms
 */
function normalizeExpiryMs(requestedMs, nowMs) {
  const value = Number(requestedMs)
  if (!Number.isFinite(value) || value <= nowMs) {
    return addMonths(nowMs, DEFAULT_GALLERY_STORAGE_MONTHS)
  }
  return Math.min(value, maxExpiryMs(nowMs))
}

function isLiveStatus(status) {
  const normalized = String(status || 'active').trim().toLowerCase()
  return normalized !== 'trash'
}

/**
 * Decides what the nightly job does with each gallery.
 * @param {{galleries: Array<object>, nowMs: number}} input
 * @returns {{clamp: Array<{id:string, userId:string, expiryMs:number}>,
 *            remind: Array<{id:string, userId:string, expiryMs:number, name:string}>,
 *            expire: Array<{id:string, userId:string, name:string}>}}
 */
function planGalleryLifecycle({ galleries = [], nowMs }) {
  const clamp = []
  const remind = []
  const expire = []
  const limitMs = maxExpiryMs(nowMs)

  for (const gallery of galleries) {
    if (!gallery?.id || !isLiveStatus(gallery.status)) continue
    const userId = String(gallery.userId || '')
    const name = String(gallery.nume || gallery.name || 'Galerie')
    const expiry = galleryExpiryMs(gallery)

    if (expiry === null) {
      // Galleries created before the rule get a full year from today.
      clamp.push({ id: gallery.id, userId, expiryMs: addMonths(nowMs, MAX_GALLERY_STORAGE_MONTHS) })
      continue
    }
    if (expiry > limitMs) {
      clamp.push({ id: gallery.id, userId, expiryMs: addMonths(nowMs, MAX_GALLERY_STORAGE_MONTHS) })
      continue
    }
    if (expiry <= nowMs && expiry < LIFECYCLE_ROLLOUT_MS) {
      clamp.push({ id: gallery.id, userId, expiryMs: nowMs + ROLLOUT_GRACE_DAYS * DAY_MS })
      continue
    }
    if (expiry <= nowMs) {
      expire.push({ id: gallery.id, userId, name })
      continue
    }
    const remindFrom = expiry - EXPIRY_REMINDER_DAYS * DAY_MS
    const alreadyReminded = toMillis(gallery.expiryReminderFor) === expiry
    if (nowMs >= remindFrom && !alreadyReminded) {
      remind.push({ id: gallery.id, userId, expiryMs: expiry, name })
    }
  }

  return { clamp, remind, expire }
}

module.exports = {
  DAY_MS,
  DEFAULT_GALLERY_STORAGE_MONTHS,
  MAX_GALLERY_STORAGE_MONTHS,
  EXPIRY_REMINDER_DAYS,
  LIFECYCLE_ROLLOUT_MS,
  ROLLOUT_GRACE_DAYS,
  addMonths,
  galleryExpiryMs,
  normalizeExpiryMs,
  planGalleryLifecycle,
}
