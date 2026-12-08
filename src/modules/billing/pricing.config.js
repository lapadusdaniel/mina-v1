export const FOUNDER_OFFER = Object.freeze({
  endsAt: '2026-09-30T20:59:59.999Z',
  endsAtLabel: '30 septembrie 2026',
})

const PUBLIC_ENV = import.meta.env || {}

export const FOUNDER_STRIPE_PRICES = Object.freeze({
  esential_monthly: (PUBLIC_ENV.VITE_STRIPE_PRICE_ESENTIAL_MONTHLY || '').trim(),
  esential_yearly: (PUBLIC_ENV.VITE_STRIPE_PRICE_ESENTIAL_YEARLY || '').trim(),
  plus_monthly: (PUBLIC_ENV.VITE_STRIPE_PRICE_PLUS_MONTHLY || '').trim(),
  plus_yearly: (PUBLIC_ENV.VITE_STRIPE_PRICE_PLUS_YEARLY || '').trim(),
  pro_monthly: (PUBLIC_ENV.VITE_STRIPE_PRICE_PRO_MONTHLY || '').trim(),
  pro_yearly: (PUBLIC_ENV.VITE_STRIPE_PRICE_PRO_YEARLY || '').trim(),
  studio_monthly: (PUBLIC_ENV.VITE_STRIPE_PRICE_STUDIO_MONTHLY || '').trim(),
  studio_yearly: (PUBLIC_ENV.VITE_STRIPE_PRICE_STUDIO_YEARLY || '').trim(),
})

export const REGULAR_STRIPE_PRICES = Object.freeze({
  esential_monthly: (PUBLIC_ENV.VITE_STRIPE_PRICE_ESENTIAL_REGULAR_MONTHLY || '').trim(),
  esential_yearly: (PUBLIC_ENV.VITE_STRIPE_PRICE_ESENTIAL_REGULAR_YEARLY || '').trim(),
  plus_monthly: (PUBLIC_ENV.VITE_STRIPE_PRICE_PLUS_REGULAR_MONTHLY || '').trim(),
  plus_yearly: (PUBLIC_ENV.VITE_STRIPE_PRICE_PLUS_REGULAR_YEARLY || '').trim(),
  pro_monthly: (PUBLIC_ENV.VITE_STRIPE_PRICE_PRO_REGULAR_MONTHLY || '').trim(),
  pro_yearly: (PUBLIC_ENV.VITE_STRIPE_PRICE_PRO_REGULAR_YEARLY || '').trim(),
  studio_monthly: (PUBLIC_ENV.VITE_STRIPE_PRICE_STUDIO_REGULAR_MONTHLY || '').trim(),
  studio_yearly: (PUBLIC_ENV.VITE_STRIPE_PRICE_STUDIO_REGULAR_YEARLY || '').trim(),
})

// Plans sold from December 2026. Prices are defined here and sent to Stripe
// inline at checkout (functions/src/services/plan-catalog.service.js holds the
// same amounts in bani; a unit test keeps them in sync).
// `internalPlan` is the plan name the Worker, webhook and quota code use.
// RON amounts (bani). Kept as the default export shape for existing callers.
export const PLAN_CATALOG_AMOUNTS = Object.freeze({
  start: Object.freeze({ monthly: 1900, yearly: 19000 }),
  nelimitat: Object.freeze({ monthly: 4500, yearly: 44000 }),
})

// Amounts per checkout currency, in minor units (bani / cents).
export const PLAN_CATALOG_AMOUNTS_BY_CURRENCY = Object.freeze({
  RON: PLAN_CATALOG_AMOUNTS,
  EUR: Object.freeze({
    start: Object.freeze({ monthly: 500, yearly: 4900 }),
    nelimitat: Object.freeze({ monthly: 1200, yearly: 9900 }),
  }),
})

export function formatPlanAmount(minorUnits, currency = 'RON') {
  const major = Number(minorUnits || 0) / 100
  const rounded = Number.isInteger(major) ? String(major) : major.toFixed(2)
  return currency === 'EUR' ? `€${rounded}` : `${rounded} lei`
}

// English copy for the public plans; the Romanian copy lives on each plan.
const PLAN_TEXT_EN = Object.freeze({
  free: {
    name: 'Free', storage: '15 GB',
    features: ['15 GB storage', '3 active galleries', 'Password-protected galleries', 'ZIP downloads for clients'],
    desc: 'To get started, no card needed.', cta: 'Start free',
  },
  start: {
    name: 'Start', storage: '300 GB',
    features: ['300 GB storage', 'Unlimited galleries', 'Password-protected galleries', 'ZIP downloads for clients'],
    desc: 'For photographers who deliver every week.', cta: 'Choose Start',
  },
  nelimitat: {
    name: 'Unlimited', storage: 'Unlimited', storageLabel: 'Unlimited JPEG and PNG storage · fair use',
    features: ['Unlimited JPEG and PNG storage', 'Unlimited galleries', 'Password-protected galleries', 'ZIP downloads for clients'],
    desc: 'The whole season, without counting gigabytes.', cta: 'Choose Unlimited',
  },
})

/** Plan with its name, features and buttons in the visitor's language. */
export function localizePlan(plan, lang = 'ro') {
  if (lang !== 'en' || !PLAN_TEXT_EN[plan?.key]) return plan
  return { ...plan, ...PLAN_TEXT_EN[plan.key] }
}

