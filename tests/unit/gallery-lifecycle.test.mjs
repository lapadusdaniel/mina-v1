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

const iso = (ms) => new Date(ms).toISOString()
const plans = (entries) => new Map(Object.entries(entries))

test('expirarea pe Free: lipsă sau în trecut → 3 luni; peste 3 luni → plafonată', () => {
  assert.equal(normalizeExpiryMs(NaN, NOW), addMonths(NOW, 3))
  assert.equal(normalizeExpiryMs(null, NOW, 'Free'), addMonths(NOW, 3))
  assert.equal(normalizeExpiryMs(NOW - DAY_MS, NOW, 'Free'), addMonths(NOW, 3))
  assert.equal(normalizeExpiryMs(addMonths(NOW, 1), NOW, 'Free'), addMonths(NOW, 1))
  assert.equal(normalizeExpiryMs(addMonths(NOW, 12), NOW, 'Free'), addMonths(NOW, 3) + DAY_MS)
})

test('expirarea cu abonament: doar dacă fotograful alege o dată', () => {
  assert.equal(normalizeExpiryMs(NaN, NOW, 'Esential'), null)
  assert.equal(normalizeExpiryMs(NOW - DAY_MS, NOW, 'Pro'), null)
  assert.equal(normalizeExpiryMs(addMonths(NOW, 60), NOW, 'Studio'), addMonths(NOW, 60))
})

test('jobul de noapte cu abonament: nu pune dată, amintește și mută în coș doar ce a ales fotograful', () => {
  const galleries = [
    { id: 'forever', userId: 'u1', status: 'active', dataExpirare: null, dataExpirareTs: null },
    { id: 'fiveYears', userId: 'u1', status: 'active', dataExpirare: iso(addMonths(NOW, 60)) },
    { id: 'soon', userId: 'u1', status: 'active', nume: 'Ana & Mihai', dataExpirare: iso(NOW + 3 * DAY_MS) },
    { id: 'expired', userId: 'u1', status: 'active', dataExpirare: iso(NOW - 2 * 3600 * 1000) },
    { id: 'inTrash', userId: 'u1', status: 'trash', dataExpirare: iso(NOW - 5 * DAY_MS) },
  ]
  const plan = planGalleryLifecycle({ galleries, nowMs: NOW, planByUser: plans({ u1: 'Pro' }) })
  assert.deepEqual(plan.clamp, [])
  assert.deepEqual(plan.restore, [])
  assert.deepEqual(plan.remind.map((g) => [g.id, g.name]), [['soon', 'Ana & Mihai']])
  assert.deepEqual(plan.expire.map((g) => g.id), ['expired'])
})

test('abonament oprit: 3 luni pentru galeriile fără dată sau cu dată mai îndepărtată', () => {
  const later = Date.parse('2027-06-01T10:00:00.000Z')
  const created = { createdAt: new Date('2027-05-01T00:00:00.000Z') }
  const galleries = [
    { id: 'forever', userId: 'u', status: 'active', ...created },
    { id: 'tenMonths', userId: 'u', status: 'active', dataExpirare: iso(addMonths(later, 10)), ...created },
    { id: 'twoMonths', userId: 'u', status: 'active', dataExpirare: iso(addMonths(later, 2)), ...created },
    { id: 'oldFree', userId: 'u', status: 'active', dataExpirare: iso(addMonths(later, 6)), createdAt: new Date('2026-12-10T00:00:00.000Z') },
  ]
  const plan = planGalleryLifecycle({ galleries, nowMs: later, planByUser: plans({ u: 'Free' }) })
  assert.deepEqual(plan.clamp.map((g) => [g.id, g.expiryMs, g.previousMs, g.planEnded]), [
    ['forever', addMonths(later, 3), null, true],
    ['tenMonths', addMonths(later, 3), addMonths(later, 10), true],
  ])
  assert.deepEqual(plan.expire, [])
})

test('abonament reluat: revine alegerea dinainte; o dată pusă de fotograf rămâne', () => {
  const set = new Date(addMonths(NOW, 2))
  const galleries = [
    { id: 'forever', userId: 'u', status: 'active', dataExpirareTs: set, planExpirySetFor: set, expiryBeforePlanEnd: null },
    { id: 'tenMonths', userId: 'u', status: 'active', dataExpirareTs: set, planExpirySetFor: set, expiryBeforePlanEnd: new Date(addMonths(NOW, 10)) },
    { id: 'own', userId: 'u', status: 'active', dataExpirareTs: new Date(addMonths(NOW, 1)), planExpirySetFor: set, expiryBeforePlanEnd: null },
  ]
  const paid = planGalleryLifecycle({ galleries, nowMs: NOW, planByUser: plans({ u: 'Esential' }) })
  assert.deepEqual(paid.restore.map((g) => [g.id, g.expiryMs]), [['forever', null], ['tenMonths', addMonths(NOW, 10)]])
  assert.deepEqual(paid.clamp, [])
  // Still Free: nothing changes until the date arrives, then it expires.
  const free = planGalleryLifecycle({ galleries, nowMs: NOW, planByUser: plans({ u: 'Free' }) })
  assert.deepEqual([free.restore, free.clamp], [[], []])
  const after = planGalleryLifecycle({ galleries: [galleries[0]], nowMs: set.getTime() + DAY_MS, planByUser: plans({ u: 'Free' }) })
  assert.deepEqual(after.expire.map((g) => g.id), ['forever'])
})

test('dacă planul nu poate fi citit, nicio galerie nu primește dată și nu pleacă în coș din cauza asta', () => {
  const set = new Date(NOW - DAY_MS)
  const plan = planGalleryLifecycle({
    galleries: [
      { id: 'forever', userId: 'u', status: 'active' },
      { id: 'setByJob', userId: 'u', status: 'active', dataExpirareTs: set, planExpirySetFor: set },
    ],
    nowMs: NOW,
  })
  assert.deepEqual(plan, { clamp: [], restore: [], remind: [], expire: [] })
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
  const checkout = resolveCatalogCheckout('studio_yearly')
  assert.equal(checkout.internalPlan, 'Studio')
  assert.equal(checkout.unitAmount, 99000)
  const item = buildCatalogLineItem(checkout)
  assert.equal(item.price_data.currency, 'ron')
  assert.equal(item.price_data.recurring.interval, 'year')
  assert.equal(resolveCatalogCheckout('start_monthly').unitAmount, 2900)
  assert.equal(resolveCatalogCheckout('nelimitat_monthly'), null)
  assert.equal(resolveCatalogCheckout('plus_monthly'), null)
  assert.equal(resolveCatalogCheckout('start_weekly'), null)
  assert.equal(resolveInternalPlanFromCatalogAmount(29000), 'Esential')
  assert.equal(resolveInternalPlanFromCatalogAmount(4500), '')
})
