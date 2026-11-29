import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  DAY_MS,
  addMonths,
  normalizeExpiryMs,
  planGalleryLifecycle,
} = require('../../functions/src/services/gallery-lifecycle.service.js')
const {
  resolveCatalogCheckout,
  buildCatalogLineItem,
  resolveInternalPlanFromCatalogAmount,
} = require('../../functions/src/services/plan-catalog.service.js')

const NOW = Date.parse('2026-12-01T10:00:00.000Z')

test('expirarea cerută: lipsă sau în trecut → 3 luni; peste un an → plafonată', () => {
  assert.equal(normalizeExpiryMs(NaN, NOW), addMonths(NOW, 3))
  assert.equal(normalizeExpiryMs(NOW - DAY_MS, NOW), addMonths(NOW, 3))
  const sixMonths = addMonths(NOW, 6)
  assert.equal(normalizeExpiryMs(sixMonths, NOW), sixMonths)
  const fiveYears = addMonths(NOW, 60)
  assert.ok(normalizeExpiryMs(fiveYears, NOW) <= addMonths(NOW, 12) + DAY_MS)
})

test('jobul de noapte: plafonează, amintește și mută în coș', () => {
  const galleries = [
    { id: 'legacy', userId: 'u1', status: 'active' },
    { id: 'tooLong', userId: 'u1', status: 'active', dataExpirare: new Date(addMonths(NOW, 30)).toISOString() },
    { id: 'soon', userId: 'u1', status: 'active', nume: 'Ana & Mihai', dataExpirare: new Date(NOW + 3 * DAY_MS).toISOString() },
    { id: 'later', userId: 'u1', status: 'active', dataExpirare: new Date(NOW + 30 * DAY_MS).toISOString() },
    { id: 'expired', userId: 'u2', status: 'active', nume: 'Botez', dataExpirare: new Date(NOW - DAY_MS).toISOString() },
    { id: 'archivedExpired', userId: 'u2', status: 'archived', dataExpirare: new Date(NOW - DAY_MS).toISOString() },
    { id: 'inTrash', userId: 'u2', status: 'trash', dataExpirare: new Date(NOW - 5 * DAY_MS).toISOString() },
  ]
  const plan = planGalleryLifecycle({ galleries, nowMs: NOW })
  assert.deepEqual(plan.clamp.map((g) => g.id).sort(), ['legacy', 'tooLong'])
  assert.equal(plan.clamp[0].expiryMs, addMonths(NOW, 12))
  assert.deepEqual(plan.remind.map((g) => g.id), ['soon'])
  assert.equal(plan.remind[0].name, 'Ana & Mihai')
  assert.deepEqual(plan.expire.map((g) => g.id).sort(), ['archivedExpired', 'expired'])
})

test('reamintirea se trimite o singură dată pentru aceeași dată de expirare', () => {
  const expiry = NOW + 2 * DAY_MS
  const reminded = { id: 'g', userId: 'u', status: 'active', dataExpirare: new Date(expiry).toISOString(), expiryReminderFor: new Date(expiry) }
  assert.equal(planGalleryLifecycle({ galleries: [reminded], nowMs: NOW }).remind.length, 0)
  const extended = { ...reminded, dataExpirare: new Date(expiry + 2 * DAY_MS).toISOString() }
  assert.equal(planGalleryLifecycle({ galleries: [extended], nowMs: NOW }).remind.length, 1)
})

test('checkout din catalog: preț inline în lei, plan intern corect', () => {
  const checkout = resolveCatalogCheckout('nelimitat_yearly')
  assert.equal(checkout.internalPlan, 'Studio')
  assert.equal(checkout.unitAmount, 44000)
  const item = buildCatalogLineItem(checkout)
  assert.equal(item.price_data.currency, 'ron')
  assert.equal(item.price_data.recurring.interval, 'year')
  assert.equal(resolveCatalogCheckout('start_monthly').unitAmount, 1900)
  assert.equal(resolveCatalogCheckout('plus_monthly'), null)
  assert.equal(resolveCatalogCheckout('start_weekly'), null)
  assert.equal(resolveInternalPlanFromCatalogAmount(19000), 'Esential')
  assert.equal(resolveInternalPlanFromCatalogAmount(6900), '')
})
