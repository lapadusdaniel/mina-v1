import { collection, doc, getDoc, getDocs, onSnapshot, query, setDoc, limit as limitTo } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { auth } from '../../firebase'
import {
  FOUNDER_STRIPE_PRICES,
  REGULAR_STRIPE_PRICES,
  isFounderOfferActive,
  resolvePlanFromConfiguredPriceId,
} from './pricing.config'
import { isRomania } from './billing-details'

export const STRIPE_PRICES = {
  ...FOUNDER_STRIPE_PRICES,
  ...Object.fromEntries(
    Object.entries(REGULAR_STRIPE_PRICES).map(([key, value]) => [`${key}_regular`, value])
  ),
  addon:            (import.meta.env.VITE_STRIPE_PRICE_ADDON || 'price_1T6a5e1ax2jGrLZHbnDNHkwM').trim(),
}

export const PLAN_PRICES = {
  ESENTIAL_MONTHLY: STRIPE_PRICES.esential_monthly,
  ESENTIAL_YEARLY:  STRIPE_PRICES.esential_yearly,
  PLUS_MONTHLY:     STRIPE_PRICES.plus_monthly,
  PLUS_YEARLY:      STRIPE_PRICES.plus_yearly,
  PRO_MONTHLY:      STRIPE_PRICES.pro_monthly,
  PRO_YEARLY:       STRIPE_PRICES.pro_yearly,
  STUDIO_MONTHLY:   STRIPE_PRICES.studio_monthly,
  STUDIO_YEARLY:    STRIPE_PRICES.studio_yearly,
  ESENTIAL_REGULAR_MONTHLY: REGULAR_STRIPE_PRICES.esential_monthly,
  ESENTIAL_REGULAR_YEARLY:  REGULAR_STRIPE_PRICES.esential_yearly,
  PLUS_REGULAR_MONTHLY:     REGULAR_STRIPE_PRICES.plus_monthly,
  PLUS_REGULAR_YEARLY:      REGULAR_STRIPE_PRICES.plus_yearly,
  PRO_REGULAR_MONTHLY:      REGULAR_STRIPE_PRICES.pro_monthly,
  PRO_REGULAR_YEARLY:       REGULAR_STRIPE_PRICES.pro_yearly,
  STUDIO_REGULAR_MONTHLY:   REGULAR_STRIPE_PRICES.studio_monthly,
  STUDIO_REGULAR_YEARLY:    REGULAR_STRIPE_PRICES.studio_yearly,
  ADDON:            STRIPE_PRICES.addon,
}

export const STORAGE_LIMITS = {
  Free:    15,
  Esential: 100,
  Plus:    500,
  Pro:     500,
  Studio:  1500,
}

export const BILLING_TYPES = {
  INDIVIDUAL: 'individual',
  BUSINESS: 'business',
}

export const DEFAULT_BILLING_DETAILS = {
  type: BILLING_TYPES.INDIVIDUAL,
  name: '',
  address: '',
  city: '',
  county: '',
  country: 'România',
  cui: '',
  regCom: '',
}

const VALID_STATUSES = ['active', 'trialing']
const STUDIO_ADDON_STORAGE_BONUS_GB = 500
const PLAN_PRIORITY = {
  Free: 0,
  Esential: 1,
  Plus: 2,
  Pro: 3,
  Studio: 4,
}

function sanitizeText(value, maxLen) {
  return String(value || '').trim().slice(0, maxLen)
}

function normalizeBillingType(value) {
  const normalized = String(value || '').trim().toLowerCase()
  if (normalized === BILLING_TYPES.BUSINESS) return BILLING_TYPES.BUSINESS
  return BILLING_TYPES.INDIVIDUAL
}

function normalizeBillingDetails(raw = {}) {
  const type = normalizeBillingType(raw.type)
  const normalized = {
    type,
    name: sanitizeText(raw.name, 160),
    address: sanitizeText(raw.address, 220),
    city: sanitizeText(raw.city, 100),
    county: sanitizeText(raw.county, 100),
    country: sanitizeText(raw.country || DEFAULT_BILLING_DETAILS.country, 100),
    cui: '',
    regCom: '',
  }

  if (type === BILLING_TYPES.BUSINESS) {
    normalized.cui = sanitizeText(raw.cui, 32).toUpperCase()
    normalized.regCom = sanitizeText(raw.regCom, 64).toUpperCase()
  }

  return normalized
}

