import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { formatReviewDate, reviewStars } from '../../src/modules/galleries/reviews.utils.js'
import ro from '../../src/i18n/dictionaries/ro.js'
import en from '../../src/i18n/dictionaries/en.js'

const require = createRequire(import.meta.url)
const { buildReviewNotificationEmailHtml } = require('../../functions/src/services/email.service.js')
const EN = require('../../functions/src/services/email-templates-en.js')

test('review date follows the dashboard language and tolerates missing dates', () => {
  const stamp = { toMillis: () => Date.parse('2026-12-28T12:00:00Z') }
  assert.equal(formatReviewDate(stamp, 'ro'), '28 decembrie 2026')
  assert.equal(formatReviewDate(stamp, 'en'), '28 December 2026')
  assert.equal(formatReviewDate(null), '')
  assert.equal(formatReviewDate('nope'), '')
})

test('stars show only for reviews that carry a rating', () => {
  assert.equal(reviewStars(4), '★★★★☆')
  assert.equal(reviewStars(9), '★★★★★')
  assert.equal(reviewStars(null), '')
  assert.equal(reviewStars(0), '')
})

test('review emails escape what the client wrote, in both languages', () => {
  const input = { galleryName: 'A & B', clientName: '<b>Ana</b>', message: 'Superb <script>x</script>\nMulțumim', dashboardUrl: 'https://cloudbymina.com/dashboard' }
  for (const html of [buildReviewNotificationEmailHtml(input), EN.buildReviewNotificationEmailHtmlEn(input)]) {
    assert.doesNotMatch(html, /<script>|<b>Ana/)
    assert.match(html, /A &amp; B/)
    assert.match(html, /Superb &lt;script&gt;/)
    assert.doesNotMatch(html, /din 5|out of 5/)
  }
  assert.match(buildReviewNotificationEmailHtml({ ...input, rating: 5 }), /5 din 5/)
})

test('review texts exist in both dictionaries', () => {
  for (const key of ['title', 'view', 'close', 'count', 'count_one']) {
    assert.ok(ro[`reviews.${key}`] && en[`reviews.${key}`], key)
  }
})
