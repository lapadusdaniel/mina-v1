import assert from 'node:assert/strict'
import test from 'node:test'
import { galleryExpiryInfo } from '../../src/modules/galleries/gallery-expiry.js'

const now = new Date(2026, 11, 8, 10, 0)

test('a gallery far from expiry shows only its date', () => {
  const info = galleryExpiryInfo(new Date(2027, 11, 7, 12, 0), now)
  assert.equal(info.soon, false)
  assert.equal(info.date.getFullYear(), 2027)
})

test('the last 14 days count down in calendar days', () => {
  assert.deepEqual(
    [galleryExpiryInfo(new Date(2026, 11, 22, 9, 0), now), galleryExpiryInfo(new Date(2026, 11, 9, 1, 0), now), galleryExpiryInfo(new Date(2026, 11, 8, 23, 0), now)]
      .map((i) => [i.daysLeft, i.soon]),
    [[14, true], [1, true], [0, true]],
  )
  assert.equal(galleryExpiryInfo(new Date(2026, 11, 23, 9, 0), now).soon, false)
})

test('no date or a past date shows nothing (the expired screen takes over)', () => {
  assert.equal(galleryExpiryInfo(null, now), null)
  assert.equal(galleryExpiryInfo(new Date(2026, 11, 1), now), null)
  assert.equal(galleryExpiryInfo({ toDate: () => new Date(2027, 0, 1) }, now).soon, false)
})
