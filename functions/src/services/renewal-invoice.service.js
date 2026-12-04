// Renewal invoices: Stripe charges a subscription again every month or year and
// sends `invoice.paid`. The first payment is already invoiced from
// `checkout.session.completed`, so only renewals and plan changes with money
// collected are turned into SmartBill invoices here.

// Billing reasons Stripe uses for charges after the first one.
const RENEWAL_BILLING_REASONS = new Set(['subscription_cycle', 'subscription_update'])

function toMajorAmount(amountMinorUnits) {
  const numeric = Number(amountMinorUnits)
  if (!Number.isFinite(numeric)) return 0
  return Number((numeric / 100).toFixed(2))
}

function priceIdOf(line = {}) {
  const fromPricing = line.pricing?.price_details?.price
  const fromPrice = typeof line.price === 'string' ? line.price : line.price?.id
  const value = String(fromPrice || fromPricing || '').trim()
  return value || null
}

/** Why an `invoice.paid` should not produce a SmartBill invoice, or '' when it should. */
function renewalSkipReason(invoice = {}) {
  if (!invoice || typeof invoice !== 'object') return 'missing_invoice'
  if (!String(invoice.customer || '').trim()) return 'missing_customer'
  if (!RENEWAL_BILLING_REASONS.has(String(invoice.billing_reason || ''))) return 'not_a_renewal'
  if (!(Number(invoice.amount_paid) > 0)) return 'nothing_paid'
  return ''
}

/**
 * Turns a paid Stripe invoice into the payment data SmartBillService.issueInvoice
 * expects (same shape as buildPaymentData for checkout sessions).
 */
function buildRenewalPaymentData(invoice = {}, event = {}) {
  const lines = Array.isArray(invoice.lines?.data) ? invoice.lines.data : []
  const currency = String(invoice.currency || 'RON').toUpperCase()
  const amount = toMajorAmount(invoice.amount_paid)

  let lineItems = lines
    .filter((line) => Number(line?.amount) > 0)
    .map((line) => {
      const quantity = Math.max(1, Number(line.quantity || 1))
      const total = toMajorAmount(line.amount)
      return {
        name: String(line.description || 'Abonament Mina').slice(0, 180),
        quantity,
        unitPrice: Number((total / quantity).toFixed(2)),
        priceId: priceIdOf(line),
      }
    })

  // Discounts or prorations can make the lines differ from what was paid:
  // the invoice must show the amount actually collected.
  const linesTotal = Number(lineItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2))
  if (!lineItems.length || Math.abs(linesTotal - amount) > 0.01) {
    lineItems = [{
      name: String(lines[0]?.description || 'Abonament Mina').slice(0, 180),
      quantity: 1,
      unitPrice: amount,
      priceId: priceIdOf(lines[0] || {}),
    }]
  }

  const subscriptionId = String(
    invoice.subscription || invoice.parent?.subscription_details?.subscription || ''
  ).trim() || null
  const paidAtSeconds = Number(invoice.status_transitions?.paid_at || invoice.created || 0)

  return {
    amount,
    currency,
    lineItems,
    primaryPriceId: lineItems.find((item) => item?.priceId)?.priceId || null,
    description: lineItems[0]?.name || 'Abonament Mina',
    stripeEventId: event.id || null,
    stripeInvoiceId: String(invoice.id || '').trim() || null,
    stripeSessionId: null,
    stripePaymentIntentId: String(invoice.payment_intent || '').trim() || null,
    stripeSubscriptionId: subscriptionId,
    stripeCustomerId: String(invoice.customer || '').trim() || null,
    paidAt: paidAtSeconds ? new Date(paidAtSeconds * 1000).toISOString() : new Date().toISOString(),
  }
}

module.exports = {
  RENEWAL_BILLING_REASONS,
  buildRenewalPaymentData,
  renewalSkipReason,
}
