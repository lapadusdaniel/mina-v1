import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { buildRenewalPaymentData, renewalSkipReason } = require('../../functions/src/services/renewal-invoice.service.js')

const renewal = (overrides = {}) => ({
  id: 'in_123',
  customer: 'cus_1',
  billing_reason: 'subscription_cycle',
  amount_paid: 1900,
  currency: 'ron',
  subscription: 'sub_1',
  payment_intent: 'pi_1',
  status_transitions: { paid_at: 1796400000 },
  lines: { data: [{ description: '1 × Mina Start (at 19.00 lei / month)', amount: 1900, quantity: 1, price: { id: 'price_start_m' } }] },
  ...overrides,
})

test('only paid renewals and plan changes are invoiced', () => {
  assert.equal(renewalSkipReason(renewal()), '')
  assert.equal(renewalSkipReason(renewal({ billing_reason: 'subscription_update' })), '')
  assert.equal(renewalSkipReason(renewal({ billing_reason: 'subscription_create' })), 'not_a_renewal')
  assert.equal(renewalSkipReason(renewal({ billing_reason: 'manual' })), 'not_a_renewal')
  assert.equal(renewalSkipReason(renewal({ amount_paid: 0 })), 'nothing_paid')
  assert.equal(renewalSkipReason(renewal({ customer: '' })), 'missing_customer')
  assert.equal(renewalSkipReason(null), 'missing_invoice')
})

test('renewal becomes SmartBill payment data with the paid amount', () => {
  const data = buildRenewalPaymentData(renewal(), { id: 'evt_9' })
  assert.equal(data.amount, 19)
  assert.equal(data.currency, 'RON')
  assert.deepEqual(data.lineItems, [{ name: '1 × Mina Start (at 19.00 lei / month)', quantity: 1, unitPrice: 19, priceId: 'price_start_m' }])
  assert.equal(data.primaryPriceId, 'price_start_m')
  assert.equal(data.stripeEventId, 'evt_9')
  assert.equal(data.stripeInvoiceId, 'in_123')
  assert.equal(data.stripeSubscriptionId, 'sub_1')
  assert.equal(data.stripeCustomerId, 'cus_1')
  assert.equal(data.paidAt, new Date(1796400000 * 1000).toISOString())
})

test('euro renewals keep EUR so the invoice comes out in English', () => {
  const data = buildRenewalPaymentData(renewal({ currency: 'eur', amount_paid: 1200, lines: { data: [{ description: 'Mina Unlimited', amount: 1200, quantity: 1, price: 'price_unl_m' }] } }), {})
  assert.equal(data.currency, 'EUR')
  assert.equal(data.amount, 12)
  assert.equal(data.lineItems[0].priceId, 'price_unl_m')
})

test('discounted or prorated invoices are billed at the amount actually paid', () => {
  const data = buildRenewalPaymentData(renewal({
    amount_paid: 1520,
    lines: { data: [
      { description: 'Unused time on Start', amount: -800, quantity: 1, price: { id: 'price_start_m' } },
      { description: 'Remaining time on Unlimited', amount: 2320, quantity: 1, price: { id: 'price_unl_m' } },
    ] },
  }), {})
  assert.equal(data.amount, 15.2)
  assert.equal(data.lineItems.length, 1)
  assert.equal(data.lineItems[0].unitPrice, 15.2)
})

test('newer Stripe invoices keep the subscription under parent', () => {
  const data = buildRenewalPaymentData(renewal({ subscription: undefined, parent: { subscription_details: { subscription: 'sub_new' } } }), {})
  assert.equal(data.stripeSubscriptionId, 'sub_new')
})
