'use strict'

// Nightly data retention (runs inside reconcileStorageUsage):
// - galleries purged from Trash lose everything linked to them: client selections
//   (names), reviews, password secrets, private data, folders/photos subcollections;
// - leftovers from galleries purged before this existed are swept in small batches;
// - contact form messages are kept for 24 months.

const { galleryPaths } = require('./account-deletion.service')

const CONTACT_MESSAGE_RETENTION_MONTHS = 24
const GALLERY_LINKED_COLLECTIONS = ['gallerySelections', 'galleryReviews', 'gallerySecrets', 'galleryPrivate']
// A deleted gallery document can leave its photos/folders subcollections behind
// (deletions before Dec 2026 removed only the document itself).
const SWEPT_COLLECTIONS = [...GALLERY_LINKED_COLLECTIONS, 'galerii']
const MAX_ORPHAN_DELETES_PER_RUN = 200
const MAX_CONTACT_DELETES_PER_RUN = 200

function contactMessageCutoff(nowMs, months = CONTACT_MESSAGE_RETENTION_MONTHS) {
  const cutoff = new Date(nowMs)
  cutoff.setUTCMonth(cutoff.getUTCMonth() - months)
  return cutoff
}

function orphanIds(candidateIds = [], liveIds = new Set()) {
  return [...new Set(candidateIds)].filter((id) => id && !liveIds.has(id))
}

/** Deletes a gallery's Firestore data (not B2), including subcollections and linked docs. */
async function deleteGalleryFirestoreData(db, gallery) {
  const paths = galleryPaths(gallery)
  for (const path of paths.recursive) await db.recursiveDelete(db.doc(path))
  for (const path of paths.plain) await db.doc(path).delete()
}

/**
 * Removes selections, reviews, secrets and private docs whose gallery no longer exists.
 * Each candidate is re-checked right before deletion, so a gallery created during the
 * run is never touched.
 */
async function sweepOrphanGalleryData({ db, liveGalleryIds, limit = MAX_ORPHAN_DELETES_PER_RUN }) {
  const deleted = []
  for (const collectionName of SWEPT_COLLECTIONS) {
    if (deleted.length >= limit) break
    const refs = await db.collection(collectionName).listDocuments()
    for (const id of orphanIds(refs.map((ref) => ref.id), liveGalleryIds)) {
      if (deleted.length >= limit) break
      const gallerySnap = await db.doc(`galerii/${id}`).get()
      if (gallerySnap.exists) continue
      // For `galerii`, the id only shows up here because subcollections remain.
      await db.recursiveDelete(db.doc(`${collectionName}/${id}`))
      deleted.push(`${collectionName}/${id}`)
    }
  }
  return deleted
}

async function purgeOldContactMessages({ db, nowMs, limit = MAX_CONTACT_DELETES_PER_RUN }) {
  const snap = await db.collection('contactMessages')
    .where('createdAt', '<', contactMessageCutoff(nowMs))
    .limit(limit)
    .get()
  for (const docSnap of snap.docs) await docSnap.ref.delete()
  return snap.size
}

module.exports = {
  CONTACT_MESSAGE_RETENTION_MONTHS,
  GALLERY_LINKED_COLLECTIONS,
  contactMessageCutoff,
  deleteGalleryFirestoreData,
  orphanIds,
  purgeOldContactMessages,
  sweepOrphanGalleryData,
}