function validateBillingDetails(details) {
  if (!details.name) throw new Error('Numele pentru facturare este obligatoriu.')
  if (!details.address) throw new Error('Adresa de facturare este obligatorie.')
  if (!details.city) throw new Error('Orașul este obligatoriu.')
  if (!details.county) throw new Error('Județul este obligatoriu.')
  if (!details.country) throw new Error('Țara este obligatorie.')
  if (details.type === BILLING_TYPES.BUSINESS) {
    if (!details.cui) throw new Error('CUI este obligatoriu pentru persoane juridice.')
    if (!details.regCom && isRomania(details.country)) throw new Error('Reg. Com este obligatoriu pentru persoane juridice.')
  }
}

function priceIdToPlan(priceId) {
  if (!priceId) return 'Free'
  const configuredPlan = resolvePlanFromConfiguredPriceId(priceId)
  if (configuredPlan) return configuredPlan
  if (priceId === PLAN_PRICES.ADDON) return 'Studio'
  return 'Free'
}

function getPriceIdFromSubscription(docData) {
  if (!docData) return null
  const items = docData.items?.data ?? docData.items
  if (items && Array.isArray(items)) {
    const item = items.find((i) => i?.price?.id)
    return item?.price?.id ?? null
  }
  if (docData.price?.id) return docData.price.id
  return null
}

function toDate(value) {
  if (!value) return null
  if (value instanceof Date) return value
  if (typeof value.toDate === 'function') return value.toDate()
  if (typeof value.toMillis === 'function') return new Date(value.toMillis())
  if (typeof value === 'number') {
    const millis = value > 1e12 ? value : value * 1000
    const parsed = new Date(millis)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }
  if (typeof value === 'string') {
    const parsed = new Date(value)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }
  if (typeof value === 'object' && value) {
    if (typeof value.seconds === 'number') return new Date(value.seconds * 1000)
    if (typeof value._seconds === 'number') return new Date(value._seconds * 1000)
  }
  return null
}

function toStripeStatus(raw) {
  if (!raw) return ''
  return String(raw).trim().toLowerCase()
}

function normalizeSubscription(docSnap) {
  const data = docSnap.data() || {}
  const priceId = getPriceIdFromSubscription(data)
  // Plans bought with inline prices carry the plan in metadata, not in a known price ID.
  const metadataPlan = normalizePlanName(data.metadata?.plan || data.metadata?.planName)
  return {
    id: docSnap.id,
    status: toStripeStatus(data.status),
    plan: metadataPlan !== 'Free' ? metadataPlan : priceIdToPlan(priceId),
    priceId,
    // Start / Pro / Studio subscriptions (prices in code) can change plan from Mina.
    planId: sanitizeText(data.metadata?.planId, 40).toLowerCase(),
    catalog: data.metadata?.pricingVersion === 'catalog-2026-12',
    currency: String(data.metadata?.currency || '').toLowerCase(),
    cancelAtPeriodEnd: Boolean(data.cancel_at_period_end ?? data.cancelAtPeriodEnd),
    createdAt: toDate(data.created ?? data.createdAt),
    currentPeriodEnd: toDate(data.current_period_end ?? data.currentPeriodEnd),
  }
}

function normalizeCheckoutSession(docSnap) {
  const data = docSnap.data() || {}
  const priceId = typeof data.price === 'string' ? data.price : null
  const amountRaw = data.amount_total ?? data.amountTotal ?? data.amount_subtotal ?? data.amountSubtotal
  const amountTotal = Number.isFinite(Number(amountRaw)) ? Number(amountRaw) : null
  const statusRaw = data.payment_status ?? data.paymentStatus ?? data.status

  return {
    id: docSnap.id,
    status: toStripeStatus(statusRaw || (data.error ? 'error' : 'created')),
    plan: priceIdToPlan(priceId),
    priceId,
    amountTotal,
    currency: String(data.currency || 'ron').toLowerCase(),
    createdAt: toDate(data.createdAt ?? data.created),
    hasError: Boolean(data.error),
    source: 'checkout_session',
  }
}

