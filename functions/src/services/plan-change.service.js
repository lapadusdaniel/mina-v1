'use strict'

// Changing plan on an active Start / Pro / Studio subscription, from Cont → Plan.
// Upgrades (to a bigger plan) take effect now: Stripe charges the difference
// for the rest of the paid period (credit for the unused part of the old plan).
// Downgrades take effect at the end of the paid period, through a
// subscription schedule, with no refund.

const { CATALOG_PRICING_VERSION, PLAN_CATALOG, resolveCatalogCheckout } = require('./plan-catalog.service')
const { BILLING_DETAILS_MESSAGE } = require('./billing-details.service')

const PLAN_RANK = Object.freeze({ start: 1, pro: 2, studio: 3 })

class PlanChangeError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

// "start_yearly" → { planKey: 'start', cycle: 'yearly' }
function parsePlanId(planId) {
  const match = String(planId || '').trim().toLowerCase().match(/^([a-z]+)_(monthly|yearly)$/)
  if (!match || !PLAN_CATALOG[match[1]]) return null
  return { planKey: match[1], cycle: match[2] }
}

function cycleOfInterval(interval) {
  return interval === 'year' ? 'yearly' : 'monthly'
}

// The plan a catalog subscription is on, from its metadata or, failing that,
// from what it costs.
function currentPlanOf(subscription = {}) {
  const fromMeta = parsePlanId(subscription.metadata?.planId)
  if (fromMeta) return fromMeta
  const item = subscription.items?.data?.[0]
  const amount = Number(item?.price?.unit_amount)
  const cycle = cycleOfInterval(item?.price?.recurring?.interval)
  const currency = String(subscription.currency || item?.price?.currency || 'ron').toLowerCase()
  for (const plan of Object.values(PLAN_CATALOG)) {
    const amounts = currency === 'eur' ? plan.amountsEur : plan.amounts
    if (amounts[cycle] === amount) return { planKey: plan.key, cycle }
  }
  return null
}

function isCatalogSubscription(subscription = {}) {
  return subscription.metadata?.pricingVersion === CATALOG_PRICING_VERSION
}

// 'upgrade' (charge now), 'downgrade' (at renewal) or 'same'.
// A bigger plan is an upgrade whatever the cycle; on the same plan, going
// from monthly to yearly is an upgrade (it is paid now), yearly to monthly a
// downgrade.
function changeDirection(current, target) {
  if (!current || !target) return 'same'
  if (current.planKey === target.planKey && current.cycle === target.cycle) return 'same'
  const diff = (PLAN_RANK[target.planKey] || 0) - (PLAN_RANK[current.planKey] || 0)
  if (diff > 0) return 'upgrade'
  if (diff < 0) return 'downgrade'
  return target.cycle === 'yearly' ? 'upgrade' : 'downgrade'
}

// Metadata the dashboard, the Worker and the webhook read to know the plan.
function planMetadata(baseMetadata = {}, target, currency) {
  const checkout = resolveCatalogCheckout(`${target.planKey}_${target.cycle}`, currency)
  return {
    ...baseMetadata,
    planId: `${target.planKey}_${target.cycle}`,
    planName: checkout.internalPlan,
    plan: checkout.internalPlan,
    productName: checkout.productName,
    currency: checkout.currency,
    type: 'plan',
    pricingVersion: CATALOG_PRICING_VERSION,
  }
}

function priceDataFor(target, currency, productId) {
  const checkout = resolveCatalogCheckout(`${target.planKey}_${target.cycle}`, currency)
  return {
    currency: checkout.currency,
    product: productId,
    unit_amount: checkout.unitAmount,
    recurring: { interval: target.cycle === 'yearly' ? 'year' : 'month' },
  }
}

// Stripe needs an existing product for a new price on a subscription; one
// product per plan and language, found by metadata or created once.
async function findOrCreatePlanProduct(stripe, target, currency) {
  const checkout = resolveCatalogCheckout(`${target.planKey}_${target.cycle}`, currency)
  const products = await stripe.products.list({ active: true, limit: 100 })
  const found = (products?.data || []).find((product) => (
    product?.metadata?.mina_plan === target.planKey && product?.metadata?.mina_currency === checkout.currency
  ))
  if (found) return found.id
  const created = await stripe.products.create({
    name: checkout.productName,
    metadata: { mina_plan: target.planKey, mina_currency: checkout.currency },
  })
  return created.id
}

// The active main (non add-on) subscription of a Stripe customer.
async function findMainSubscription(stripe, customerId) {
  if (!customerId) return null
  const list = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 20 })
  return (list?.data || []).find((sub) => (
    ['active', 'trialing', 'past_due'].includes(sub?.status)
    && String(sub?.metadata?.type || 'plan') !== 'addon'
  )) || null
}

function assertChangeable(subscription, target) {
  if (!subscription) throw new PlanChangeError('no-subscription', 'Nu ai un abonament activ.')
  if (!isCatalogSubscription(subscription)) {
    throw new PlanChangeError('legacy', 'Abonamentul tău vechi se schimbă din portalul Stripe.')
  }
  if (subscription.status === 'past_due') {
    throw new PlanChangeError('past-due', 'Ultima plată nu a reușit. Actualizează cardul înainte să schimbi planul.')
  }
  if (!target) throw new PlanChangeError('invalid-plan', 'Plan necunoscut.')
  const current = currentPlanOf(subscription)
  if (!current) throw new PlanChangeError('unknown-current', 'Nu am putut citi planul actual.')
  return current
}

