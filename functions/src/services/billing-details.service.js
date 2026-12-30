'use strict'

// Billing details must be complete before any payment: the SmartBill invoice
// (and the confirmation email after it) cannot be made without them.
// Same rules as src/modules/billing/billing-details.js, kept in sync by a test.

const BILLING_DETAILS_MESSAGE = 'Completează datele de facturare (Cont → Facturare) înainte de plată.'

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

// No country means Romania, as on the invoice.
function isRomania(country) {
  const normalized = text(country).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return ['', 'romania', 'ro', 'rou'].includes(normalized)
}

/** The required fields that are empty. The company reg. no. is asked only from Romanian companies. */
function missingBillingFields(details) {
  const data = details && typeof details === 'object' ? details : {}
  const required = ['name', 'address', 'city', 'county', 'country']
  if (text(data.type).toLowerCase() === 'business') {
    required.push('cui')
    if (isRomania(data.country)) required.push('regCom')
  }
  return required.filter((field) => !text(data[field]))
}

function hasCompleteBillingDetails(details) {
  return missingBillingFields(details).length === 0
}

module.exports = { BILLING_DETAILS_MESSAGE, hasCompleteBillingDetails, isRomania, missingBillingFields }
