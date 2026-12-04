import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { SmartBillService } = require('../../functions/src/services/smartbill.service.js')

const service = new SmartBillService({ username: 'u@example.com', token: 't', cif: '41893743', seriesName: 'MINA' })
const billing = { type: 'individual', name: 'Ana Pop', address: 'Str. Lunga 1', city: 'Cluj', country: 'Romania' }

test('invoices are issued as collected by card online for the amount paid', () => {
  const payload = service.buildInvoicePayload(billing, {
    customerEmail: 'ana@example.com',
    currency: 'RON',
    lineItems: [{ name: 'Mina Start', quantity: 1, unitPrice: 19 }],
    paidAt: '2026-12-03T22:30:00.000Z',
  })
  assert.deepEqual(payload.payment, { value: 19, type: 'Card online', isCash: false })
  assert.match(payload.paymentDate, /^\d{4}-\d{2}-\d{2}$/)
})

test('euro invoices record the payment in euro', () => {
  const payload = service.buildInvoicePayload(billing, {
    customerEmail: 'ana@example.com',
    currency: 'EUR',
    lineItems: [{ name: 'Mina Unlimited', quantity: 1, unitPrice: 99 }],
  })
  assert.equal(payload.currency, 'EUR')
  assert.equal(payload.payment.value, 99)
})

test('markAsPaid false leaves the invoice unpaid', () => {
  const payload = service.buildInvoicePayload(billing, {
    customerEmail: 'ana@example.com',
    amount: 19,
    markAsPaid: false,
  })
  assert.equal(payload.payment, undefined)
  assert.equal(payload.paymentDate, undefined)
})