/**
 * What the change would do, without changing anything.
 * Returns { direction, current, target, currency, amountDue, newAmount, effectiveAt }
 * (amounts in minor units; effectiveAt in seconds).
 */
async function previewPlanChange({ stripe, subscription, targetPlanId }) {
  const target = parsePlanId(targetPlanId)
  const current = assertChangeable(subscription, target)
  const currency = String(subscription.currency || 'ron').toLowerCase()
  const direction = changeDirection(current, target)
  const newAmount = resolveCatalogCheckout(targetPlanId, currency).unitAmount
  const periodEnd = Number(subscription.current_period_end || 0)
  const base = { direction, current, target, currency, newAmount }
  if (direction === 'same') {
    return { ...base, amountDue: 0, effectiveAt: 0, pendingDowngrade: Boolean(subscription.schedule) }
  }
  if (direction === 'downgrade') return { ...base, amountDue: 0, effectiveAt: periodEnd }

  const item = subscription.items.data[0]
  const productId = await findOrCreatePlanProduct(stripe, target, currency)
  const upcoming = await stripe.invoices.retrieveUpcoming({
    customer: subscription.customer,
    subscription: subscription.id,
    subscription_items: [{ id: item.id, price_data: priceDataFor(target, currency, productId) }],
    subscription_proration_behavior: 'always_invoice',
  })
  return { ...base, amountDue: Number(upcoming?.amount_due || 0), effectiveAt: Math.floor(Date.now() / 1000) }
}

/** Applies the change. Returns the same shape as previewPlanChange plus { applied: true }. */
async function applyPlanChange({ stripe, subscription, targetPlanId, billingComplete = true }) {
  const target = parsePlanId(targetPlanId)
  const current = assertChangeable(subscription, target)
  const currency = String(subscription.currency || 'ron').toLowerCase()
  const direction = changeDirection(current, target)
  const newAmount = resolveCatalogCheckout(targetPlanId, currency).unitAmount
  const periodEnd = Number(subscription.current_period_end || 0)
  const base = { direction, current, target, currency, newAmount, applied: true }

  // An upgrade is charged now, so its invoice must be possible.
  if (direction === 'upgrade' && !billingComplete) {
    throw new PlanChangeError('billing-details', BILLING_DETAILS_MESSAGE)
  }

  // A downgrade already planned is replaced by whatever is chosen now.
  if (subscription.schedule) {
    const scheduleId = typeof subscription.schedule === 'string' ? subscription.schedule : subscription.schedule.id
    await stripe.subscriptionSchedules.release(scheduleId)
  }

  // Choosing the current plan again only drops a planned downgrade.
  if (direction === 'same') return { ...base, amountDue: 0, effectiveAt: 0 }

  const item = subscription.items.data[0]
  const metadata = planMetadata(subscription.metadata, target, currency)

  if (direction === 'upgrade') {
    const productId = await findOrCreatePlanProduct(stripe, target, currency)
    // Charged now; if the card fails, Stripe refuses and nothing changes.
    const updated = await stripe.subscriptions.update(subscription.id, {
      items: [{ id: item.id, price_data: priceDataFor(target, currency, productId) }],
      proration_behavior: 'always_invoice',
      payment_behavior: 'error_if_incomplete',
      cancel_at_period_end: false,
      metadata,
      expand: ['latest_invoice'],
    })
    const paid = Number(updated?.latest_invoice?.amount_paid || 0)
    return { ...base, amountDue: paid, effectiveAt: Math.floor(Date.now() / 1000) }
  }

  // Downgrade: same plan until the end of the paid period, then the new one.
  if (subscription.cancel_at_period_end) {
    throw new PlanChangeError('canceling', 'Abonamentul e programat să se oprească. Reactivează-l înainte să schimbi planul.')
  }
  const currentProduct = typeof item.price.product === 'string' ? item.price.product : item.price.product?.id
  const targetProduct = await findOrCreatePlanProduct(stripe, target, currency)
  const schedule = await stripe.subscriptionSchedules.create({ from_subscription: subscription.id })
  const currentPhase = schedule.phases?.[0] || {}
  await stripe.subscriptionSchedules.update(schedule.id, {
    end_behavior: 'release',
    phases: [
      {
        items: [{
          price_data: {
            currency,
            product: currentProduct,
            unit_amount: item.price.unit_amount,
            recurring: { interval: item.price.recurring.interval },
          },
          quantity: 1,
        }],
        start_date: currentPhase.start_date,
        end_date: currentPhase.end_date || periodEnd,
        proration_behavior: 'none',
        metadata: subscription.metadata,
      },
      {
        items: [{ price_data: priceDataFor(target, currency, targetProduct), quantity: 1 }],
        proration_behavior: 'none',
        metadata,
      },
    ],
  })
  return { ...base, amountDue: 0, effectiveAt: currentPhase.end_date || periodEnd }
}

module.exports = {
  PlanChangeError,
  applyPlanChange,
  changeDirection,
  currentPlanOf,
  findMainSubscription,
  isCatalogSubscription,
  parsePlanId,
  planMetadata,
  previewPlanChange,
}
