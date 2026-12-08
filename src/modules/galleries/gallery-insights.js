// Small activity hints for the photographer's dashboard.

function toMillis(value) {
  if (!value) return 0
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (typeof value.toDate === 'function') return value.toDate().getTime()
  if (typeof value.seconds === 'number') return value.seconds * 1000
  const ms = value instanceof Date ? value.getTime() : Date.parse(String(value))
  return Number.isFinite(ms) ? ms : 0
}

// When a client last opened the gallery, as { kind, when }:
// kind 'never' (no client visit yet), 'recent' (under a minute) or 'ago'
// (when = "acum 3 ore" / "3 hours ago"). null when there is nothing to say:
// an empty gallery, or views counted before the time was recorded (7–8 dec 2026).
export function lastViewInfo(gallery = {}, lang = 'ro', now = Date.now()) {
  if (!gallery || Number(gallery.poze || 0) <= 0) return null
  const at = toMillis(gallery.ultimaVizualizare)
  if (!at) return Number(gallery.vizualizari || 0) > 0 ? null : { kind: 'never', when: '' }
  const seconds = Math.max(0, Math.round((now - at) / 1000))
  if (seconds < 60) return { kind: 'recent', when: '' }
  const format = new Intl.RelativeTimeFormat(lang === 'en' ? 'en' : 'ro', { numeric: 'auto' })
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return { kind: 'ago', when: format.format(-minutes, 'minute') }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return { kind: 'ago', when: format.format(-hours, 'hour') }
  const days = Math.floor(hours / 24)
  if (days < 30) return { kind: 'ago', when: format.format(-days, 'day') }
  const months = Math.floor(days / 30)
  if (months < 12) return { kind: 'ago', when: format.format(-months, 'month') }
  return { kind: 'ago', when: format.format(-Math.floor(days / 365), 'year') }
}

// How many clients put each photo among their favourites: Map key → count.
export function countPhotoPicks(selections = []) {
  const counts = new Map()
  for (const selection of Array.isArray(selections) ? selections : []) {
    const keys = new Set(Array.isArray(selection?.keys) ? selection.keys : [])
    for (const key of keys) {
      if (!key) continue
      counts.set(key, (counts.get(key) || 0) + 1)
    }
  }
  return counts
}