function sortByDateDesc(items, field) {
  return [...items].sort((a, b) => {
    const da = a?.[field] instanceof Date ? a[field].getTime() : 0
    const db = b?.[field] instanceof Date ? b[field].getTime() : 0
    return db - da
  })
}

function normalizeSubscriptionAsPayment(sub) {
  return {
    id: `subscription:${sub.id}`,
    status: sub.status || 'active',
    plan: sub.plan,
    priceId: sub.priceId || null,
    amountTotal: null,
    currency: 'ron',
    createdAt: sub.createdAt || sub.currentPeriodEnd || null,
    hasError: false,
    source: 'subscription',
  }
}

function normalizeInvoice(docSnap) {
  const data = docSnap.data() || {}
  const amountRaw = data.amount
  const amount = Number.isFinite(Number(amountRaw)) ? Number(amountRaw) : null
  const currency = sanitizeText(data.currency || 'RON', 8).toUpperCase()

  return {
    id: docSnap.id,
    series: sanitizeText(data.series, 32),
    number: sanitizeText(data.number, 32) || docSnap.id,
    amount,
    currency: currency || 'RON',
    url: sanitizeText(data.url, 1000),
    status: toStripeStatus(data.status || ''),
    createdAt: toDate(data.createdAt ?? data.updatedAt),
  }
}

function normalizePlanName(value) {
  const raw = String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
  if (raw === 'studio' || raw === 'unlimited' || raw === 'nelimitat') return 'Studio'
  if (raw === 'pro') return 'Pro'
  if (raw === 'plus') return 'Plus'
  if (raw === 'esential' || raw === 'starter' || raw === 'start') return 'Esential'
  return 'Free'
}

function getEffectiveStorageLimit(plan, addonActive = false) {
  const normalizedPlan = normalizePlanName(plan)
  const baseLimit = STORAGE_LIMITS[normalizedPlan] ?? STORAGE_LIMITS.Free
  if (normalizedPlan === 'Studio' && addonActive) {
    return baseLimit + STUDIO_ADDON_STORAGE_BONUS_GB
  }
  return baseLimit
}

function resolvePlanFromSubscriptions(subscriptions = []) {
  return subscriptions.reduce((currentPlan, subscription) => {
    const status = toStripeStatus(subscription?.status)
    if (!VALID_STATUSES.includes(status)) return currentPlan

    const derivedPlan = normalizePlanName(
      subscription?.plan
      ?? priceIdToPlan(subscription?.priceId ?? getPriceIdFromSubscription(subscription))
    )

    return (PLAN_PRIORITY[derivedPlan] || 0) > (PLAN_PRIORITY[currentPlan] || 0)
      ? derivedPlan
      : currentPlan
  }, 'Free')
}

// The highest of the manual and the paid plan applies: a plan given by hand
// never takes away what the photographer pays for.
export function resolveDisplayedPlan({ overridePlan, subscriptions = [] } = {}) {
  const paidPlan = resolvePlanFromSubscriptions(subscriptions)
  const manualPlan = normalizePlanName(overridePlan)
  return PLAN_PRIORITY[manualPlan] > PLAN_PRIORITY[paidPlan] ? manualPlan : paidPlan
}

