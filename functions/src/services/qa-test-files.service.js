'use strict'

// Galleries made by the automated Worker test (scripts/qa-worker-e2e.mjs) are
// named qa-worker-{time}. When a run stops early, its test file stays in
// storage with no gallery. Only these are removed automatically: a real
// gallery's files are never touched by this rule.
function isQaWorkerGalleryId(galleryId = '') {
  return /^qa-worker-\d+$/.test(String(galleryId || ''))
}

module.exports = { isQaWorkerGalleryId }
