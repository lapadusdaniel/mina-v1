import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  applyPlanChange,
  changeDirection,
  currentPlanOf,
  previewPlanChange,
} = require('../../functions/src/services/plan-change.service.js')
const { buildRenewalPaymentData } = require('../../functions/src/services/renewal-invoice.service.js')

// A Start yearly subscription bought at checkout (lei).
function startYearly(overrides = {}) {
  return {
    id: 'sub_1',
    customer: 'cus_1',
    status: 'active',
    currency: 'ron',
    current_period_end: 1796000000,
    cancel_at_period_end: false,
    schedule: null,
    metadata: { uid: 'u1', planId: 'start_yearly', plan: 'Esential', type: 'plan', pricingVersion: 'catalog-2026-12', currency: 'ron' },
    items: { data: [{ id: 'si_1', price: { id: 'price_adhoc', unit_amount: 19000, currency: 'ron', product: 'prod_start', recurring: { interval: 'year' } } }] },
    ...overrides,
  }
}

// Records what Mina asks Stripe to do.
function fakeStripe({ products = [], upcomingAmount = 12500 } = {}) {
  const calls = []
  return {
    calls,
    products: {
      list: async () => ({ data: products }),
      create: async (args) => { calls.push(['products.create', args]); return { id: 'prod_new' } },
    },
    invoices: {
      retrieveUpcoming: async (args) => { calls.push(['invoices.retrieveUpcoming', args]); return { amount_due: upcomingAmount } },
    },
    subscriptions: {
      update: async (id, args) => { calls.push(['subscriptions.update', id, args]); return { latest_invoice: { amount_paid: upcomingAmount } } },
    },
    subscriptionSchedules: {
      create: async (args) => { calls.push(['schedules.create', args]); return { id: 'sub_sched_1', phases: [{ start_date: 1764000000, end_date: 1796000000 }] } },
      update: async (id, args) => { calls.push(['schedules.update', id, args]); return {} },
      release: async (id) => { calls.push(['schedules.release', id]); return {} },
    },
  }
}

test('which way a change goes', () => {
  const start = { planKey: 'start', cycle: 'yearly' }
  assert.equal(changeDirection(start, { planKey: 'nelimitat', cycle: 'yearly' }), 'upgrade')
  assert.equal(changeDirection(start, { planKey: 'nelimitat', cycle: 'monthly' }), 'upgrade')
  assert.equal(changeDirection({ planKey: 'nelimitat', cycle: 'yearly' }, start), 'downgrade')
  assert.equal(changeDirection({ planKey: 'start', cycle: 'monthly' }, start), 'upgrade')
  assert.equal(changeDirection(start, { planKey: 'start', cycle: 'monthly' }), 'downgrade')
  assert.equal(changeDirection(start, start), 'same')
  // Without metadata, the plan is recognised from the amount.
  assert.deepEqual(currentPlanOf(startYearly({ metadata: { pricingVersion: 'catalog-2026-12' } })), start)
})

test('upgrade preview asks Stripe for the prorated amount, changing nothing', async () => {
  const stripe = fakeStripe({ products: [{ id: 'prod_unl', metadata: { mina_plan: 'nelimitat', mina_currency: 'ron' } }] })
  const preview = await previewPlanChange({ stripe, subscription: startYearly(), targetPlanId: 'nelimitat_yearly' })
  assert.equal(preview.direction, 'upgrade')
  assert.equal(preview.amountDue, 12500)
  assert.equal(preview.newAmount, 44000)
  const [, args] = stripe.calls.find(([name]) => name === 'invoices.retrieveUpcoming')
  assert.deepEqual(args.subscription_items, [{ id: 'si_1', price_data: { currency: 'ron', product: 'prod_unl', unit_amount: 44000, recurring: { interval: 'year' } } }])
  assert.equal(args.subscription_proration_behavior, 'always_invoice')
  assert.ok(!stripe.calls.some(([name]) => name === 'subscriptions.update'))
})

test('upgrade charges now, keeps the renewal date and switches the plan', async () => {
  const stripe = fakeStripe()
  const result = await applyPlanChange({ stripe, subscription: startYearly({ cancel_at_period_end: true }), targetPlanId: 'nelimitat_yearly' })
  assert.equal(result.direction, 'upgrade')
  assert.equal(result.amountDue, 12500)
  // No product for Nelimitat yet: created once, tagged so it is found next time.
  assert.deepEqual(stripe.calls.find(([name]) => name === 'products.create')[1], { name: 'Mina Nelimitat', metadata: { mina_plan: 'nelimitat', mina_currency: 'ron' } })
  const [, id, args] = stripe.calls.find(([name]) => name === 'subscriptions.update')
  assert.equal(id, 'sub_1')
  assert.equal(args.proration_behavior, 'always_invoice')
  assert.equal(args.payment_behavior, 'error_if_incomplete')
  assert.equal(args.cancel_at_period_end, false)
  assert.equal(args.items[0].price_data.unit_amount, 44000)
  assert.equal(args.metadata.plan, 'Studio')
  assert.equal(args.metadata.planId, 'nelimitat_yearly')
  assert.equal(args.metadata.productName, 'Mina Nelimitat')
  assert.equal(args.metadata.uid, 'u1')
  assert.equal(args.billing_cycle_anchor, undefined)
})

