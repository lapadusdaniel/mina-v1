'use strict'

const { AdminAccountError } = require('./admin-accounts.service')

// Admin → Utilizatori: plans given by hand, the admin role, and the history of
// what admins changed (adminActions, read only through getAdminAuthUserIds).

// Names stored in adminOverrides. "Free" is not one of them: the highest of the
// manual and the paid plan applies, so Free by hand would do nothing.
const MANUAL_PLANS = new Set(['Esențial', 'Plus', 'Pro', 'Studio'])
const HISTORY_LIMIT = 30

const normalizeEmail = (value) => String(value || '').trim().toLowerCase()

async function loadAccount({ uid, auth }) {
  const targetUid = String(uid || '').trim()
  if (!targetUid || targetUid.includes('/')) throw new AdminAccountError('invalid-argument', 'Cont invalid.')
  const user = await auth.getUser(targetUid).catch((error) => {
    if (error?.code === 'auth/user-not-found') return null
    throw error
  })
  if (!user) throw new AdminAccountError('not-found', 'Contul nu mai există.')
  return { uid: targetUid, email: user.email || '', disabled: user.disabled === true }
}

/** plan: one of MANUAL_PLANS, or null to go back to the subscription's plan. */
async function setManualPlan({ uid, plan, db, auth, serverTimestamp }) {
  if (plan !== null && !MANUAL_PLANS.has(plan)) throw new AdminAccountError('invalid-argument', 'Plan invalid.')
  const account = await loadAccount({ uid, auth })
  const ref = db.doc(`adminOverrides/${account.uid}`)
  if (plan === null) await ref.delete()
  else await ref.set({ plan, updatedAt: serverTimestamp() }, { merge: true })
  return { uid: account.uid, email: account.email, plan }
}

/** Making someone an admin needs their email typed; removing the role does not. */
async function setAdminRole({ adminUid, uid, isAdmin, confirmEmail, db, auth, serverTimestamp }) {
  if (typeof isAdmin !== 'boolean') throw new AdminAccountError('invalid-argument', 'Rol invalid.')
  const account = await loadAccount({ uid, auth })
  if (account.uid === adminUid) throw new AdminAccountError('failed-precondition', 'Nu îți poți schimba propriul rol.')
  if (isAdmin) {
    if (account.disabled) throw new AdminAccountError('failed-precondition', 'Contul este suspendat. Reactivează-l întâi.')
    if (!account.email || normalizeEmail(confirmEmail) !== normalizeEmail(account.email)) {
      throw new AdminAccountError('failed-precondition', 'Adresa de email nu se potrivește cu acest cont.')
    }
  }
  await db.doc(`users/${account.uid}`).set(
    { role: isAdmin ? 'admin' : 'user', isAdmin, updatedAt: serverTimestamp() },
    { merge: true }
  )
  return { uid: account.uid, email: account.email, isAdmin }
}

/** action: plan | role | status | delete. A deleted account is kept without its email. */
async function recordAdminAction({ adminUid, adminEmail = '', action, targetUid, targetEmail = '', detail = '', db, serverTimestamp }) {
  const entry = { adminUid, adminEmail, action, targetUid, targetEmail, detail }
  await db.collection('adminActions').add({ ...entry, createdAt: serverTimestamp() })
  return { ...entry, createdAt: new Date().toISOString() }
}

async function listAdminActions({ db, limit = HISTORY_LIMIT }) {
  const snap = await db.collection('adminActions').orderBy('createdAt', 'desc').limit(limit).get()
  return snap.docs.map((doc) => {
    const data = doc.data() || {}
    return {
      adminEmail: data.adminEmail || '',
      action: data.action || '',
      targetUid: data.targetUid || '',
      targetEmail: data.targetEmail || '',
      detail: data.detail || '',
      createdAt: data.createdAt?.toDate?.().toISOString() || null,
    }
  })
}

module.exports = { listAdminActions, recordAdminAction, setAdminRole, setManualPlan }
