// Which billing details are required before a payment. Same rules as
// functions/src/services/billing-details.service.js, kept in sync by a test.

function text(value) {
  return typeof value === 'string' ? value.trim() : ''
}

// No country means Romania, as on the invoice.
export function isRomania(country) {
  const normalized = text(country).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return ['', 'romania', 'ro', 'rou'].includes(normalized)
}

/** The required fields that are empty. The company reg. no. is asked only from Romanian companies. */
export function missingBillingFields(details) {
  const data = details && typeof details === 'object' ? details : {}
  const required = ['name', 'address', 'city', 'county', 'country']
  if (text(data.type).toLowerCase() === 'business') {
    required.push('cui')
    if (isRomania(data.country)) required.push('regCom')
  }
  return required.filter((field) => !text(data[field]))
}

export function hasCompleteBillingDetails(details) {
  return missingBillingFields(details).length === 0
}
