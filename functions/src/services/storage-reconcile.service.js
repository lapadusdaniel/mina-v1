'use strict'

// Pure helpers for reconciling B2 bucket contents with Firestore storage counters.
// Kept free of Firebase/B2 clients so they can be unit-tested.

const GALLERY_KEY_PATTERN = /^galerii\/([^/]+)\//

function galleryIdFromKey(fileName) {
  const match = String(fileName || '').match(GALLERY_KEY_PATTERN)
  return match ? match[1] : ''
}

function emptyGalleryStats() {
  return { liveBytes: 0, liveObjects: 0, livePhotos: 0, staleBytes: 0, staleVersions: 0 }
}

/**
 * Creates an accumulator for b2_list_file_versions pages.
 * B2 returns versions sorted by fileName, newest first. The newest entry of a
 * name is the live object when its action is "upload"; every other version
 * (older uploads, hide markers) is billed but invisible, i.e. stale.
 */
function createVersionAccumulator() {
  const galleries = new Map()
  const staleVersions = []
  let lastFileName = null

  function statsFor(galleryId) {
    if (!galleries.has(galleryId)) galleries.set(galleryId, emptyGalleryStats())
    return galleries.get(galleryId)
  }

  function add(version) {
    const fileName = String(version?.fileName || '')
    const galleryId = galleryIdFromKey(fileName)
    if (!galleryId) return
    const action = String(version?.action || 'upload')
    if (action === 'folder' || action === 'start') return
    const bytes = Math.max(0, Number(version?.contentLength || 0))
    const stats = statsFor(galleryId)
    const isNewestOfName = fileName !== lastFileName
    lastFileName = fileName

    if (isNewestOfName && action === 'upload') {
      stats.liveBytes += bytes
      stats.liveObjects += 1
      // Each photo has one original plus medium/thumbnail copies; count originals.
      if (fileName.includes('/originals/')) stats.livePhotos += 1
      return
    }

    stats.staleVersions += 1
    if (action === 'upload') stats.staleBytes += bytes
    if (version?.fileId) {
      staleVersions.push({ fileId: String(version.fileId), fileName })
    }
  }

  return {
    add,
    galleries,
    staleVersions,
  }
}

/**
 * @param {Map<string, {liveBytes:number}>} galleryStats bucket totals per gallery
 * @param {Array<{id:string,userId:string}>} galleries Firestore gallery docs
 * @param {Map<string, number>} countedBytesByUser current users/{uid}.storageUsedBytes
 */
function computeReconciliation({ galleryStats, galleries, countedBytesByUser }) {
  const ownerByGallery = new Map()
  for (const gallery of galleries || []) {
    if (gallery?.id && gallery?.userId) ownerByGallery.set(gallery.id, gallery.userId)
  }

  const actualBytesByUser = new Map()
  for (const gallery of galleries || []) {
    if (gallery?.userId && !actualBytesByUser.has(gallery.userId)) {
      actualBytesByUser.set(gallery.userId, 0)
    }
  }
  for (const uid of countedBytesByUser?.keys?.() || []) {
    if (!actualBytesByUser.has(uid)) actualBytesByUser.set(uid, 0)
  }

  const orphans = []
  let liveBytes = 0
  let staleBytes = 0
  let orphanBytes = 0

  for (const [galleryId, stats] of galleryStats || []) {
    liveBytes += stats.liveBytes
    staleBytes += stats.staleBytes || 0
    const ownerUid = ownerByGallery.get(galleryId)
    if (!ownerUid) {
      orphanBytes += stats.liveBytes
      if (stats.liveBytes > 0) orphans.push({ galleryId, bytes: stats.liveBytes, objects: stats.liveObjects })
      continue
    }
    actualBytesByUser.set(ownerUid, (actualBytesByUser.get(ownerUid) || 0) + stats.liveBytes)
  }

  const userUpdates = []
  for (const [uid, actualBytes] of actualBytesByUser) {
    const countedBytes = Math.max(0, Number(countedBytesByUser?.get?.(uid) || 0))
    if (countedBytes !== actualBytes) {
      userUpdates.push({ uid, countedBytes, actualBytes, driftBytes: actualBytes - countedBytes })
    }
  }
  userUpdates.sort((a, b) => Math.abs(b.driftBytes) - Math.abs(a.driftBytes))
  orphans.sort((a, b) => b.bytes - a.bytes)

  return {
    totals: { liveBytes, staleBytes, orphanBytes },
    actualBytesByUser,
    userUpdates,
    orphans,
  }
}

function isTrashExpired(gallery, nowMs, retentionDays) {
  if (String(gallery?.status || '') !== 'trash') return false
  const deletedAt = gallery?.deletedAt
  const deletedMs = typeof deletedAt?.toMillis === 'function'
    ? deletedAt.toMillis()
    : Date.parse(String(deletedAt || ''))
  if (!Number.isFinite(deletedMs)) return false
  return nowMs - deletedMs > retentionDays * 24 * 60 * 60 * 1000
}

module.exports = {
  galleryIdFromKey,
  createVersionAccumulator,
  computeReconciliation,
  isTrashExpired,
}
