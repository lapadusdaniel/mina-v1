import { tt, getLocale } from '../../i18n'

function toDate(value) {
  if (!value) return null
  const d = typeof value?.toDate === 'function' ? value.toDate() : new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

function formatDate(value, options) {
  const d = toDate(value)
  if (!d) return ''
  return d.toLocaleDateString(getLocale().lang === 'en' ? 'en-GB' : 'ro-RO', options)
}

export function formatStorage(bytes) {
  const value = Math.max(0, Number(bytes) || 0)
  if (!value) return ''
  const gb = value / 1024 ** 3
  const text = gb >= 1 ? `${gb.toFixed(1)} GB` : `${Math.max(1, Math.round(value / 1024 ** 2))} MB`
  return getLocale().lang === 'en' ? text : text.replace('.', ',')
}

// One line under the gallery title in the dashboard:
// event date · photos · storage · expiry. Empty parts are left out.
export function formatGalleryMeta(galerie = {}, photoCount = 0) {
  const parts = []
  const eventDate = formatDate(galerie?.dataEveniment || galerie?.data, { day: 'numeric', month: 'long', year: 'numeric' })
  if (eventDate) parts.push(eventDate)
  const count = Math.max(0, Number(photoCount) || 0)
  parts.push(count === 1 ? tt('cg.n_photos_one') : tt('cg.n_photos', { n: count }))
  const storage = formatStorage(galerie?.storageBytes)
  if (storage) parts.push(storage)
  const expiry = formatDate(galerie?.dataExpirare || galerie?.expiresAt, { day: 'numeric', month: 'short', year: 'numeric' })
  if (expiry) parts.push(tt('gallery.meta_expires', { date: expiry }))
  return parts
}
