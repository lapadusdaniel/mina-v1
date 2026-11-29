// Generează imagini pentru social media (story / postare / pătrat) dintr-o poză din galerie.
// Rulează doar în browser (canvas). Calculele pure sunt în ./socialShare.js.

import { computeCoverCrop, getShareFormat, starsText, wrapTextLines } from './socialShare.js'

const SERIF = "'Cormorant Garamond', 'DM Serif Display', Georgia, serif"
const SANS = "'Jost', 'DM Sans', -apple-system, sans-serif"

async function ensureFontsLoaded() {
  if (typeof document === 'undefined' || !document.fonts?.load) return
  try {
    await Promise.all([
      document.fonts.load(`400 64px ${SERIF}`),
      document.fonts.load(`italic 400 48px ${SERIF}`),
      document.fonts.load(`400 28px ${SANS}`),
    ])
  } catch {
    // Fonturile de rezervă sunt suficiente.
  }
}

export async function loadImageFromBlob(blob) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob)
    } catch {
      // fallback la <img>
    }
  }
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
}

function hexToRgba(hex, alpha) {
  const clean = String(hex || '').replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const value = Number.parseInt(full, 16)
  if (!Number.isFinite(value) || full.length !== 6) return `rgba(168,137,90,${alpha})`
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},${alpha})`
}

function drawVerticalShade(ctx, y, height, width, from, to) {
  const gradient = ctx.createLinearGradient(0, y, 0, y + height)
  gradient.addColorStop(0, from)
  gradient.addColorStop(1, to)
  ctx.fillStyle = gradient
  ctx.fillRect(0, y, width, height)
}

/**
 * @param {object} options
 * @param {ImageBitmap|HTMLImageElement} options.image
 * @param {'story'|'post'|'square'} options.format
 * @param {string} [options.brandName]
 * @param {string} [options.galleryName]
 * @param {{ message: string, rating?: number, name?: string } | null} [options.review]
 * @param {string} [options.accentColor]
 * @param {string} [options.watermark] text de watermark (dacă galeria are watermark activ)
 * @returns {Promise<Blob>}
 */
export async function renderShareImage({
  image,
  format = 'story',
  brandName = '',
  galleryName = '',
  review = null,
  accentColor = '#a8895a',
  watermark = '',
} = {}) {
  const spec = getShareFormat(format)
  const { width: W, height: H } = spec
  await ensureFontsLoaded()

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fcfbf9'
  ctx.fillRect(0, 0, W, H)

  const hasReview = Boolean(review?.message)
  const isStory = spec.id === 'story'
  const srcW = image.naturalWidth || image.width
  const srcH = image.naturalHeight || image.height

  // Story cu recenzie: poza sus într-un cadru cu margine, recenzia jos pe fundal cald.
  // Altfel: poza pe tot cadrul, cu text discret pe un gradient.
  const framed = isStory && hasReview
  const pad = framed ? 64 : 0
  const photoBox = framed
    ? { x: pad, y: pad + 40, w: W - pad * 2, h: Math.round(H * 0.58) }
    : { x: 0, y: 0, w: W, h: H }

  const crop = computeCoverCrop(srcW, srcH, photoBox.w, photoBox.h, 0.5, 0.42)
  ctx.save()
  if (framed && typeof ctx.roundRect === 'function') {
    ctx.beginPath()
    ctx.roundRect(photoBox.x, photoBox.y, photoBox.w, photoBox.h, 18)
    ctx.clip()
  }
  ctx.drawImage(image, crop.sx, crop.sy, crop.sWidth, crop.sHeight, photoBox.x, photoBox.y, photoBox.w, photoBox.h)
  ctx.restore()

  if (watermark) {
    ctx.save()
    ctx.globalAlpha = 0.22
    ctx.fillStyle = '#ffffff'
    ctx.font = `500 ${Math.round(W * 0.05)}px ${SANS}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.translate(photoBox.x + photoBox.w / 2, photoBox.y + photoBox.h / 2)
    ctx.rotate(-Math.PI / 9)
    ctx.fillText(String(watermark).toUpperCase(), 0, 0)
    ctx.restore()
  }

  const brand = String(brandName || '').trim()
  const gallery = String(galleryName || '').trim()
  const textMaxWidth = W - 140

  if (framed) {
    let y = photoBox.y + photoBox.h + 96
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    if (Number(review.rating) > 0) {
      ctx.fillStyle = accentColor
      ctx.font = `400 46px ${SANS}`
      ctx.fillText(starsText(review.rating).replace(/☆/g, ''), W / 2, y)
      y += 78
    }
    ctx.fillStyle = '#2b2a28'
    ctx.font = `italic 400 54px ${SERIF}`
    const lines = wrapTextLines(`„${review.message}”`, textMaxWidth, (s) => ctx.measureText(s).width, 5)
    for (const line of lines) {
      ctx.fillText(line, W / 2, y)
      y += 66
    }
    if (review.name) {
      y += 14
      ctx.fillStyle = '#7a756d'
      ctx.font = `400 28px ${SANS}`
      ctx.fillText(`— ${review.name}`, W / 2, y)
    }
    ctx.fillStyle = hexToRgba(accentColor, 0.9)
    ctx.fillRect(W / 2 - 40, H - 150, 80, 2)
    ctx.fillStyle = '#2b2a28'
    ctx.font = `400 34px ${SERIF}`
    ctx.fillText(brand ? `Fotografii de ${brand}` : gallery, W / 2, H - 92)
  } else {
    const shadeHeight = Math.round(H * (hasReview ? 0.55 : 0.32))
    drawVerticalShade(ctx, H - shadeHeight, shadeHeight, W, 'rgba(20,18,15,0)', 'rgba(20,18,15,0.72)')
    if (isStory) {
      drawVerticalShade(ctx, 0, 260, W, 'rgba(20,18,15,0.35)', 'rgba(20,18,15,0)')
    }

    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    const left = 70
    let y = H - (isStory ? 210 : 90)

    ctx.fillStyle = 'rgba(255,255,255,0.86)'
    ctx.font = `400 ${isStory ? 32 : 28}px ${SANS}`
    const credit = brand ? `Fotografii de ${brand}` : ''
    if (credit) {
      ctx.fillText(credit.toUpperCase(), left, y)
      y -= isStory ? 70 : 58
    }

    if (gallery) {
      ctx.fillStyle = '#ffffff'
      ctx.font = `400 ${isStory ? 84 : 68}px ${SERIF}`
      const titleLines = wrapTextLines(gallery, textMaxWidth, (s) => ctx.measureText(s).width, 2)
      for (let i = titleLines.length - 1; i >= 0; i -= 1) {
        ctx.fillText(titleLines[i], left, y)
        y -= isStory ? 92 : 76
      }
    }

    if (hasReview) {
      y -= 20
      ctx.fillStyle = '#ffffff'
      ctx.font = `italic 400 ${isStory ? 50 : 42}px ${SERIF}`
      const lines = wrapTextLines(`„${review.message}”`, textMaxWidth, (s) => ctx.measureText(s).width, isStory ? 4 : 3)
      const lineHeight = isStory ? 62 : 52
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        ctx.fillText(lines[i], left, y)
        y -= lineHeight
      }
      if (Number(review.rating) > 0) {
        ctx.fillStyle = accentColor
        ctx.font = `400 ${isStory ? 40 : 34}px ${SANS}`
        ctx.fillText(starsText(review.rating).replace(/☆/g, ''), left, y - 6)
      }
    }
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Nu am putut genera imaginea.'))), 'image/jpeg', 0.9)
  })
}
