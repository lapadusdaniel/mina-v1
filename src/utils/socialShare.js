// Distribuire pe social media din galeria clientului — logică pură (testabilă în Node).

export const SHARE_IMAGE_FORMATS = Object.freeze({
  story: Object.freeze({ id: 'story', label: 'Story', hint: 'Instagram / Facebook Story', width: 1080, height: 1920 }),
  post: Object.freeze({ id: 'post', label: 'Postare', hint: 'Instagram feed 4:5', width: 1080, height: 1350 }),
  square: Object.freeze({ id: 'square', label: 'Pătrat', hint: 'Facebook / WhatsApp', width: 1080, height: 1080 }),
})

export function getShareFormat(id) {
  return SHARE_IMAGE_FORMATS[id] || SHARE_IMAGE_FORMATS.story
}

export function buildShareText({ galleryName = '', brandName = '' } = {}) {
  const gallery = String(galleryName || '').trim()
  const brand = String(brandName || '').trim()
  if (gallery && brand) return `Fotografiile de la ${gallery}, de ${brand}`
  if (gallery) return `Fotografiile de la ${gallery}`
  if (brand) return `Fotografii de ${brand}`
  return 'Uite fotografiile noastre'
}

/**
 * Link-uri de distribuire pentru rețelele care acceptă share prin URL.
 * Instagram nu are un astfel de link: acolo folosim imaginea generată + Web Share API.
 */
export function buildShareLinks({ url = '', text = '' } = {}) {
  const cleanUrl = String(url || '').trim()
  const cleanText = String(text || '').trim()
  const encodedUrl = encodeURIComponent(cleanUrl)
  const combined = encodeURIComponent(cleanText ? `${cleanText} ${cleanUrl}` : cleanUrl)
  return {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    whatsapp: `https://wa.me/?text=${combined}`,
    telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(cleanText)}`,
    email: `mailto:?subject=${encodeURIComponent(cleanText || 'Fotografii')}&body=${combined}`,
  }
}

/**
 * Calculează decupajul „cover” al unei poze sursă într-un cadru țintă.
 * `focusX` / `focusY` (0–1) mută decupajul spre subiect.
 */
export function computeCoverCrop(srcWidth, srcHeight, dstWidth, dstHeight, focusX = 0.5, focusY = 0.5) {
  const sw = Math.max(1, Number(srcWidth) || 1)
  const sh = Math.max(1, Number(srcHeight) || 1)
  const dw = Math.max(1, Number(dstWidth) || 1)
  const dh = Math.max(1, Number(dstHeight) || 1)
  const clamp01 = (value) => Math.min(1, Math.max(0, Number.isFinite(Number(value)) ? Number(value) : 0.5))
  const targetRatio = dw / dh
  const srcRatio = sw / sh
  let cropWidth = sw
  let cropHeight = sh
  if (srcRatio > targetRatio) {
    cropWidth = sh * targetRatio
  } else {
    cropHeight = sw / targetRatio
  }
  const sx = (sw - cropWidth) * clamp01(focusX)
  const sy = (sh - cropHeight) * clamp01(focusY)
  return { sx, sy, sWidth: cropWidth, sHeight: cropHeight }
}

/**
 * Împarte un text în rânduri care încap în `maxWidth`, folosind `measure(text) => lățime`.
 * Ultimul rând primește „…” dacă textul nu încape în `maxLines`.
 */
export function wrapTextLines(text, maxWidth, measure, maxLines = 4) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  if (!words.length || maxLines < 1) return []
  const lines = []
  let current = ''
  let index = 0
  for (; index < words.length; index += 1) {
    const word = words[index]
    const candidate = current ? `${current} ${word}` : word
    if (!current || measure(candidate) <= maxWidth) {
      current = candidate
      continue
    }
    lines.push(current)
    current = word
    if (lines.length === maxLines) break
  }
  const overflow = lines.length === maxLines
  if (!overflow && current) lines.push(current)
  if (overflow || index < words.length) {
    let last = lines[lines.length - 1] || ''
    while (last && measure(`${last}…`) > maxWidth) {
      last = last.split(' ').slice(0, -1).join(' ')
    }
    lines[lines.length - 1] = `${last || lines[lines.length - 1]}…`
  }
  return lines
}

export function shareImageFileName({ galleryName = '', format = 'story' } = {}) {
  const slug = String(galleryName || 'galerie')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'galerie'
  return `${slug}-${getShareFormat(format).id}.jpg`
}

export function starsText(rating) {
  const value = Math.max(0, Math.min(5, Math.round(Number(rating) || 0)))
  return '★'.repeat(value) + '☆'.repeat(5 - value)
}
