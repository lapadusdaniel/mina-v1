'use strict'

// Counts shown next to a gallery in the photographer's list: how many clients
// chose photos, how many photos in all, and how many of those clients have not
// sent their selection yet (still "in progress").
function summarizeSelections(selections = []) {
  let clients = 0
  let photos = 0
  let drafts = 0
  for (const data of selections) {
    const keys = Array.isArray(data?.keys)
      ? data.keys.map((key) => String(key || '').trim()).filter(Boolean)
      : []
    if (keys.length === 0) continue
    clients += 1
    photos += new Set(keys).size
    if (String(data?.status || 'draft') !== 'finalized') drafts += 1
  }
  return {
    selectionClientsCount: clients,
    selectionTotalCount: photos,
    selectionDraftCount: drafts,
  }
}

// Reads every client selection of the gallery and writes the counts on it.
async function refreshGallerySelectionSummary(db, galleryId) {
  const snap = await db.collection('gallerySelections').doc(galleryId).collection('clients').get()
  const summary = summarizeSelections(snap.docs.map((doc) => doc.data() || {}))
  const galleryRef = db.collection('galerii').doc(galleryId)
  const gallerySnap = await galleryRef.get()
  if (!gallerySnap.exists) return null
  await galleryRef.update({ ...summary, selectionSummaryUpdatedAt: new Date() })
  return summary
}

module.exports = { summarizeSelections, refreshGallerySelectionSummary }
