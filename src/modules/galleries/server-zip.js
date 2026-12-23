import { auth } from '../../firebase'
import { MAX_ZIP_SELECTION, photoKeyCode } from './zip-selection'

// The Worker builds the ZIP and the browser downloads it like any other file.
// The page holds no photos in memory and there is always a single archive, which
// phones need: Chrome on iPhone, for example, handles one download at a time.

function workerUrl() {
  const base = String(import.meta.env.VITE_R2_WORKER_URL || '')
  return base.endsWith('/') ? base : `${base}/`
}

function unlockToken(galleryId) {
  try {
    return String(window.sessionStorage.getItem(`mina_gallery_unlock_${galleryId}`) || '').trim()
  } catch {
    return ''
  }
}

/**
 * Asks for a download link. Returns { url, count, bytes }, or null when the
 * server cannot make this ZIP and the page has to build it instead.
 */
export async function requestServerZip({ galleryId, name, photoKeys = null }) {
  if (!galleryId || (photoKeys && photoKeys.length > MAX_ZIP_SELECTION)) return null
  try {
    const shareToken = new URLSearchParams(window.location.search).get('st') || ''
    const idToken = await auth?.currentUser?.getIdToken().catch(() => '')
    const unlock = unlockToken(galleryId)
    const response = await fetch(`${workerUrl()}zip-link${shareToken ? `?st=${encodeURIComponent(shareToken)}` : ''}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        ...(unlock ? { 'X-Gallery-Unlock': unlock } : {}),
      },
      body: JSON.stringify({ galleryId, name, photos: photoKeys ? photoKeys.map(photoKeyCode) : null }),
    })
    if (!response.ok) return null
    const link = await response.json()
    // Every photo asked for must be there; otherwise let the page handle it.
    if (!link?.path || (photoKeys && link.count !== photoKeys.length)) return null
    return { url: `${workerUrl()}${link.path}`, count: link.count, bytes: link.bytes }
  } catch {
    return null
  }
}

/** Starts the download; the page stays open because the answer is an attachment. */
export function startServerZip(url) {
  window.location.assign(url)
}
