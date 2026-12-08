// Saving and sharing single photos from the client gallery.
// - On iPhone/iPad a downloaded file lands in the Files app, so photos go
//   through the share sheet instead, where "Save Image" puts them in Photos.
// - "For phone" uses the 2048 px medium derivative, converted to JPEG so it
//   opens everywhere (WhatsApp, Instagram, Photos).
// - A single photo can be shared as the gallery link with ?foto=<file name>.

export const PHOTO_LINK_PARAM = 'foto'

export const PHOTO_VARIANTS = {
  original: 'original',
  phone: 'phone',
}

export function photoFileName(photoKey = '') {
  return String(photoKey || '').split('/').pop() || ''
}

// The name the client gets on a download: the photographer's own file name,
// without Mina's upload prefix ({timestamp}-{index}-).
export function clientFileName(photoKey = '') {
  const name = photoFileName(photoKey)
  return name.replace(/^\d{10,}-\d+-/, '') || name
}

function baseName(fileName = '') {
  const dot = fileName.lastIndexOf('.')
  return dot > 0 ? fileName.slice(0, dot) : fileName
}

// Name of the saved file: the original keeps its name (with an extension);
// the phone copy gets a "-web" suffix so both can sit side by side.
export function photoDownloadName(photoKey, variant = PHOTO_VARIANTS.original, extension = 'jpg') {
  const fileName = clientFileName(photoKey) || 'fotografie'
  if (variant === PHOTO_VARIANTS.phone) return `${baseName(fileName)}-web.${extension}`
  return fileName.includes('.') ? fileName : `${fileName}.jpg`
}

export function isAppleMobileDevice(nav = typeof navigator !== 'undefined' ? navigator : null) {
  if (!nav) return false
  const ua = String(nav.userAgent || '')
  if (/iPad|iPhone|iPod/.test(ua)) return true
  // iPadOS reports itself as a Mac, but has touch.
  return /Macintosh/.test(ua) && Number(nav.maxTouchPoints || 0) > 1
}

// Gallery link that opens straight on one photo. Other query parameters
// (for example a share token) are kept.
export function buildPhotoLink(currentHref, photoKey) {
  const url = new URL(currentHref)
  url.hash = ''
  const fileName = photoFileName(photoKey)
  if (fileName) url.searchParams.set(PHOTO_LINK_PARAM, fileName)
  else url.searchParams.delete(PHOTO_LINK_PARAM)
  return url.toString()
}

export function readPhotoLinkParam(search = '') {
  try {
    return new URLSearchParams(search).get(PHOTO_LINK_PARAM) || ''
  } catch (_) {
    return ''
  }
}

export function removePhotoLinkParam(currentHref) {
  const url = new URL(currentHref)
  url.searchParams.delete(PHOTO_LINK_PARAM)
  return url.toString()
}

export function findPhotoIndexByFileName(photos = [], fileName = '') {
  if (!fileName) return -1
  return photos.findIndex((photo) => photoFileName(photo?.key) === fileName)
}

async function convertToJpeg(blob, quality = 0.92) {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null
  const bitmap = await createImageBitmap(blob)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext('2d')
    if (!context) return null
    context.drawImage(bitmap, 0, 0)
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  } finally {
    bitmap.close?.()
  }
}

// Fetches the photo and returns a File ready to save or share.
// getPhotoBlob(key, type, options) is mediaService.getPhotoBlob.
export async function preparePhotoFile(getPhotoBlob, photoKey, variant, options = {}) {
  if (variant === PHOTO_VARIANTS.phone) {
    let medium = null
    try {
      medium = await getPhotoBlob(photoKey, 'medium', options)
    } catch (error) {
      if (error?.name === 'AbortError') throw error
      medium = null
    }
    if (medium) {
      let jpeg = null
      try {
        jpeg = await convertToJpeg(medium)
      } catch (_) {
        jpeg = null
      }
      if (jpeg) {
        return new File([jpeg], photoDownloadName(photoKey, variant, 'jpg'), { type: 'image/jpeg' })
      }
      const type = medium.type || 'image/webp'
      const extension = type.includes('jpeg') ? 'jpg' : 'webp'
      return new File([medium], photoDownloadName(photoKey, variant, extension), { type })
    }
    // Older galleries may have no phone-size copy: fall back to the original.
  }
  const original = await getPhotoBlob(photoKey, 'original', options)
  return new File([original], photoDownloadName(photoKey, PHOTO_VARIANTS.original), {
    type: original.type || 'image/jpeg',
  })
}

export function saveFileWithLink(file) {
  const blobUrl = URL.createObjectURL(file)
  try {
    const link = document.createElement('a')
    link.href = blobUrl
    link.download = file.name
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  } finally {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
  }
}

// Delivers a prepared file. Returns:
// 'saved'      - downloaded, or handed to the share sheet and confirmed
// 'cancelled'  - the client closed the share sheet
// 'needs-tap'  - iOS refused the share sheet outside a fresh tap; show a button
export async function deliverPhotoFile(file, nav = typeof navigator !== 'undefined' ? navigator : null) {
  const canShareFile = isAppleMobileDevice(nav)
    && typeof nav?.share === 'function'
    && typeof nav?.canShare === 'function'
    && nav.canShare({ files: [file] })
  if (!canShareFile) {
    saveFileWithLink(file)
    return 'saved'
  }
  try {
    await nav.share({ files: [file] })
    return 'saved'
  } catch (error) {
    if (error?.name === 'AbortError') return 'cancelled'
    if (error?.name === 'NotAllowedError') return 'needs-tap'
    saveFileWithLink(file)
    return 'saved'
  }
}
