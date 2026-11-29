import assert from 'node:assert/strict'
import test from 'node:test'

import { createRequire } from 'node:module'

import {
  FOUNDER_OFFER,
  PLAN_CATALOG_AMOUNTS,
  PRICING_PLANS,
  getPlanPrice,
  isFounderOfferActive,
} from '../../src/modules/billing/pricing.config.js'

test('oferta Fondator se încheie la finalul zilei de 30 septembrie în România', () => {
  assert.equal(FOUNDER_OFFER.endsAt, '2026-09-30T20:59:59.999Z')
  assert.equal(isFounderOfferActive('2026-09-30T20:59:59.999Z'), true)
  assert.equal(isFounderOfferActive('2026-09-30T21:00:00.000Z'), false)
})

test('catalogul public are Free, Start și Nelimitat', () => {
  assert.deepEqual(
    PRICING_PLANS.map((plan) => [plan.key, plan.internalPlan, plan.storage]),
    [
      ['free', 'Free', '15 GB'],
      ['start', 'Esential', '300 GB'],
      ['nelimitat', 'Studio', 'Nelimitat'],
    ]
  )
})

test('planurile din catalog nu afișează preț Fondator și au ID de checkout corect', () => {
  const start = PRICING_PLANS.find((plan) => plan.key === 'start')
  const nelimitat = PRICING_PLANS.find((plan) => plan.key === 'nelimitat')
  const startMonthly = getPlanPrice(start, 'monthly', { founderEligible: true })
  assert.equal(startMonthly.display, '19 lei')
  assert.equal(startMonthly.founderActive, false)
  assert.equal(startMonthly.planId, 'start_monthly')
  assert.equal(getPlanPrice(start, 'yearly').display, '190 lei')
  assert.equal(getPlanPrice(nelimitat, 'monthly').display, '45 lei')
  const nelimitatYearly = getPlanPrice(nelimitat, 'yearly')
  assert.equal(nelimitatYearly.display, '440 lei')
  assert.equal(nelimitatYearly.planId, 'nelimitat_yearly')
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
