import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

import ro from '../../src/i18n/dictionaries/ro.js'
import en from '../../src/i18n/dictionaries/en.js'
import { langForCountry } from '../../src/i18n/locale.js'
import {
  PRICING_PLANS,
  PLAN_CATALOG_AMOUNTS_BY_CURRENCY,
  getPlanPrice,
  localizePlan,
} from '../../src/modules/billing/pricing.config.js'

const require = createRequire(import.meta.url)
const { PLAN_CATALOG, resolveCatalogCheckout, buildCatalogLineItem, resolveInternalPlanFromCatalogAmount } =
  require('../../functions/src/services/plan-catalog.service.js')

test('fiecare text din română are și varianta în engleză (și invers)', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(ro).sort())
  for (const [key, value] of Object.entries(en)) assert.ok(String(value).trim(), `en lipsă pentru ${key}`)
})

test('limba după țară: România și Moldova în română, restul în engleză', () => {
  assert.equal(langForCountry('RO'), 'ro')
  assert.equal(langForCountry('md'), 'ro')
  assert.equal(langForCountry('DE'), 'en')
  assert.equal(langForCountry(''), null)
})

test('prețurile în euro de pe site sunt aceleași cu cele trimise la Stripe', () => {
  for (const plan of PRICING_PLANS.filter((p) => p.key !== 'free')) {
    const server = PLAN_CATALOG[plan.key]
    assert.deepEqual(PLAN_CATALOG_AMOUNTS_BY_CURRENCY.EUR[plan.key], { ...server.amountsEur })
    for (const cycle of ['monthly', 'yearly']) {
      const shown = getPlanPrice(plan, cycle, { currency: 'EUR' })
      const checkout = resolveCatalogCheckout(`${plan.key}_${cycle}`, 'eur')
      assert.equal(shown.display, `€${checkout.unitAmount / 100}`)
      assert.equal(buildCatalogLineItem(checkout).price_data.currency, 'eur')
      assert.equal(resolveInternalPlanFromCatalogAmount(checkout.unitAmount), server.internalPlan)
    }
  }
})

test('în lei nu se schimbă nimic; moneda necunoscută revine la lei', () => {
  const start = PRICING_PLANS.find((p) => p.key === 'start')
  assert.equal(getPlanPrice(start, 'monthly').display, '19 lei')
  assert.equal(resolveCatalogCheckout('start_monthly', 'usd').currency, 'ron')
  assert.equal(resolveCatalogCheckout('nelimitat_yearly', 'eur').productName, 'Mina Unlimited')
})

test('planurile au nume și beneficii în engleză', () => {
  const unlimited = localizePlan(PRICING_PLANS.find((p) => p.key === 'nelimitat'), 'en')
  assert.equal(unlimited.name, 'Unlimited')
  assert.ok(unlimited.features.every((f) => !/[ăâîșț]/.test(f)))
  assert.equal(localizePlan(unlimited, 'ro').name, 'Unlimited') // ro leaves the object untouched
})
