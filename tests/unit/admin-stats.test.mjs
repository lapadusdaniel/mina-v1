import assert from 'node:assert/strict'
import test from 'node:test'
import { countManualPlans, countPlans, monthlyCosts, monthlyIncome, photosByOwner } from '../../src/modules/admin/admin-stats.js'
import { platformNoticeText } from '../../src/modules/admin/platform-notice.js'

const rates = { usd: 5, eur: 5.4 }

test('plans are counted from the plan each account really has', () => {
  const users = [{ uid: 'a', plan: 'Esențial' }, { uid: 'b', plan: 'Esențial' }, { uid: 'c', plan: 'Free' }, { uid: 'd', plan: 'Studio' }]
  assert.deepEqual(countPlans(users), { free: 1, start: 2, plus: 0, pro: 0, nelimitat: 1 })
  const subs = [{ uid: 'd', plan: 'Studio', status: 'active' }, { uid: 'a', plan: 'Esențial', status: 'canceled' }]
  assert.equal(countManualPlans(users, subs), 2)
})

test('income converts EUR and yearly payments and ignores ended subscriptions', () => {
  const income = monthlyIncome([
    { plan: 'Esențial', status: 'active', unitAmount: 1900, interval: 'month', currency: 'ron' },
    { plan: 'Esențial', status: 'active', unitAmount: 500, interval: 'month', currency: 'eur' },
    { plan: 'Studio', status: 'trialing', unitAmount: 44000, interval: 'year', currency: 'ron' },
    { plan: 'Studio', status: 'canceled', unitAmount: 4500, interval: 'month', currency: 'ron' },
    { plan: 'Studio', status: 'active', unitAmount: NaN },
  ], rates)
  assert.equal(income.start, 46)
  assert.equal(Math.round(income.nelimitat * 100), 13567)
  assert.equal(Math.round(income.total * 100), 18167)
})

test('costs include Cloudflare even when the storage is free', () => {
  assert.deepEqual(monthlyCosts(5 * 1024 ** 3, rates), { storageGb: 5, billableGb: 0, storageUsd: 0, totalUsd: 5, totalLei: 25 })
  assert.equal(monthlyCosts(1010 * 1024 ** 3, rates).storageUsd.toFixed(2), '6.95')
})

test('photos per photographer use the nightly storage check when there is one', () => {
  const galleries = [{ id: 'g1', userId: 'a', poze: 4 }, { id: 'g2', userId: 'a', poze: 10 }, { id: 'g3', userId: 'a', poze: 99, status: 'trash' }]
  assert.deepEqual(photosByOwner(galleries, { g1: { photos: 41 } }), { a: 51 })
  assert.deepEqual(photosByOwner(galleries), { a: 14 })
})

test('the notice uses the English text only in English', () => {
  const settings = { globalMessage: ' Salut ', globalMessageEn: 'Hello' }
  assert.equal(platformNoticeText(settings, 'ro'), 'Salut')
  assert.equal(platformNoticeText(settings, 'en'), 'Hello')
  assert.equal(platformNoticeText({ globalMessage: 'Salut' }, 'en'), 'Salut')
  assert.equal(platformNoticeText({ globalMessageEn: 'Hello' }, 'en'), '')
  assert.equal(platformNoticeText(null, 'ro'), '')
})
