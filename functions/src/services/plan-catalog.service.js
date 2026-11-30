'use strict'

// Public plans sold from December 2026. Prices live here, in code, and are sent
// to Stripe inline (price_data) at checkout, so no Stripe dashboard setup is needed.
// `internalPlan` maps each public plan onto the plan names the Worker, webhook
// and quota code already understand. Keep amounts in sync with
// src/modules/billing/pricing.config.js (a unit test checks this).

const PLAN_CATALOG = Object.freeze({
  start: Object.freeze({
    key: 'start',
    internalPlan: 'Esential',
    productName: 'Mina Start (300 GB)',
    storageGb: 300,
    amounts: Object.freeze({ monthly: 1900, yearly: 19000 }),
    amountsEur: Object.freeze({ monthly: 500, yearly: 4900 }),
  }),
  nelimitat: Object.freeze({
    key: 'nelimitat',
    internalPlan: 'Studio',
    productName: 'Mina Nelimitat',
    storageGb: 2000,
    amounts: Object.freeze({ monthly: 4500, yearly: 44000 }),
    amountsEur: Object.freeze({ monthly: 1200, yearly: 9900 }),
  }),
})

// Romanian visitors pay in lei; everyone else in euro.
const CHECKOUT_CURRENCIES = Object.freeze(['ron', 'eur'])

function normalizeCheckoutCurrency(value) {
  const currency = String(value || '').trim().toLowerCase()
  return CHECKOUT_CURRENCIES.includes(currency) ? currency : 'ron'
}

const CATALOG_PRICING_VERSION = 'catalog-2026-12'

/**
 * @param {string} planId e.g. "start_monthly" or "nelimitat_yearly"
 * @returns {null | {planKey:string, cycle:'monthly'|'yearly', internalPlan:string, productName:string, unitAmount:number}}
 */
function resolveCatalogCheckout(planId, currencyInput = 'ron') {
  const currency = normalizeCheckoutCurrency(currencyInput)
  const match = String(planId || '').trim().toLowerCase().match(/^([a-z]+)_(monthly|yearly)$/)
  if (!match) return null
  const plan = PLAN_CATALOG[match[1]]
  if (!plan) return null
  const cycle = match[2]
  return {
    planKey: plan.key,
    cycle,
    internalPlan: plan.internalPlan,
    productName: currency === 'eur' ? plan.productName.replace('Nelimitat', 'Unlimited') : plan.productName,
    unitAmount: currency === 'eur' ? plan.amountsEur[cycle] : plan.amounts[cycle],
    currency,
  }
}

function buildCatalogLineItem(checkout) {
  return {
    quantity: 1,
    price_data: {
      currency: checkout.currency || 'ron',
      unit_amount: checkout.unitAmount,
      recurring: { interval: checkout.cycle === 'yearly' ? 'year' : 'month' },
      product_data: { name: checkout.productName },
    },
  }
}

/** Maps a paid amount (bani) to the internal plan, for webhook fallbacks. */
function resolveInternalPlanFromCatalogAmount(amountMinorUnits) {
  const amount = Number(amountMinorUnits)
  if (!Number.isFinite(amount)) return ''
  for (const plan of Object.values(PLAN_CATALOG)) {
    if (amount === plan.amounts.monthly || amount === plan.amounts.yearly) return plan.internalPlan
    if (amount === plan.amountsEur.monthly || amount === plan.amountsEur.yearly) return plan.internalPlan
  }
  return ''
}

module.exports = {
  PLAN_CATALOG,
  CATALOG_PRICING_VERSION,
  normalizeCheckoutCurrency,
  resolveCatalogCheckout,
  buildCatalogLineItem,
  resolveInternalPlanFromCatalogAmount,
}
