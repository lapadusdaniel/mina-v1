// Opening galleries quickly one after another: only the last one opened may
// show its photos. A slower answer for an earlier gallery is ignored.
export function createOpenGuard() {
  let current = 0
  return {
    start() {
      current += 1
      const id = current
      return () => id === current
    },
    cancel() {
      current += 1
    },
  }
}

/** Only the photos stored under this gallery; anything else must never be deleted from here. */
export function photoKeysOfGallery(galleryId, keys = []) {
  if (!galleryId) return []
  return keys.filter((key) => String(key || '').startsWith(`galerii/${galleryId}/`))
}