function getAddonCheckoutFunctionUrl() {
  const explicit = String(import.meta.env.VITE_CREATE_ADDON_CHECKOUT_URL || '').trim()
  if (explicit) return explicit
  const projectId = String(import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim()
  if (!projectId) return ''
  return 'https://us-central1-' + projectId + '.cloudfunctions.net/createAddonCheckoutSession'
}

export function createBillingModule({ db, functions }) {
  const createCheckoutSessionCallable =
    functions ? httpsCallable(functions, 'createCheckoutSession') : null
  const createPortalLinkCallable =
    functions ? httpsCallable(functions, 'ext-firestore-stripe-payments-createPortalLink') : null
  const downloadInvoicePdfCallable =
    functions ? httpsCallable(functions, 'downloadInvoicePdf') : null
  const changeSubscriptionPlanCallable =
    functions ? httpsCallable(functions, 'changeSubscriptionPlan') : null

  return {
    db,

    async startCheckout({
      uid,
      planId,
      successUrl,
      cancelUrl,
      allowPromotionCodes = false,
      termsAccepted = false,
      currency = 'RON',
    }) {
      if (!uid) throw new Error('billing.startCheckout: uid este obligatoriu')
      if (!planId || planId === 'free') return null

      const catalogPlanIds = new Set([
        'start_monthly', 'start_yearly',
        'pro_monthly', 'pro_yearly',
        'studio_monthly', 'studio_yearly',
      ])
      const legacyPlanIds = new Set([
        'esential_monthly', 'esential_yearly',
        'plus_monthly', 'plus_yearly',
        'pro_monthly', 'pro_yearly',
        'studio_monthly', 'studio_yearly',
      ])
      const isCatalogPlan = catalogPlanIds.has(planId)
      if (!isCatalogPlan && !legacyPlanIds.has(planId)) {
        throw new Error(`Plan invalid pentru checkout: "${planId}".`)
      }

      // Catalog plans are priced on the server; legacy plans still need a Stripe price ID.
      const configuredPrice = isCatalogPlan
        ? planId
        : isFounderOfferActive()
          ? FOUNDER_STRIPE_PRICES[planId]
          : REGULAR_STRIPE_PRICES[planId]
      if (!configuredPrice) {
        throw new Error(
          `Config Stripe lipsa pentru planul "${planId}". ` +
          'Verifică Price ID-urile Fondator și Standard, apoi fă rebuild și deploy.'
        )
      }
      if (!createCheckoutSessionCallable) {
        throw new Error('Checkout indisponibil: Firebase Functions nu este configurat.')
      }

      const result = await createCheckoutSessionCallable({
        planId,
        successUrl,
        cancelUrl,
        allowPromotionCodes,
        termsAccepted,
        currency: String(currency || 'RON').toLowerCase() === 'eur' ? 'eur' : 'ron',
      })

      const url = String(result?.data?.url || '').trim()
      if (!url) {
        throw new Error('Checkout indisponibil: serverul nu a returnat URL-ul Stripe.')
      }

      return url
    },

    async startAddonCheckout({
      uid,
      successUrl,
      cancelUrl,
    }) {
      if (!uid) throw new Error('billing.startAddonCheckout: uid este obligatoriu')

      const price = STRIPE_PRICES.addon
      if (!price) {
        throw new Error(
          'Config Stripe lipsă pentru add-on. ' +
          'Setează în .env: VITE_STRIPE_PRICE_ADDON, apoi rebuild + deploy.'
        )
      }

      const endpoint = getAddonCheckoutFunctionUrl()
      if (!endpoint) {
        throw new Error('Checkout add-on indisponibil: URL-ul funcției nu este configurat.')
      }

      const user = auth?.currentUser
      if (!user) {
        throw new Error('Trebuie să fii autentificat pentru activarea add-on-ului.')
      }

      const idToken = await user.getIdToken()
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify({
          uid,
          priceId: price,
          successUrl,
          cancelUrl,
        }),
      })

      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        const serverMessage = String(payload?.error || '').trim()
        throw new Error(serverMessage || ('Checkout add-on indisponibil (' + response.status + ').'))
      }

      const url = String(payload?.url || '').trim()
      if (!url) {
        throw new Error('Checkout add-on indisponibil: serverul nu a returnat URL-ul Stripe.')
      }

      return url
    },

    watchUserPlan(uid, onChange) {
      if (!uid) {
        onChange({
          plan: 'Free',
          addonActive: false,
          storageLimit: getEffectiveStorageLimit('Free', false),
        })
        return () => {}
      }

      let overridePlan = null
      let subscriptions = []
      let currentPlan = 'Free'
      let currentAddonActive = false

      const emitChange = () => {
        onChange({
          plan: currentPlan,
          addonActive: currentAddonActive,
          storageLimit: getEffectiveStorageLimit(currentPlan, currentAddonActive),
        })
      }

      const unsubUser = onSnapshot(doc(db, 'users', uid), (userSnap) => {
        const userData = userSnap.exists() ? (userSnap.data() || {}) : {}
        currentAddonActive = Boolean(userData.addonActive)
        emitChange()
      })

      const updatePlan = () => {
        currentPlan = resolveDisplayedPlan({ overridePlan, subscriptions })
        emitChange()
      }

      const unsubOverride = onSnapshot(doc(db, 'adminOverrides', uid), (overrideSnap) => {
        overridePlan = overrideSnap.exists() ? overrideSnap.data().plan || null : null
        updatePlan()
      })

      const unsubStripe = onSnapshot(collection(db, 'customers', uid, 'subscriptions'), (snapshot) => {
        subscriptions = snapshot.docs.map(normalizeSubscription)
        updatePlan()
      })

      return () => {
        if (unsubUser) unsubUser()
        if (unsubOverride) unsubOverride()
        if (unsubStripe) unsubStripe()
      }
    },

    async getBillingOverview(uid) {
      if (!uid) throw new Error('billing.getBillingOverview: uid este obligatoriu')

      const [userSnap, overrideSnap, subsSnap, sessionsSnap] = await Promise.all([
        getDoc(doc(db, 'users', uid)),
        getDoc(doc(db, 'adminOverrides', uid)),
        getDocs(collection(db, 'customers', uid, 'subscriptions')),
        getDocs(collection(db, 'customers', uid, 'checkout_sessions')),
      ])

      const subscriptions = sortByDateDesc(
        subsSnap.docs.map(normalizeSubscription),
        'createdAt'
      )

      const checkoutSessions = sortByDateDesc(
        sessionsSnap.docs.map(normalizeCheckoutSession),
        'createdAt'
      )

      const paidStatuses = new Set([
        'paid',
        'complete',
        'succeeded',
        'no_payment_required',
      ])
      const paymentsFromSessions = checkoutSessions.filter((session) =>
        paidStatuses.has(session.status) ||
        (session.amountTotal !== null && session.amountTotal >= 0 && !session.hasError && session.status !== 'created')
      )

      const activeSubscription =
        subscriptions.find((sub) => VALID_STATUSES.includes(sub.status) && sub.priceId !== PLAN_PRICES.ADDON) || null

      const activeAddonSubscription =
        subscriptions.find((sub) =>
          VALID_STATUSES.includes(sub.status) && sub.priceId && sub.priceId === PLAN_PRICES.ADDON
        ) || null

      const userData = userSnap.exists() ? (userSnap.data() || {}) : {}
      const addonActive = Boolean(userData.addonActive)
      const addonPriceId = sanitizeText(userData.addonPriceId || PLAN_PRICES.ADDON, 120) || PLAN_PRICES.ADDON
      const overridePlan = overrideSnap.exists() ? overrideSnap.data()?.plan : null
      const resolvedPlan = resolveDisplayedPlan({
        overridePlan,
        subscriptions,
      })
      const effectiveStorageLimit = getEffectiveStorageLimit(resolvedPlan, addonActive)

      const subscriptionFallback = subscriptions
        .filter((sub) => VALID_STATUSES.includes(sub.status) || sub.status === 'canceled')
        .map(normalizeSubscriptionAsPayment)

      const payments =
        paymentsFromSessions.length > 0
          ? paymentsFromSessions
          : subscriptionFallback

      return {
        // Only when the manual plan is the one in use.
        overridePlan: resolvedPlan !== resolveDisplayedPlan({ subscriptions }) ? resolvedPlan : null,
        addonActive,
        addonPriceId: addonPriceId || null,
        activeAddonSubscription,
        addonSubscriptionId: sanitizeText(userData.addonSubscriptionId, 160) || null,
        effectiveStorageLimit,
        activeSubscription,
        // A downgrade waiting for the end of the paid period: { planId, effectiveAt (ms) }.
        pendingPlanChange: userData.pendingPlanChange && Number(userData.pendingPlanChange.effectiveAt) > Date.now()
          ? { planId: sanitizeText(userData.pendingPlanChange.planId, 40), effectiveAt: Number(userData.pendingPlanChange.effectiveAt) }
          : null,
        subscriptions: subscriptions.slice(0, 12),
        payments: payments.slice(0, 20),
        checkoutSessions: checkoutSessions.slice(0, 20),
      }
    },

    // Plan change on an active Start / Pro / Studio subscription.
    // preview: true only returns what it would cost.
    async changePlan({ planId, preview = false }) {
      if (!changeSubscriptionPlanCallable) throw new Error('Firebase Functions indisponibil')
      const response = await changeSubscriptionPlanCallable({ planId, preview })
      return response?.data || null
    },

    async getInvoices(uid, { limit = 50 } = {}) {
      if (!uid) throw new Error('billing.getInvoices: uid este obligatoriu')
      const safeLimit = Number.isFinite(Number(limit))
        ? Math.min(100, Math.max(1, Number(limit)))
        : 50

      const invoicesQuery = query(
        collection(db, 'users', uid, 'invoices'),
        limitTo(safeLimit)
      )

      const snap = await getDocs(invoicesQuery)
      return sortByDateDesc(
        snap.docs.map(normalizeInvoice),
        'createdAt'
      )
    },

    async downloadInvoicePdf({ invoiceId }) {
      if (!invoiceId) {
        throw new Error('billing.downloadInvoicePdf: invoiceId este obligatoriu')
      }
      if (!downloadInvoicePdfCallable) {
        throw new Error('Descărcarea PDF nu este disponibilă: Firebase Functions nu este configurat.')
      }

      const response = await downloadInvoicePdfCallable({ invoiceId })
      const payload = response?.data || {}
      const pdfBase64 = String(payload.pdfBase64 || '').trim()
      const filename = sanitizeText(payload.filename || `factura-${invoiceId}.pdf`, 220)
      const contentType = sanitizeText(payload.contentType || 'application/pdf', 120) || 'application/pdf'

      if (!pdfBase64) {
        throw new Error('Nu am primit conținutul PDF de la server.')
      }

      return {
        pdfBase64,
        filename: filename || `factura-${invoiceId}.pdf`,
        contentType,
      }
    },

    async createPortalLink({ returnUrl, flowData, locale = 'auto', configuration } = {}) {
      if (!createPortalLinkCallable) {
        throw new Error('Billing portal indisponibil: Firebase Functions nu este configurat.')
      }
      const requestPayload = {
        returnUrl: returnUrl || '',
      }
      if (locale) requestPayload.locale = locale
      if (configuration) requestPayload.configuration = configuration
      if (flowData) requestPayload.flow_data = flowData

      const result = await createPortalLinkCallable(requestPayload)
      const responsePayload = result?.data
      if (typeof responsePayload === 'string' && responsePayload.startsWith('http')) return responsePayload
      const url = responsePayload?.url || responsePayload?.portalLink || responsePayload?.link || ''
      if (!url) {
        throw new Error('Nu am primit URL-ul de Stripe Customer Portal.')
      }
      return url
    },

    async getCurrentPlan() {
      throw new Error('billing.getCurrentPlan nu este implementat inca')
    },

    async getBillingDetails(uid) {
      if (!uid) throw new Error('billing.getBillingDetails: uid este obligatoriu')
      const userSnap = await getDoc(doc(db, 'users', uid))
      if (!userSnap.exists()) return { ...DEFAULT_BILLING_DETAILS }
      const raw = userSnap.data()?.billingDetails || {}
      return {
        ...DEFAULT_BILLING_DETAILS,
        ...normalizeBillingDetails(raw),
      }
    },

    async saveBillingDetails(uid, details) {
      if (!uid) throw new Error('billing.saveBillingDetails: uid este obligatoriu')
      const normalized = normalizeBillingDetails(details)
      validateBillingDetails(normalized)

      await setDoc(
        doc(db, 'users', uid),
        {
          billingDetails: normalized,
          updatedAt: new Date(),
        },
        { merge: true }
      )

      return normalized
    },
  }
}
