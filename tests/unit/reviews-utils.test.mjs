import assert from 'node:assert/strict'
import test from 'node:test'
import {
  filterReviews,
  formatReviewForCopy,
  reviewDateMs,
  sortReviewsNewestFirst,
  summarizeReviews,
} from '../../src/modules/galleries/reviews.utils.js'

const reviews = [
  { id: 'a', galleryId: 'g1', rating: 5, published: true, createdAt: { seconds: 100 } },
  { id: 'b', galleryId: 'g1', rating: 4, published: false, createdAt: { toMillis: () => 300000 } },
  { id: 'c', galleryId: 'g2', rating: null, published: false, createdAt: '2026-01-01T00:00:00Z' },
]

test('summary computes average, distribution and published count', () => {
  const s = summarizeReviews(reviews)
  assert.equal(s.total, 3)
  assert.equal(s.published, 1)
  assert.equal(s.average, 4.5)
  assert.equal(s.ratedCount, 2)
  assert.deepEqual(s.distribution, [0, 0, 0, 1, 1])
  assert.equal(summarizeReviews([]).average, null)
})

test('dates from Firestore timestamps, plain objects and strings', () => {
  assert.equal(reviewDateMs({ seconds: 2 }), 2000)
  assert.equal(reviewDateMs({ toMillis: () => 5 }), 5)
  assert.equal(reviewDateMs(null), 0)
  assert.equal(reviewDateMs('nope'), 0)
  assert.deepEqual(sortReviewsNewestFirst(reviews).map((r) => r.id), ['c', 'b', 'a'])
})

test('filters by gallery and publication status', () => {
  assert.deepEqual(filterReviews(reviews, { galleryId: 'g1' }).map((r) => r.id), ['a', 'b'])
  assert.deepEqual(filterReviews(reviews, { status: 'published' }).map((r) => r.id), ['a'])
  assert.deepEqual(filterReviews(reviews, { galleryId: 'g1', status: 'unpublished' }).map((r) => r.id), ['b'])
  assert.equal(filterReviews(reviews).length, 3)
})

test('copy text includes stars, quote and signature', () => {
  assert.equal(
    formatReviewForCopy({ rating: 5, message: ' Superb! ', name: 'Ana', galleryName: 'Nunta' }),
    '★★★★★\n„Superb!”\n— Ana · Nunta'
  )
  assert.equal(formatReviewForCopy({ message: 'Ok' }), '„Ok”')
})
