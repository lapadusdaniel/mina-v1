// What the client is told about when the gallery stops being available.
const DAY_MS = 24 * 60 * 60 * 1000
export const EXPIRY_SOON_DAYS = 14

function toDate(value) {
  if (value == null) return null
  const d = typeof value?.toDate === 'function' ? value.toDate() : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

// { date, daysLeft, soon } for a gallery that has not expired yet, else null.
// daysLeft counts calendar days: 0 means it ends today.
export function galleryExpiryInfo(expiryValue, now = new Date()) {
  const date = toDate(expiryValue)
  if (!date || date <= now) return null
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfExpiryDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const daysLeft = Math.max(0, Math.round((startOfExpiryDay - startOfToday) / DAY_MS))
  return { date, daysLeft, soon: daysLeft <= EXPIRY_SOON_DAYS }
}
