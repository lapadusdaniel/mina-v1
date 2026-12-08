'use strict'

// Link previews for client galleries (WhatsApp, Messenger, Facebook, iMessage):
// these apps read only the page's meta tags, so /g/{slug} is served with the
// gallery's name and cover instead of the generic Mina ones.

const SITE_ORIGIN = 'https://cloudbymina.com'
const PREVIEW_WIDTH = 1200
const PREVIEW_HEIGHT = 630
const PREVIEW_IMAGE_NAME = 'coperta.jpg'

function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// "/g/{slug}" or "/g/{slug}/coperta.jpg" → { slug, image }
function parsePreviewPath(pathname = '') {
  const match = String(pathname).match(/^\/g\/([^/?#]+)(\/[^/?#]*)?\/?$/)
  if (!match) return null
  let slug = ''
  try { slug = decodeURIComponent(match[1]).trim().toLowerCase() } catch (_) { return null }
  if (!/^[a-z0-9][a-z0-9-]{0,159}$/.test(slug)) return null
  const rest = match[2] || ''
  if (rest === `/${PREVIEW_IMAGE_NAME}`) return { slug, image: true }
  return { slug, image: false }
}

// Whether the cover may be shown to anyone holding the link: not for
// password-protected or token-only galleries, nor ones the client can't open.
function canShowCover(gallery = {}, now = Date.now()) {
  if (!gallery || gallery.status === 'trash' || gallery.statusActiv === false) return false
  if (gallery.settings?.privacy?.passwordProtected === true) return false
  if (gallery.publicShareRequired === true) return false
  const expires = gallery.dataExpirare ? Date.parse(gallery.dataExpirare?.toDate ? gallery.dataExpirare.toDate().toISOString() : gallery.dataExpirare) : NaN
  if (Number.isFinite(expires) && expires < now) return false
  return true
}

function isGalleryOpen(gallery = {}) {
  return !!gallery && gallery.status !== 'trash' && gallery.statusActiv !== false
}

function previewLanguage(gallery = {}, photographerLanguage = 'ro') {
  const chosen = String(gallery?.settings?.main?.clientLanguage || '').toLowerCase()
  if (chosen === 'ro' || chosen === 'en') return chosen
  return String(photographerLanguage || '').toLowerCase() === 'en' ? 'en' : 'ro'
}

// Medium copy (2048 px webp) of an original key.
function mediumKeyForOriginal(key = '') {
  const match = String(key).match(/^galerii\/([^/]+)\/originals\/(.+)$/)
  if (!match) return ''
  return `galerii/${match[1]}/medium/${match[2].replace(/\.[^.]+$/, '')}.webp`
}

// Small stable tag so a new cover gets a new image URL (apps cache by URL).
function coverVersion(key = '') {
  let hash = 0
  for (const char of String(key)) hash = ((hash * 31) + char.charCodeAt(0)) >>> 0
  return hash.toString(36)
}

function buildGalleryPreview({ gallery, slug, brandName = '', language = 'ro', coverKey = '' }) {
  const isEn = language === 'en'
  const name = String(gallery?.nume || gallery?.name || '').trim() || (isEn ? 'Photo gallery' : 'Galerie foto')
  const brand = String(brandName || '').trim()
  const description = brand
    ? (isEn ? `Photo gallery by ${brand}` : `Galerie foto de la ${brand}`)
    : (isEn ? 'Photo gallery on Mina' : 'Galerie foto pe Mina')
  const url = `${SITE_ORIGIN}/g/${encodeURIComponent(slug)}`
  const showCover = !!coverKey && canShowCover(gallery)
  return {
    title: brand ? `${name} · ${brand}` : name,
    description,
    url,
    locale: isEn ? 'en_US' : 'ro_RO',
    lang: isEn ? 'en' : 'ro',
    image: showCover ? `${url}/${PREVIEW_IMAGE_NAME}?v=${coverVersion(coverKey)}` : '',
    imageAlt: name,
  }
}

function replaceMeta(html, attr, key, value) {
  const pattern = new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")[^"]*(")`, 'i')
  return html.replace(pattern, `$1${escapeAttr(value)}$2`)
}

// Puts the gallery's title, description and cover into the site's index.html.
function injectPreviewMeta(html, preview) {
  if (!preview) return html
  let out = String(html)
  out = out.replace(/<title>[^<]*<\/title>/i, `<title>${escapeAttr(preview.title)}</title>`)
  out = out.replace(/<html lang="[^"]*"/i, `<html lang="${preview.lang}"`)
  out = replaceMeta(out, 'name', 'description', preview.description)
  // Client galleries are private pages: keep them out of search engines.
  out = replaceMeta(out, 'name', 'robots', 'noindex, nofollow')
  out = out.replace(/(<link rel="canonical" href=")[^"]*(")/i, `$1${escapeAttr(preview.url)}$2`)
  out = replaceMeta(out, 'property', 'og:locale', preview.locale)
  out = replaceMeta(out, 'property', 'og:title', preview.title)
  out = replaceMeta(out, 'property', 'og:description', preview.description)
  out = replaceMeta(out, 'property', 'og:url', preview.url)
  out = replaceMeta(out, 'name', 'twitter:title', preview.title)
  out = replaceMeta(out, 'name', 'twitter:description', preview.description)
  if (preview.image) {
    out = replaceMeta(out, 'property', 'og:image', preview.image)
    out = replaceMeta(out, 'property', 'og:image:alt', preview.imageAlt)
    out = replaceMeta(out, 'name', 'twitter:image', preview.image)
  }
  return out
}

// Crop box for a 1200×630 preview that keeps the photographer's focal point
// (percent x/y, default centre) in view.
function coverCropBox(width, height, focal = null, targetWidth = PREVIEW_WIDTH, targetHeight = PREVIEW_HEIGHT) {
  const w = Math.max(1, Math.round(Number(width) || 0))
  const h = Math.max(1, Math.round(Number(height) || 0))
  const ratio = targetWidth / targetHeight
  let cropW = w
  let cropH = Math.round(w / ratio)
  if (cropH > h) {
    cropH = h
    cropW = Math.round(h * ratio)
  }
  const fx = Number.isFinite(Number(focal?.x)) ? Math.max(0, Math.min(100, Number(focal.x))) / 100 : 0.5
  const fy = Number.isFinite(Number(focal?.y)) ? Math.max(0, Math.min(100, Number(focal.y))) / 100 : 0.5
  const left = Math.round(Math.max(0, Math.min(w - cropW, fx * w - cropW / 2)))
  const top = Math.round(Math.max(0, Math.min(h - cropH, fy * h - cropH / 2)))
  return { left, top, width: cropW, height: cropH }
}

module.exports = {
  PREVIEW_HEIGHT,
  PREVIEW_IMAGE_NAME,
  PREVIEW_WIDTH,
  SITE_ORIGIN,
  buildGalleryPreview,
  canShowCover,
  coverCropBox,
  coverVersion,
  injectPreviewMeta,
  isGalleryOpen,
  mediumKeyForOriginal,
  parsePreviewPath,
  previewLanguage,
}