export const GALLERY_STORAGE_RULES = Object.freeze({
  defaultMonths: 3,
  maxMonths: 12,
  trashRetentionDays: 30,
})

export const PRICING_PLANS = Object.freeze([
  {
    key: 'free',
    internalPlan: 'Free',
    name: 'Free',
    storage: '15 GB',
    monthly: { founder: '0 lei', regular: '0 lei', founderEquiv: null, regularEquiv: null },
    yearly: { founder: '0 lei', regular: '0 lei', founderEquiv: null, regularEquiv: null },
    features: ['15 GB stocare', '3 galerii active', 'Galerii cu parolă', 'Descărcare ZIP pentru clienți'],
    lockedFeatures: [],
    desc: 'Pentru început, fără card.',
    cta: 'Începe gratuit',
    featured: false,
  },
  {
    key: 'start',
    internalPlan: 'Esential',
    name: 'Start',
    storage: '300 GB',
    monthly: { founder: '19 lei', regular: '19 lei', founderEquiv: null, regularEquiv: null },
    yearly: { founder: '190 lei', regular: '190 lei', founderEquiv: 'aprox. 16 lei/lună', regularEquiv: 'aprox. 16 lei/lună' },
    features: ['300 GB stocare', 'Galerii nelimitate', 'Galerii cu parolă', 'Descărcare ZIP pentru clienți'],
    lockedFeatures: [],
    desc: 'Pentru fotograful care livrează constant.',
    cta: 'Alege Start',
    featured: false,
  },
  {
    key: 'nelimitat',
    internalPlan: 'Studio',
    name: 'Nelimitat',
    storage: 'Nelimitat',
    storageLabel: 'Stocare nelimitată JPEG și PNG · fair use',
    monthly: { founder: '45 lei', regular: '45 lei', founderEquiv: null, regularEquiv: null },
    yearly: { founder: '440 lei', regular: '440 lei', founderEquiv: 'aprox. 37 lei/lună', regularEquiv: 'aprox. 37 lei/lună' },
    features: ['Stocare nelimitată JPEG și PNG', 'Galerii nelimitate', 'Galerii cu parolă', 'Descărcare ZIP pentru clienți'],
    lockedFeatures: [],
    desc: 'Tot sezonul, fără să numeri gigaocteții.',
    cta: 'Alege Nelimitat',
    featured: true,
  },
])

export function isFounderOfferActive(now = new Date()) {
  const timestamp = now instanceof Date ? now.getTime() : new Date(now).getTime()
  return Number.isFinite(timestamp) && timestamp <= Date.parse(FOUNDER_OFFER.endsAt)
}

export function getPlanPrice(plan, billingCycle = 'monthly', options = {}) {
  const cycle = billingCycle === 'yearly' ? 'yearly' : 'monthly'
  const currency = options?.currency === 'EUR' ? 'EUR' : 'RON'
  // Catalog plans in euro are computed from the amounts, so site and checkout match.
  if (currency === 'EUR') {
    const amounts = PLAN_CATALOG_AMOUNTS_BY_CURRENCY.EUR[plan?.key]
    if (plan?.key === 'free' || amounts) {
      const amount = amounts ? amounts[cycle] : 0
      return {
        display: formatPlanAmount(amount, 'EUR'),
        standardDisplay: null,
        equiv: amounts && cycle === 'yearly' ? `≈ ${formatPlanAmount(Math.round(amounts.yearly / 12), 'EUR')}/month` : null,
        planId: plan?.key === 'free' ? null : `${plan.key}_${cycle}`,
        founderActive: false,
        currency,
      }
    }
  }
  const pricing = plan?.[cycle] || {}
  const hasEligibilityOverride = typeof options?.founderEligible === 'boolean'
  const founderEligible = hasEligibilityOverride
    ? options.founderEligible
    : isFounderOfferActive(options?.now || new Date())
  const founderActive = plan?.key !== 'free' && !PLAN_CATALOG_AMOUNTS[plan?.key] && founderEligible

  return {
    display: founderActive ? pricing.founder : pricing.regular,
    standardDisplay: founderActive ? pricing.regular : null,
    equiv: founderActive ? pricing.founderEquiv : pricing.regularEquiv,
    planId: plan?.key === 'free' ? null : `${plan.key}_${cycle}`,
    founderActive,
    currency,
  }
}

const PLAN_NAME_BY_KEY = Object.freeze({
  esential: 'Esential',
  plus: 'Plus',
  pro: 'Pro',
  studio: 'Studio',
})

const PRICE_ID_TO_PLAN = new Map()
for (const [planKey, planName] of Object.entries(PLAN_NAME_BY_KEY)) {
  for (const cycle of ['monthly', 'yearly']) {
    const key = `${planKey}_${cycle}`
    const founderId = FOUNDER_STRIPE_PRICES[key]
    const regularId = REGULAR_STRIPE_PRICES[key]
    if (founderId) PRICE_ID_TO_PLAN.set(founderId, planName)
    if (regularId) PRICE_ID_TO_PLAN.set(regularId, planName)
  }
}

const FOUNDER_PRICE_ID_SET = new Set(Object.values(FOUNDER_STRIPE_PRICES).filter(Boolean))

export function resolvePlanFromConfiguredPriceId(priceId) {
  return PRICE_ID_TO_PLAN.get(String(priceId || '').trim()) || ''
}

export function isFounderPriceId(priceId) {
  return FOUNDER_PRICE_ID_SET.has(String(priceId || '').trim())
}
