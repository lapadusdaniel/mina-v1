// Shared by the gallery page and the Worker, so both name and pick photos alike.

/** Six characters that stand for one photo, so a selection fits in a link. */
export function photoKeyCode(key) {
  const text = String(key || '')
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0
  }
  return hash.toString(36).padStart(7, '0').slice(-6)
}

// Links are limited to 16 KB; larger selections use the in-browser ZIP.
export const MAX_ZIP_SELECTION = 2000
