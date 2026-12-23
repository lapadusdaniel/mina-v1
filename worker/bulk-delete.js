// Deletes many photos in one request. Each photo is three files (original,
// medium, thumbnail); the storage server accepts up to 1000 files per call.

export const MAX_DELETE_PHOTOS = 200
const FILES_PER_CALL = 1000
const SINGLE_DELETES_AT_ONCE = 6

/** The files of one photo, same names as resolvePath() in src/r2.js. */
export function photoFileKeys(originalKey) {
  const match = String(originalKey || '').match(/^galerii\/([^/]+)\/originals\/(.+)$/)
  if (!match) return []
  const base = match[2].replace(/\.[^.]+$/, '')
  return [
    originalKey,
    `galerii/${match[1]}/medium/${base}.webp`,
    `galerii/${match[1]}/thumbnails/${base}.webp`,
  ]
}

const XML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }
export const encodeXml = (value) => String(value).replace(/[&<>"']/g, (char) => XML_ENTITIES[char])
export const decodeXml = (value) => String(value)
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&(?:apos|#39|#x27);/g, "'").replace(/&amp;/g, '&')

export function deleteRequestXml(keys) {
  return `<?xml version="1.0" encoding="UTF-8"?><Delete><Quiet>true</Quiet>${keys
    .map((key) => `<Object><Key>${encodeXml(key)}</Key></Object>`).join('')}</Delete>`
}

/** Keys the storage server reports as not deleted. */
export function failedKeysFromXml(xml) {
  return [...String(xml || '').matchAll(/<Error>([\s\S]*?)<\/Error>/g)]
    .map((match) => decodeXml(match[1].match(/<Key>([\s\S]*?)<\/Key>/)?.[1] || ''))
}

/**
 * Deletes all keys. `deleteMany(keys)` resolves to the failed keys; whatever it
 * could not delete is retried one by one with `deleteOne(key)`.
 * Returns the set of keys still not deleted.
 */
export async function deleteFiles(keys, { deleteMany, deleteOne }) {
  const retry = []
  for (let i = 0; i < keys.length; i += FILES_PER_CALL) {
    const part = keys.slice(i, i + FILES_PER_CALL)
    try {
      const failed = await deleteMany(part)
      // An error without a file name could be about any of them.
      retry.push(...(failed.some((key) => !part.includes(key)) ? part : failed))
    } catch (error) {
      console.warn('Bulk delete refused, deleting one by one:', error?.message)
      retry.push(...part)
    }
  }
  const notDeleted = new Set()
  let next = 0
  const lane = async () => {
    while (next < retry.length) {
      const key = retry[next]
      next += 1
      await deleteOne(key).catch(() => notDeleted.add(key))
    }
  }
  await Promise.all(Array.from({ length: Math.min(SINGLE_DELETES_AT_ONCE, retry.length) }, lane))
  return notDeleted
}
