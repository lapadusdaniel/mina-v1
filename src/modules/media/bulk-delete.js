import { runPool } from './upload-pool.js'

// The Worker deletes a whole group in one request (worker/bulk-delete.js).
export const DELETE_PHOTOS_PER_REQUEST = 100
const SINGLE_DELETES_AT_ONCE = 6

function workerUrl() {
  const base = String(import.meta.env?.VITE_R2_WORKER_URL || '')
  return base.endsWith('/') ? base : `${base}/`
}

/** Resolves to { deleted: [keys], bytes }; throws when the request fails. */
export async function requestBulkDelete({ galleryId, keys, idToken }) {
  const response = await fetch(`${workerUrl()}delete-photos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
    body: JSON.stringify({ galleryId, keys }),
  })
  if (!response.ok) throw new Error(`Bulk delete failed: ${response.status}`)
  const result = await response.json()
  return { deleted: Array.isArray(result?.deleted) ? result.deleted : [] }
}

/**
 * Deletes photos group by group. If the server cannot take a group, its photos
 * are deleted separately, a few at a time. `onDeleted(keys)` runs after each
 * group. Never rejects; returns { deleted, failed }.
 */
export async function deletePhotosInGroups(keys, { getIdToken, deleteGroup, deleteOne, onDeleted = async () => {} }) {
  const deleted = []
  for (let i = 0; i < keys.length; i += DELETE_PHOTOS_PER_REQUEST) {
    const group = keys.slice(i, i + DELETE_PHOTOS_PER_REQUEST)
    const done = new Set()
    try {
      const result = await deleteGroup(group, await getIdToken())
      result.deleted.forEach((key) => { if (group.includes(key)) done.add(key) })
    } catch (error) {
      console.warn('Bulk delete unavailable, deleting separately:', error?.message)
      await runPool(group, SINGLE_DELETES_AT_ONCE, async (key) => {
        try {
          await deleteOne(key, await getIdToken())
          done.add(key)
        } catch (deleteError) {
          console.error('Error deleting photo:', key, deleteError)
        }
      })
    }
    if (done.size === 0) continue
    deleted.push(...done)
    await onDeleted([...done])
  }
  const gone = new Set(deleted)
  return { deleted, failed: keys.filter((key) => !gone.has(key)) }
}