test('downgrade waits for the end of the paid period, without a refund', async () => {
  const nelimitat = startYearly({
    metadata: { uid: 'u1', planId: 'nelimitat_yearly', plan: 'Studio', type: 'plan', pricingVersion: 'catalog-2026-12' },
    items: { data: [{ id: 'si_1', price: { id: 'p', unit_amount: 44000, currency: 'ron', product: 'prod_unl', recurring: { interval: 'year' } } }] },
  })
  const stripe = fakeStripe({ products: [{ id: 'prod_start', metadata: { mina_plan: 'start', mina_currency: 'ron' } }] })
  const preview = await previewPlanChange({ stripe, subscription: nelimitat, targetPlanId: 'start_yearly' })
  assert.equal(preview.direction, 'downgrade')
  assert.equal(preview.amountDue, 0)
  assert.equal(preview.effectiveAt, 1796000000)
  assert.equal(stripe.calls.length, 0)

  const result = await applyPlanChange({ stripe, subscription: nelimitat, targetPlanId: 'start_yearly' })
  assert.equal(result.effectiveAt, 1796000000)
  assert.ok(!stripe.calls.some(([name]) => name === 'subscriptions.update'))
  const [, scheduleId, args] = stripe.calls.find(([name]) => name === 'schedules.update')
  assert.equal(scheduleId, 'sub_sched_1')
  assert.equal(args.end_behavior, 'release')
  assert.equal(args.phases[0].end_date, 1796000000)
  assert.equal(args.phases[0].items[0].price_data.unit_amount, 44000)
  assert.equal(args.phases[1].items[0].price_data.unit_amount, 19000)
  assert.equal(args.phases[1].items[0].price_data.product, 'prod_start')
  assert.equal(args.phases[1].metadata.plan, 'Esential')
  assert.ok(args.phases.every((phase) => phase.proration_behavior === 'none'))
})

test('choosing the current plan again drops a planned downgrade', async () => {
  const stripe = fakeStripe()
  const result = await applyPlanChange({ stripe, subscription: startYearly({ schedule: 'sub_sched_9' }), targetPlanId: 'start_yearly' })
  assert.equal(result.direction, 'same')
  assert.deepEqual(stripe.calls, [['schedules.release', 'sub_sched_9']])
})

test('old subscriptions, failed payments and unknown plans are refused', async () => {
  const stripe = fakeStripe()
  await assert.rejects(applyPlanChange({ stripe, subscription: startYearly({ metadata: { pricingVersion: 'standard-2026' } }), targetPlanId: 'nelimitat_yearly' }), { code: 'legacy' })
  await assert.rejects(applyPlanChange({ stripe, subscription: startYearly({ status: 'past_due' }), targetPlanId: 'nelimitat_yearly' }), { code: 'past-due' })
  await assert.rejects(applyPlanChange({ stripe, subscription: startYearly(), targetPlanId: 'pro_yearly' }), { code: 'invalid-plan' })
  await assert.rejects(applyPlanChange({ stripe, subscription: null, targetPlanId: 'nelimitat_yearly' }), { code: 'no-subscription' })
  assert.equal(stripe.calls.length, 0)
})

test('the SmartBill invoice for an upgrade names the new plan, not Stripe English lines', () => {
  const data = buildRenewalPaymentData({
    customer: 'cus_1',
    currency: 'ron',
    billing_reason: 'subscription_update',
    amount_paid: 12500,
    subscription_details: { metadata: { productName: 'Mina Nelimitat' } },
    lines: { data: [
      { description: 'Unused time on Mina Start (300 GB) after 9 Dec 2026', amount: -9500, quantity: 1 },
      { description: 'Remaining time on Mina Nelimitat after 9 Dec 2026', amount: 22000, quantity: 1 },
    ] },
  }, { id: 'evt_1' })
  assert.equal(data.amount, 125)
  assert.deepEqual(data.lineItems.map((item) => [item.name, item.unitPrice]), [['Mina Nelimitat – diferență pentru perioada rămasă', 125]])
})
