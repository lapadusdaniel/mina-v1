'use strict'

// Admin → Utilizatori: "Suspendă" and "Șterge cont". The panel used to change
// only the profile document, so a "suspended" photographer could still work and
// a "deleted" one kept the login, galleries, photos and subscription.

class AdminAccountError extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

const isAdminProfile = (data) => data?.isAdmin === true || String(data?.role || '').trim().toLowerCase() === 'admin'
const normalizeEmail = (value) => String(value || '').trim().toLowerCase()

/** The account an admin may act on: it exists, is not theirs and is not another admin's. */
async function loadManagedAccount({ adminUid, uid, db, auth }) {
  const targetUid = String(uid || '').trim()
  if (!targetUid || targetUid.includes('/')) throw new AdminAccountError('invalid-argument', 'Cont invalid.')
  if (targetUid === adminUid) throw new AdminAccountError('failed-precondition', 'Nu poți face asta pe propriul cont.')
  const [authUser, profileSnap] = await Promise.all([
    auth.getUser(targetUid).catch((error) => {
      if (error?.code === 'auth/user-not-found') return null
      throw error
    }),
    db.doc(`users/${targetUid}`).get(),
  ])
  if (!authUser) throw new AdminAccountError('not-found', 'Contul nu mai există.')
  if (isAdminProfile(profileSnap.exists ? profileSnap.data() : null)) {
    throw new AdminAccountError('failed-precondition', 'Contul este administrator. Revocă întâi rolul de admin.')
  }
  return { uid: targetUid, email: authUser.email || '' }
}

/**
 * Blocks or restores the login. The Worker checks the login on every upload and
 * delete, so those stop at once; an open dashboard is signed out within an hour.
 * Client galleries stay online and the Stripe subscription is not touched.
 */
async function setAccountSuspended({ adminUid, uid, suspended, db, auth, serverTimestamp }) {
  if (typeof suspended !== 'boolean') throw new AdminAccountError('invalid-argument', 'Stare invalidă.')
  const account = await loadManagedAccount({ adminUid, uid, db, auth })
  await auth.updateUser(account.uid, { disabled: suspended })
  if (suspended) await auth.revokeRefreshTokens(account.uid)
  const status = suspended ? 'suspended' : 'active'
  await db.doc(`users/${account.uid}`).set({ status, statusChangedAt: serverTimestamp() }, { merge: true })
  await db.doc(`profiles/${account.uid}`).set({ status }, { merge: true })
  return { uid: account.uid, email: account.email, status }
}

/** The admin types the account's email; it must match the login being deleted. */
async function assertDeletionConfirmed({ adminUid, uid, confirmEmail, db, auth }) {
  const account = await loadManagedAccount({ adminUid, uid, db, auth })
  if (!account.email || normalizeEmail(confirmEmail) !== normalizeEmail(account.email)) {
    throw new AdminAccountError('failed-precondition', 'Adresa de email nu se potrivește cu acest cont.')
  }
  return account
}

module.exports = { AdminAccountError, assertDeletionConfirmed, loadManagedAccount, setAccountSuspended }
