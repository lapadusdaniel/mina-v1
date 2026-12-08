// Galleries that stop being available soon, for the "Expiring soon" filter
// in the photographer's gallery list.
export const EXPIRING_SOON_DAYS = 30
const DAY_MS = 24 * 60 * 60 * 1000

function toMillis(value) {
  if (!value) return NaN
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (typeof value.toDate === 'function') return value.toDate().getTime()
  if (value instanceof Date) return value.getTime()
  const parsed = typeof value === 'number' ? value : Date.parse(String(value))
  return Number.isFinite(parsed) ? parsed : NaN
}

export function galleryExpiryMillis(gallery) {
  return toMillis(gallery?.dataExpirare ?? gallery?.expiresAt ?? gallery?.dataExpirarii)
}

// Active (not archived, not in the trash) and ending within the next 30 days.
export function isExpiringSoon(gallery, now = Date.now(), days = EXPIRING_SOON_DAYS) {
  if (!gallery || gallery.status === 'trash' || gallery.status === 'archived') return false
  const expiry = galleryExpiryMillis(gallery)
  return Number.isFinite(expiry) && expiry - now <= days * DAY_MS
}
