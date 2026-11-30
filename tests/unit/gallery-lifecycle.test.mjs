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
    { id: 'expired', userId: 'u2', status: 'active', nume: 'Botez', dataExpirare: new Date(NOW - 2 * 3600 * 1000).toISOString() },
    { id: 'archivedExpired', userId: 'u2', status: 'archived', dataExpirare: new Date(NOW - 3600 * 1000).toISOString() },
    { id: 'inTrash', userId: 'u2', status: 'trash', dataExpirare: new Date(NOW - 5 * DAY_MS).toISOString() },
  ]
  const plan = planGalleryLifecycle({ galleries, nowMs: NOW })
  assert.deepEqual(plan.clamp.map((g) => g.id).sort(), ['legacy', 'tooLong'])
  assert.equal(plan.clamp[0].expiryMs, addMonths(NOW, 12))
  assert.deepEqual(plan.remind.map((g) => g.id), ['soon'])
  assert.equal(plan.remind[0].name, 'Ana & Mihai')
  assert.deepEqual(plan.expire.map((g) => g.id).sort(), ['archivedExpired', 'expired'])
})

test('galeriile expirate înainte de lansarea regulii primesc 30 de zile de grație, nu coșul', () => {
  const firstRun = Date.parse('2026-11-30T02:00:00.000Z')
  const legacyExpired = { id: 'old', userId: 'u', status: 'archived', dataExpirare: '2026-09-21T00:00:00.000Z' }
  const plan = planGalleryLifecycle({ galleries: [legacyExpired], nowMs: firstRun })
  assert.equal(plan.expire.length, 0)
  assert.equal(plan.clamp.length, 1)
  assert.equal(plan.clamp[0].expiryMs, firstRun + 30 * DAY_MS)
  // After the grace period it expires normally.
  const later = { ...legacyExpired, dataExpirare: new Date(firstRun + 30 * DAY_MS).toISOString() }
  const laterPlan = planGalleryLifecycle({ galleries: [later], nowMs: firstRun + 31 * DAY_MS })
  assert.deepEqual(laterPlan.expire.map((g) => g.id), ['old'])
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
