// Short text the photographer can show under the gallery title
// (cover and the title at the top of the photos).
export const GALLERY_SUBTITLE_MAX = 160

export function gallerySubtitle(gallery) {
  const raw = gallery?.settings?.main?.subtitle
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, GALLERY_SUBTITLE_MAX)
}
