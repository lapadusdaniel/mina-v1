import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

import { createRequire } from 'node:module'

import {
  FOUNDER_OFFER,
  PLAN_CATALOG_AMOUNTS,
  PLAN_CATALOG_AMOUNTS_BY_CURRENCY,
  PRICING_PLANS,
  getPlanPrice,
  isFounderOfferActive,
} from '../../src/modules/billing/pricing.config.js'

test('oferta Fondator se încheie la finalul zilei de 30 septembrie în România', () => {
  assert.equal(FOUNDER_OFFER.endsAt, '2026-09-30T20:59:59.999Z')
  assert.equal(isFounderOfferActive('2026-09-30T20:59:59.999Z'), true)
  assert.equal(isFounderOfferActive('2026-09-30T21:00:00.000Z'), false)
})

test('catalogul public are Free, Start, Pro și Studio', () => {
  assert.deepEqual(
    PRICING_PLANS.map((plan) => [plan.key, plan.internalPlan, plan.storage]),
    [
      ['free', 'Free', '15 GB'],
      ['start', 'Esential', '100 GB'],
      ['pro', 'Pro', '500 GB'],
      ['studio', 'Studio', '1,5 TB'],
    ]
  )
})

test('planurile din catalog nu afișează preț Fondator și au ID de checkout corect', () => {
  const start = PRICING_PLANS.find((plan) => plan.key === 'start')
  const pro = PRICING_PLANS.find((plan) => plan.key === 'pro')
  const startMonthly = getPlanPrice(start, 'monthly', { founderEligible: true })
  assert.equal(startMonthly.display, '29 lei')
  assert.equal(startMonthly.founderActive, false)
  assert.equal(startMonthly.planId, 'start_monthly')
  assert.equal(getPlanPrice(start, 'yearly').display, '290 lei')
  assert.equal(getPlanPrice(pro, 'monthly').display, '59 lei')
  const proYearly = getPlanPrice(pro, 'yearly')
  assert.equal(proYearly.display, '590 lei')
  assert.equal(proYearly.planId, 'pro_yearly')
})

test('prețurile afișate pe site sunt aceleași cu cele trimise la Stripe', async () => {
  const require = createRequire(import.meta.url)
  const { PLAN_CATALOG } = require('../../functions/src/services/plan-catalog.service.js')
  for (const plan of PRICING_PLANS.filter((p) => p.key !== 'free')) {
    const server = PLAN_CATALOG[plan.key]
    assert.ok(server, `lipsește planul ${plan.key} din catalogul serverului`)
    assert.equal(server.internalPlan, plan.internalPlan)
    assert.deepEqual(PLAN_CATALOG_AMOUNTS[plan.key], { ...server.amounts })
    assert.equal(plan.monthly.regular, `${server.amounts.monthly / 100} lei`)
    assert.equal(plan.yearly.regular, `${server.amounts.yearly / 100} lei`)
  }
})

test('spațiul din Worker, dashboard și catalog este cel afișat pe site', async () => {
  const require = createRequire(import.meta.url)
  const { PLAN_CATALOG } = require('../../functions/src/services/plan-catalog.service.js')
  const { __workerTestables: worker } = await import('../../worker/r2-worker.js')
  const { storageLimitBytesForPlan } = worker
  const shownGb = (text) => {
    const [amount, unit] = text.replace(',', '.').split(' ')
    return Number(amount) * (unit === 'TB' ? 1000 : 1)
  }
  // The Worker's settings file overrides the limits in its code.
  const settings = readFileSync(new URL('../../worker/wrangler.toml', import.meta.url), 'utf8')
  const env = Object.fromEntries([...settings.matchAll(/^(STORAGE_LIMIT_\w+)\s*=\s*"?(\d+)"?/gm)].map(([, key, value]) => [key, value]))
  assert.ok(Object.keys(env).length >= 4)
  for (const plan of PRICING_PLANS) {
    assert.equal(storageLimitBytesForPlan(plan.internalPlan, {}), shownGb(plan.storage) * 1024 ** 3)
    assert.equal(storageLimitBytesForPlan(plan.internalPlan, env), shownGb(plan.storage) * 1024 ** 3)
    if (plan.key !== 'free') assert.equal(PLAN_CATALOG[plan.key].storageGb, shownGb(plan.storage))
  }
})

test('niciun plan plin nu costă mai mult decât încasează, nici la plata anuală', () => {
  // Backblaze: $6.95 per TB a month. Exchange rates and card fee rounded up.
  const usdToLei = 5
  const eurToLei = 5
  const cardFee = (lei) => lei * 0.035 + 1.5
  const gb = { start: 100, pro: 500, studio: 1500 }
  for (const [key, storageGb] of Object.entries(gb)) {
    const cost = (storageGb / 1000) * 6.95 * usdToLei
    for (const [currency, toLei] of [['RON', 1], ['EUR', eurToLei]]) {
      const { monthly, yearly } = PLAN_CATALOG_AMOUNTS_BY_CURRENCY[currency][key]
      const monthlyLei = (monthly / 100) * toLei
      const yearlyLei = (yearly / 100) * toLei
      assert.ok(monthlyLei - cardFee(monthlyLei) > cost, `${key} lunar ${currency}`)
      assert.ok((yearlyLei - cardFee(yearlyLei)) / 12 > cost, `${key} anual ${currency}`)
    }
  }
})
