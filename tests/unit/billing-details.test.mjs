import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import * as client from '../../src/modules/billing/billing-details.js'

const require = createRequire(import.meta.url)
const server = require('../../functions/src/services/billing-details.service.js')
const { SmartBillService } = require('../../functions/src/services/smartbill.service.js')

const person = { type: 'individual', name: 'Ana Pop', address: 'Str. Lungă 1', city: 'Cluj', county: 'Cluj', country: 'România' }
const company = { ...person, type: 'business', name: 'Foto SRL', cui: 'RO1', regCom: 'J1/1/2026' }
const foreignCompany = { ...company, country: 'Germany', regCom: '' }

const cases = [
  [undefined, false],
  [{}, false],
  [person, true],
  [{ ...person, name: '   ' }, false],
  [{ ...person, city: '' }, false],
  [company, true],
  [{ ...company, cui: '' }, false],
  [{ ...company, regCom: '' }, false],
  [{ ...company, country: ' ROMANIA ', regCom: '' }, false],
  [foreignCompany, true],
  [{ ...foreignCompany, cui: '' }, false],
]

test('page and server agree on which billing details are enough to pay', () => {
  for (const [details, expected] of cases) {
    assert.equal(server.hasCompleteBillingDetails(details), expected, JSON.stringify(details))
    assert.deepEqual(client.missingBillingFields(details), server.missingBillingFields(details))
  }
})

test('SmartBill can invoice everything accepted at payment, with no empty reg. no.', () => {
  const service = new SmartBillService({ username: 'u', token: 't', cif: '1', seriesName: 'MINA' })
  const payment = { customerEmail: 'ana@example.com', currency: 'EUR', lineItems: [{ name: 'Mina Pro', quantity: 1, unitPrice: 15 }] }
  for (const [details, accepted] of cases) {
    if (accepted) assert.ok(service.buildInvoicePayload(details, payment).client.name)
  }
  assert.equal('regCom' in service.buildInvoicePayload(foreignCompany, payment).client, false)
  assert.equal(service.buildInvoicePayload(company, payment).client.regCom, 'J1/1/2026')
  assert.throws(() => service.buildInvoicePayload({ ...company, regCom: '' }, payment), /RegCom/)
})

test('every checkout checks billing details before opening Stripe', () => {
  const source = readFileSync(new URL('../../functions/index.js', import.meta.url), 'utf8')
  for (const name of ['createCheckoutSession', 'createAddonCheckoutSession']) {
    const body = source.slice(source.indexOf(`exports.${name} = `)).split('\nexports.')[0]
    const check = body.indexOf('hasCompleteBillingDetails(')
    assert.ok(check > 0 && check < body.indexOf('checkout.sessions.create('), name)
  }
})
