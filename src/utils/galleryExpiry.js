// Gallery expiry rules shared by the settings form and tests.
// Kept free of imports so it runs under plain Node.
// Paid plans: no expiry by default, or a period or date the photographer picks.
// Free: 1 or 3 months. The server applies the same limits.

export const UNLIMITED_DURATION = 'unlimited'
export const CUSTOM_DURATION = 'custom'

export const STORAGE_DURATION_OPTIONS = [
  { key: '1month', label: '1 lună', months: 1 },
  { key: '3months', label: '3 luni', months: 3 },
  { key: '1year', label: '12 luni', months: 12 },
  { key: UNLIMITED_DURATION, label: 'Fără expirare', months: null },
]

export const DEFAULT_STORAGE_DURATION = '3months'
export const MAX_FREE_STORAGE_MONTHS = 3

const STORAGE_DURATION_BY_KEY = STORAGE_DURATION_OPTIONS.reduce((acc, option) => {
  acc[option.key] = option
  return acc
}, {})

export function getStorageDurationOptions(isPaid = false) {
  if (isPaid) return STORAGE_DURATION_OPTIONS
  return STORAGE_DURATION_OPTIONS.filter((option) => option.months && option.months <= MAX_FREE_STORAGE_MONTHS)
}

/** The period in effect: the chosen one if the plan has it, else the plan's default. */
export function effectiveStorageDuration(storageDuration, isPaid = false) {
  const isAvailable = getStorageDurationOptions(isPaid).some((option) => option.key === storageDuration)
  if (isAvailable) return storageDuration
  return isPaid ? UNLIMITED_DURATION : DEFAULT_STORAGE_DURATION
}

export function addMonths(baseDate, months) {
  const value = new Date(baseDate)
  value.setMonth(value.getMonth() + months)
  return value
}

export function toDateInputValue(value) {
  if (!value) return ''
  const date = value?.toDate ? value.toDate() : value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toISOString().slice(0, 10)
}

export function getExpiryDateBounds(now = new Date(), isPaid = false) {
  const min = new Date(now)
  min.setDate(min.getDate() + 1)
  return {
    min: toDateInputValue(min),
    max: isPaid ? undefined : toDateInputValue(addMonths(now, MAX_FREE_STORAGE_MONTHS)),
  }
}

/** Expiry as an ISO date, or null when the gallery does not expire. */
export function resolveStoreUntil({ storageDuration, storeUntil, isPaid = false }, now = new Date()) {
  const maxExpiry = addMonths(now, MAX_FREE_STORAGE_MONTHS)
  maxExpiry.setHours(23, 59, 59, 999)
  if (storeUntil) {
    const explicitDate = new Date(storeUntil)
    if (!Number.isNaN(explicitDate.getTime()) && explicitDate.getTime() > now.getTime()) {
      return (!isPaid && explicitDate > maxExpiry ? maxExpiry : explicitDate).toISOString()
    }
  }
  // Periods count from today, not from the shoot date, so a gallery created
  // weeks after the event still gets its full period.
  const duration = STORAGE_DURATION_BY_KEY[effectiveStorageDuration(storageDuration, isPaid)]
  return duration.months ? addMonths(now, duration.months).toISOString() : null
}
