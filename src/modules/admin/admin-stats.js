// Numbers shown in the admin panel, kept apart from the page so they can be tested.

// Used only when the BNR rate cannot be read (values of 24 Dec 2026).
export const FALLBACK_RATES = { usd: 5.0, eur: 5.35, date: '' }
// Cloudflare Workers Paid, needed for the server-made ZIP.
export const CLOUDFLARE_USD_PER_MONTH = 5
export const B2_USD_PER_TB = 6.95
export const B2_FREE_GB = 10

const ACTIVE = new Set(['active', 'trialing'])
const isActive = (sub) => ACTIVE.has(String(sub?.status || '').toLowerCase())

/** 'free' | 'start' | 'plus' | 'pro' | 'nelimitat' from any stored plan name ('nelimitat' = Studio). */
export function planKey(plan) {
  const raw = String(plan || '').trim().toLowerCase()
  if (['studio', 'unlimited', 'nelimitat'].includes(raw)) return 'nelimitat'
  if (['esential', 'esențial', 'starter', 'start'].includes(raw)) return 'start'
  return raw === 'plus' || raw === 'pro' ? raw : 'free'
}

/** How many of the items (users or subscriptions) are on each plan. */
export function countPlans(items = []) {
  const counts = { free: 0, start: 0, plus: 0, pro: 0, nelimitat: 0 }
  items.forEach((item) => { counts[planKey(item?.plan)] += 1 })
  return counts
}

export function activeSubscriptions(subscriptions = []) {
  return subscriptions.filter((sub) => isActive(sub) && planKey(sub.plan) !== 'free')
}

/** Plan given by hand in the panel, without a running subscription. */
export function countManualPlans(users = [], subscriptions = []) {
  const paying = new Set(activeSubscriptions(subscriptions).map((sub) => sub.uid))
  return users.filter((user) => planKey(user?.plan) !== 'free' && !paying.has(user.uid)).length
}

const FALLBACK_MONTHLY_LEI = { start: 29, plus: 69, pro: 59, nelimitat: 99 }

/** Monthly income in lei per plan; EUR subscriptions are converted. */
export function monthlyIncome(subscriptions = [], rates = FALLBACK_RATES) {
  const income = { start: 0, plus: 0, pro: 0, nelimitat: 0, total: 0 }
  activeSubscriptions(subscriptions).forEach((sub) => {
    const plan = planKey(sub.plan)
    const minor = Number(sub.unitAmount)
    let lei = FALLBACK_MONTHLY_LEI[plan]
    if (Number.isFinite(minor) && minor >= 0) {
      lei = minor / 100
      if (String(sub.currency || '').toLowerCase() === 'eur') lei *= rates.eur
      if (sub.interval === 'year') lei /= 12
    }
    income[plan] += lei
    income.total += lei
  })
  return income
}

/** Monthly infrastructure cost: storage over the free part, plus Cloudflare. */
export function monthlyCosts(storageBytes, rates = FALLBACK_RATES) {
  const storageGb = Math.max(0, Number(storageBytes) || 0) / (1024 ** 3)
  const billableGb = Math.max(0, storageGb - B2_FREE_GB)
  const storageUsd = billableGb * (B2_USD_PER_TB / 1000)
  const totalUsd = storageUsd + CLOUDFLARE_USD_PER_MONTH
  return { storageGb, billableGb, storageUsd, totalUsd, totalLei: totalUsd * rates.usd }
}

/**
 * Photos per photographer. The nightly storage check gives the real number;
 * galleries made since then use the count saved on the gallery.
 */
export function photosByOwner(galleries = [], galleryStorage = null) {
  const totals = {}
  galleries.forEach((gallery) => {
    if (gallery.status === 'trash') return
    const photos = galleryStorage?.[gallery.id]?.photos ?? gallery.poze
    totals[gallery.userId] = (totals[gallery.userId] || 0) + Number(photos || 0)
  })
  return totals
}

const PLAN_LABELS = { free: 'Free', start: 'Start', plus: 'Plus (vechi)', pro: 'Pro', nelimitat: 'Studio' }
const PLAN_RANK = ['free', 'start', 'plus', 'pro', 'nelimitat']

/** The plan in use: the highest of the one given by hand and the paid one. */
export function effectivePlan(manualPlan, paidPlan) {
  const rank = (plan) => PLAN_RANK.indexOf(planKey(plan))
  return rank(manualPlan) > rank(paidPlan) ? manualPlan : (paidPlan || 'Free')
}

const STALE_CHECK_HOURS = 48

/** Whole days since the nightly storage check, or null while it is recent. */
export function staleStorageCheckDays(generatedAt, now = Date.now()) {
  const date = generatedAt?.toDate?.() || (generatedAt ? new Date(generatedAt) : null)
  const time = date ? date.getTime() : NaN
  if (!Number.isFinite(time)) return null
  const hours = (now - time) / 3600000
  return hours > STALE_CHECK_HOURS ? Math.floor(hours / 24) : null
}

/** One line of the admin history, in Romanian. */
export function describeAdminAction({ action, detail, targetEmail, targetUid } = {}) {
  const who = targetEmail || `cont șters (${String(targetUid || '').slice(0, 8)})`
  if (action === 'plan') return detail ? `Plan manual ${PLAN_LABELS[planKey(detail)]}: ${who}` : `Plan manual scos: ${who}`
  if (action === 'role') return detail === 'admin' ? `Promovat la admin: ${who}` : `Rol de admin revocat: ${who}`
  if (action === 'status') return detail === 'suspended' ? `Suspendat: ${who}` : `Reactivat: ${who}`
  if (action === 'delete') return `Cont șters definitiv: ${String(targetUid || '').slice(0, 8)}`
  return `Modificare: ${who}`
}
