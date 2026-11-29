// Agregare și formatare pentru recenziile din dashboard — logică pură.

export function reviewDateMs(value) {
  if (!value) return 0
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (typeof value.toDate === 'function') return value.toDate().getTime()
  if (typeof value.seconds === 'number') return value.seconds * 1000
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? ms : 0
}

export function summarizeReviews(reviews = []) {
  const rated = reviews.filter((r) => Number.isFinite(Number(r?.rating)) && Number(r.rating) >= 1)
  const distribution = [0, 0, 0, 0, 0]
  for (const r of rated) distribution[Math.min(5, Math.max(1, Math.round(r.rating))) - 1] += 1
  const average = rated.length
    ? Math.round((rated.reduce((sum, r) => sum + Number(r.rating), 0) / rated.length) * 10) / 10
    : null
  return {
    total: reviews.length,
    published: reviews.filter((r) => r?.published === true).length,
    average,
    ratedCount: rated.length,
    distribution,
  }
}

export function sortReviewsNewestFirst(reviews = []) {
  return [...reviews].sort((a, b) => reviewDateMs(b?.createdAt) - reviewDateMs(a?.createdAt))
}

export function filterReviews(reviews = [], { galleryId = 'all', status = 'all' } = {}) {
  return reviews.filter((r) => {
    if (galleryId !== 'all' && r.galleryId !== galleryId) return false
    if (status === 'published' && r.published !== true) return false
    if (status === 'unpublished' && r.published === true) return false
    return true
  })
}

/** Text gata de copiat pentru Instagram / Google / site. */
export function formatReviewForCopy(review = {}) {
  const stars = Number(review.rating) >= 1 ? `${'★'.repeat(Math.round(review.rating))}\n` : ''
  const author = String(review.name || '').trim()
  const gallery = String(review.galleryName || '').trim()
  const signature = [author, gallery].filter(Boolean).join(' · ')
  return `${stars}„${String(review.message || '').trim()}”${signature ? `\n— ${signature}` : ''}`
}

export function formatReviewDate(value) {
  const ms = reviewDateMs(value)
  if (!ms) return ''
  return new Date(ms).toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' })
}
