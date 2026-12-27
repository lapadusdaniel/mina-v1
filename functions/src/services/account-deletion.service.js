'use strict'

// "Șterge contul" (Cont → Securitate). Deleting the login alone left galleries,
// photos in B2, profile data and a running Stripe subscription behind. This runs
// on the server, in an order that never leaves the photographer paying for an
// account that no longer exists:
//   1. cancel every live Stripe subscription (stop here if Stripe fails);
//   2. leave a minimal note (uid + Stripe customer) so late Stripe webhooks are ignored;
//   3. delete galleries: photos in B2, then their Firestore data; galleries left
//      when time runs short go to Trash, already expired, so the nightly purge removes them;
//   4. delete the photographer's own documents;
//   5. delete the login last, so a failed run can simply be retried.
// Invoices stay in Stripe and SmartBill (legal accounting records).

const RECENT_LOGIN_MAX_AGE_MS = 10 * 60 * 1000
const GALLERY_TIME_BUDGET_MS = 6 * 60 * 1000
const LIVE_SUBSCRIPTION_STATUSES = new Set(['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused'])
// Expired long ago, so the nightly purge (30 days in Trash) takes it on its next run.
const PURGE_NOW_DELETED_AT = '2000-01-01T00:00:00.000Z'

class AccountDeletionError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

function isRecentLogin(authTimeSeconds, nowMs, maxAgeMs = RECENT_LOGIN_MAX_AGE_MS) {
  const authMs = Number(authTimeSeconds) * 1000
  if (!Number.isFinite(authMs) || authMs <= 0) return false
  return nowMs - authMs <= maxAgeMs
}

function subscriptionsToCancel(subscriptions = []) {
  return subscriptions
    .filter((sub) => LIVE_SUBSCRIPTION_STATUSES.has(String(sub?.status || '').toLowerCase()))
    .map((sub) => sub.id)
    .filter(Boolean)
}

/** Firestore paths that belong to one gallery. `recursive` ones have subcollections. */
function galleryPaths(gallery) {
  const id = gallery.id
  const slug = String(gallery.slug || '').trim().toLowerCase()
  return {
    b2Prefix: `galerii/${id}/`,
    recursive: [`galerii/${id}`, `gallerySelections/${id}`, `galleryReviews/${id}`],
    plain: [`galleryPrivate/${id}`, `gallerySecrets/${id}`, ...(slug ? [`slugs/${slug}`] : [])],
  }
}

/** Firestore paths that belong to the photographer (not to a gallery). */
function accountPaths(uid, { siteSlug = '' } = {}) {
  const slug = String(siteSlug || '').trim().toLowerCase()
  return {
    recursive: [`users/${uid}`, `customers/${uid}`],
    plain: [
      `profiles/${uid}`,
      `photographerSites/${uid}`,
      `subscriptions/${uid}`,
      `adminOverrides/${uid}`,
      `setariFotografi/${uid}`,
      ...(slug ? [`siteSlugs/${slug}`] : []),
    ],
  }
}

/**
 * @param {object} deps
 * @param {FirebaseFirestore.Firestore} deps.db
 * @param {import('stripe').Stripe|null} deps.stripe
 * @param {string} deps.stripeCustomerId
 * @param {(prefix:string)=>Promise<any>} deps.deleteB2Prefix
 * @param {(uid:string)=>Promise<void>} deps.deleteAuthUser
 * @param {()=>number} [deps.now]
 * @param {(key:string)=>any} deps.serverTimestamp
 */
async function deleteAccount({ uid, db, stripe, stripeCustomerId, deleteB2Prefix, deleteAuthUser, serverTimestamp, now = Date.now, logger = console }) {
  if (!uid) throw new AccountDeletionError('unauthenticated', 'Missing uid')
  const startedAt = now()
  const summary = { cancelledSubscriptions: [], galleriesDeleted: 0, galleriesQueued: 0, documentsDeleted: 0 }

  // 1) Stripe first: if this fails, nothing else is touched.
  if (stripeCustomerId) {
    if (!stripe) throw new AccountDeletionError('stripe-unavailable', 'Stripe is not configured')
    const list = await stripe.subscriptions.list({ customer: stripeCustomerId, status: 'all', limit: 100 })
    for (const subscriptionId of subscriptionsToCancel(list?.data || [])) {
      await stripe.subscriptions.cancel(subscriptionId, { prorate: false, invoice_now: false })
      summary.cancelledSubscriptions.push(subscriptionId)
    }
  }

  // 2) Minimal note so Stripe webhooks arriving after the deletion are acknowledged, not retried.
  await db.collection('deletedAccounts').doc(uid).set({
    uid,
    stripeCustomerId: stripeCustomerId || null,
    deletedAt: serverTimestamp(),
  })

  // 3) Galleries (including those already in Trash).
  const gallerySnap = await db.collection('galerii').where('userId', '==', uid).get()
  for (const docSnap of gallerySnap.docs) {
    const gallery = { id: docSnap.id, ...(docSnap.data() || {}) }
    if (now() - startedAt > GALLERY_TIME_BUDGET_MS) {
      await docSnap.ref.set({ status: 'trash', statusActiv: false, deletedAt: PURGE_NOW_DELETED_AT, ownerDeleted: true }, { merge: true })
      summary.galleriesQueued += 1
      continue
    }
    const paths = galleryPaths(gallery)
    await deleteB2Prefix(paths.b2Prefix)
    for (const path of paths.recursive) await db.recursiveDelete(db.doc(path))
    for (const path of paths.plain) await db.doc(path).delete()
    summary.galleriesDeleted += 1
  }

  // 4) The photographer's own data.
  const siteSnap = await db.doc(`photographerSites/${uid}`).get()
  const account = accountPaths(uid, { siteSlug: siteSnap.exists ? siteSnap.data()?.slug : '' })
  for (const path of account.recursive) await db.recursiveDelete(db.doc(path))
  for (const path of account.plain) await db.doc(path).delete()
  summary.documentsDeleted += account.recursive.length + account.plain.length

  const contactSnap = await db.collection('contactMessages').where('photographerUid', '==', uid).get()
  for (const docSnap of contactSnap.docs) await docSnap.ref.delete()
  summary.documentsDeleted += contactSnap.size

  // The admin history stays, without the email of the deleted account.
  const actionsSnap = await db.collection('adminActions').where('targetUid', '==', uid).get()
  for (const docSnap of actionsSnap.docs) await docSnap.ref.set({ targetEmail: '' }, { merge: true })

  // 5) Login last.
  await deleteAuthUser(uid)
  logger.info?.('account deleted', { uid, ...summary })
  return summary
}

module.exports = {
  AccountDeletionError,
  PURGE_NOW_DELETED_AT,
  RECENT_LOGIN_MAX_AGE_MS,
  accountPaths,
  deleteAccount,
  galleryPaths,
  isRecentLogin,
  subscriptionsToCancel,
}
