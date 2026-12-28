'use strict'

// Gallery storage lifecycle:
// - paid plans: no expiry unless the photographer chooses a period or a date;
// - Free: always an expiry date, 3 months by default and at most;
// - when a subscription ends, its galleries get 3 months, and the photographer's
//   own choice comes back if they subscribe again;
// - photographers get a reminder 7 days before expiry;
// - expired galleries move to Trash (restorable for 30 days), then are purged.
// Pure helpers so the nightly job can be unit-tested.

const DAY_MS = 24 * 60 * 60 * 1000
const DEFAULT_GALLERY_STORAGE_MONTHS = 3
const MAX_FREE_STORAGE_MONTHS = 3
const FREE_PLAN = 'Free'
// Free galleries made before this date keep the period they were given (up to
// 12 months under the old rule).
const FREE_LIMIT_START_MS = Date.parse('2027-02-01T00:00:00.000Z')
const OLD_MAX_STORAGE_MONTHS = 12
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

function maxFreeExpiryMs(nowMs, months = MAX_FREE_STORAGE_MONTHS) {
  // One extra day of slack so a date picked as "3 months from today" is accepted.
  return addMonths(nowMs, months) + DAY_MS
}

function isPaidPlan(plan) {
  return Boolean(plan) && plan !== FREE_PLAN
}

/**
 * Normalizes an expiry chosen by the photographer.
 * Paid plans: any future date is kept; missing, invalid or past → no expiry.
 * Free: missing, invalid or past → default; beyond the maximum → the maximum.
 * @returns {number|null} expiry in ms, or null when the gallery does not expire
 */
function normalizeExpiryMs(requestedMs, nowMs, plan = FREE_PLAN) {
  const value = requestedMs === null ? NaN : Number(requestedMs)
  const isFuture = Number.isFinite(value) && value > nowMs
  if (isPaidPlan(plan)) return isFuture ? value : null
  if (!isFuture) return addMonths(nowMs, DEFAULT_GALLERY_STORAGE_MONTHS)
  return Math.min(value, maxFreeExpiryMs(nowMs))
}

/** Free gallery from before the 3-month limit, still within the old 12 months. */
function keepsOldFreePeriod(gallery, expiryMs, nowMs) {
  const createdMs = toMillis(gallery.createdAt) ?? toMillis(gallery.data)
  return createdMs !== null && createdMs < FREE_LIMIT_START_MS
    && expiryMs <= maxFreeExpiryMs(nowMs, OLD_MAX_STORAGE_MONTHS)
}

function isLiveStatus(status) {
  const normalized = String(status || 'active').trim().toLowerCase()
  return normalized !== 'trash'
}

/**
 * Decides what the nightly job does with each gallery.
 * planByUser: Map uid → plan name. A photographer missing from it (their plan
 * could not be read) gets no new expiry date.
 * @param {{galleries: Array<object>, nowMs: number, planByUser: Map<string,string>}} input
 * @returns {{clamp: Array<{id:string, userId:string, expiryMs:number, previousMs:number|null, planEnded:boolean}>,
 *            restore: Array<{id:string, userId:string, expiryMs:number|null}>,
 *            remind: Array<{id:string, userId:string, expiryMs:number, name:string}>,
 *            expire: Array<{id:string, userId:string, name:string}>}}
 */
function planGalleryLifecycle({ galleries = [], nowMs, planByUser = new Map() }) {
  const clamp = []
  const restore = []
  const remind = []
  const expire = []

  for (const gallery of galleries) {
    if (!gallery?.id || !isLiveStatus(gallery.status)) continue
    const userId = String(gallery.userId || '')
    const name = String(gallery.nume || gallery.name || 'Galerie')
    const expiry = galleryExpiryMs(gallery)
    const plan = planByUser.get(userId)
    // This date was set by the job because the subscription had ended.
    const setByPlanEnd = expiry !== null && toMillis(gallery.planExpirySetFor) === expiry

    if (setByPlanEnd && plan !== FREE_PLAN) {
      if (isPaidPlan(plan)) {
        const previous = toMillis(gallery.expiryBeforePlanEnd)
        restore.push({ id: gallery.id, userId, expiryMs: previous !== null && previous > nowMs ? previous : null })
      }
      continue
    }
    if (plan === FREE_PLAN && (
      expiry === null
      || (expiry > maxFreeExpiryMs(nowMs) && !keepsOldFreePeriod(gallery, expiry, nowMs))
    )) {
      clamp.push({
        id: gallery.id,
        userId,
        expiryMs: addMonths(nowMs, DEFAULT_GALLERY_STORAGE_MONTHS),
        previousMs: expiry,
        planEnded: true,
      })
      continue
    }
    if (expiry === null) continue
    if (expiry <= nowMs && expiry < LIFECYCLE_ROLLOUT_MS) {
      clamp.push({ id: gallery.id, userId, expiryMs: nowMs + ROLLOUT_GRACE_DAYS * DAY_MS, previousMs: null, planEnded: false })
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

  return { clamp, restore, remind, expire }
}

module.exports = {
  DAY_MS,
  DEFAULT_GALLERY_STORAGE_MONTHS,
  MAX_FREE_STORAGE_MONTHS,
  FREE_LIMIT_START_MS,
  EXPIRY_REMINDER_DAYS,
  LIFECYCLE_ROLLOUT_MS,
  ROLLOUT_GRACE_DAYS,
  addMonths,
  galleryExpiryMs,
  isPaidPlan,
  normalizeExpiryMs,
  planGalleryLifecycle,
}
