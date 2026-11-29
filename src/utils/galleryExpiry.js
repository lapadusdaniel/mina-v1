// Gallery expiry rules shared by the settings form and tests.
// Kept free of imports so it runs under plain Node.

export const STORAGE_DURATION_OPTIONS = [
  { key: '1month', label: '1 lună', months: 1 },
  { key: '3months', label: '3 luni', months: 3 },
  { key: '6months', label: '6 luni', months: 6 },
  { key: '1year', label: '1 an', months: 12 },
]

// Every gallery expires (wfolio-style): 3 months by default, at most 12 months
// ahead, then 30 days in Trash. The nightly server job enforces the same limits.
export const DEFAULT_STORAGE_DURATION = '3months'
export const MAX_STORAGE_MONTHS = 12
export const STORAGE_RULES_HINT = 'Galeria expiră automat: maximum un an de azi. După expirare stă 30 de zile în coș, de unde o poți restaura.'

const STORAGE_DURATION_BY_KEY = STORAGE_DURATION_OPTIONS.reduce((acc, option) => {
  acc[option.key] = option
  return acc
}, {})

export function addMonths(baseDate, months) {
  const value = new Date(baseDate)
  value.setMonth(value.getMonth() + months)
  return value
}

export function toDateInputValue(value) {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().slice(0, 10)
}

export function getExpiryDateBounds(now = new Date()) {
  const min = new Date(now)
  min.setDate(min.getDate() + 1)
  return {
    min: toDateInputValue(min),
    max: toDateInputValue(addMonths(now, MAX_STORAGE_MONTHS)),
  }
}

export function resolveStoreUntil({ storageDuration, storeUntil }, now = new Date()) {
  const maxExpiry = addMonths(now, MAX_STORAGE_MONTHS)
  maxExpiry.setHours(23, 59, 59, 999)
  if (storeUntil) {
    const explicitDate = new Date(storeUntil)
    if (!Number.isNaN(explicitDate.getTime()) && explicitDate.getTime() > now.getTime()) {
      return (explicitDate > maxExpiry ? maxExpiry : explicitDate).toISOString()
    }
  }
  // Periods count from today, not from the shoot date, so a gallery created
  // weeks after the event still gets its full period.
  const duration = STORAGE_DURATION_BY_KEY[storageDuration] || STORAGE_DURATION_BY_KEY[DEFAULT_STORAGE_DURATION]
  const expiry = addMonths(now, duration.months)
  return (expiry > maxExpiry ? maxExpiry : expiry).toISOString()
}
