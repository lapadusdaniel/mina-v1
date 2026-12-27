import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'

function mapDoc(snap) {
  return { id: snap.id, ...snap.data() }
}

function normalizePlanFromString(raw) {
  const normalized = String(raw || '').trim().toLowerCase()
  if (normalized === 'studio' || normalized === 'unlimited' || normalized === 'nelimitat') return 'Studio'
  if (normalized === 'pro') return 'Pro'
  if (normalized === 'plus') return 'Plus'
  if (normalized === 'esential' || normalized === 'esențial' || normalized === 'starter' || normalized === 'start') return 'Esențial'
  if (normalized === 'free') return 'Free'
  return ''
}

function extractUidFromSubscriptionSnap(snap) {
  const path = String(snap?.ref?.path || '')
  const parts = path.split('/')
  const customersIndex = parts.indexOf('customers')
  if (customersIndex < 0) return ''
  return parts[customersIndex + 1] || ''
}

function inferPlanFromSubscriptionData(data, {
  stripePriceEsentialMonthly, stripePriceEsentialYearly,
  stripePricePlusMonthly, stripePricePlusYearly,
  stripePriceProMonthly, stripePriceProYearly,
  stripePriceStudioMonthly, stripePriceStudioYearly,
  stripePriceEsentialRegularMonthly, stripePriceEsentialRegularYearly,
  stripePricePlusRegularMonthly, stripePricePlusRegularYearly,
  stripePriceProRegularMonthly, stripePriceProRegularYearly,
  stripePriceStudioRegularMonthly, stripePriceStudioRegularYearly,
  // legacy fallbacks
  stripePriceStarter, stripePricePro, stripePriceStudio,
} = {}) {
  const explicitPlan = normalizePlanFromString(
    data?.plan
    || data?.role
    || data?.metadata?.plan
    || data?.metadata?.tier
  )
  if (explicitPlan) return explicitPlan

  const priceId = data?.items?.data?.[0]?.price?.id || data?.price?.id || ''
  if (!priceId) return 'Free'

  if ([stripePriceStudioMonthly, stripePriceStudioYearly, stripePriceStudioRegularMonthly, stripePriceStudioRegularYearly, stripePriceStudio].includes(priceId)) return 'Studio'
  if ([stripePriceProMonthly, stripePriceProYearly, stripePriceProRegularMonthly, stripePriceProRegularYearly, stripePricePro].includes(priceId)) return 'Pro'
  if ([stripePricePlusMonthly, stripePricePlusYearly, stripePricePlusRegularMonthly, stripePricePlusRegularYearly].includes(priceId)) return 'Plus'
  if ([stripePriceEsentialMonthly, stripePriceEsentialYearly, stripePriceEsentialRegularMonthly, stripePriceEsentialRegularYearly, stripePriceStarter].includes(priceId)) return 'Esențial'

  return 'Free'
}

export function createAdminModule({ db, functions }) {
  return {
    async listUsers() {
      const snap = await getDocs(collection(db, 'users'))
      return snap.docs.map((d) => ({ uid: d.id, ...d.data() }))
    },

    async countUserGalleries(uid) {
      const snap = await getDocs(query(collection(db, 'galerii'), where('userId', '==', uid)))
      return snap.size
    },

    async getUserPlanOverride(uid) {
      const overrideDoc = await getDoc(doc(db, 'adminOverrides', uid))
      return overrideDoc.exists() ? overrideDoc.data().plan || null : null
    },

    async listUserSubscriptions(uid) {
      const snap = await getDocs(collection(db, 'customers', uid, 'subscriptions'))
      return snap.docs.map(mapDoc)
    },

    watchGalleries(onChange, onError) {
      return onSnapshot(
        collection(db, 'galerii'),
        (snap) => onChange(snap.docs.map(mapDoc)),
        onError
      )
    },

    async listAllSubscriptions() {
      const customersSnap = await getDocs(collection(db, 'customers'))
      const allSubs = []
      for (const customerDoc of customersSnap.docs) {
        const uid = customerDoc.id
        const subsSnap = await getDocs(collection(db, 'customers', uid, 'subscriptions'))
        subsSnap.docs.forEach((s) => {
          allSubs.push({ uid, ...s.data() })
        })
      }
      return allSubs
    },

    async getAdminSnapshot({
      stripePriceEsentialMonthly, stripePriceEsentialYearly,
      stripePricePlusMonthly, stripePricePlusYearly,
      stripePriceProMonthly, stripePriceProYearly,
      stripePriceStudioMonthly, stripePriceStudioYearly,
      stripePriceEsentialRegularMonthly, stripePriceEsentialRegularYearly,
      stripePricePlusRegularMonthly, stripePricePlusRegularYearly,
      stripePriceProRegularMonthly, stripePriceProRegularYearly,
      stripePriceStudioRegularMonthly, stripePriceStudioRegularYearly,
      // legacy
      stripePriceStarter, stripePricePro, stripePriceStudio,
    } = {}) {
      if (!functions) throw new Error('Serviciul Functions lipsește din modulul Admin.')
      let usersSnap = null
      let galleriesSnap = null
      let overridesSnap = null
      let subscriptionsSnap = null
      let authUserIds = null
      let suspendedUids = new Set()
      let exchangeRates = null
      let adminActions = []

      try {
        const callable = httpsCallable(functions, 'getAdminAuthUserIds')
        const response = await callable()
        authUserIds = new Set(Array.isArray(response?.data?.uids) ? response.data.uids : [])
        suspendedUids = new Set(Array.isArray(response?.data?.suspendedUids) ? response.data.suspendedUids : [])
        exchangeRates = response?.data?.exchangeRates || null
        adminActions = Array.isArray(response?.data?.adminActions) ? response.data.adminActions : []
      } catch (err) {
        console.error('[getAdminSnapshot] Query failed: Firebase Auth users', err)
        throw err
      }

      try {
        usersSnap = await getDocs(collection(db, 'users'))
      } catch (err) {
        console.error('[getAdminSnapshot] Query failed: users', err)
      }

      try {
        galleriesSnap = await getDocs(collection(db, 'galerii'))
      } catch (err) {
        console.error('[getAdminSnapshot] Query failed: galerii', err)
      }

      try {
        overridesSnap = await getDocs(collection(db, 'adminOverrides'))
      } catch (err) {
        console.error('[getAdminSnapshot] Query failed: adminOverrides', err)
      }

      try {
        subscriptionsSnap = await getDocs(collectionGroup(db, 'subscriptions'))
      } catch (err) {
        console.error('[getAdminSnapshot] Query failed: collectionGroup(subscriptions)', err)
      }

      const users = (usersSnap?.docs ?? [])
        .filter((d) => authUserIds.has(d.id))
        // The login decides: a suspended account cannot sign in.
        .map((d) => ({ uid: d.id, ...d.data(), status: suspendedUids.has(d.id) ? 'suspended' : 'active' }))

      const galleryCountByUid = {}
      ;(galleriesSnap?.docs ?? []).forEach((d) => {
        const uid = d.data()?.userId
        if (!uid) return
        galleryCountByUid[uid] = (galleryCountByUid[uid] || 0) + 1
      })

      const planOverrideByUid = {}
      ;(overridesSnap?.docs ?? []).forEach((d) => {
        const plan = normalizePlanFromString(d.data()?.plan)
        if (!plan) return
        planOverrideByUid[d.id] = plan
      })

      const subscriptions = []
      const activePlanByUid = {}
      ;(subscriptionsSnap?.docs ?? []).forEach((d) => {
        const subData = d.data() || {}
        const uid = extractUidFromSubscriptionSnap(d)
        if (!uid) return

        subscriptions.push({
          uid,
          ...subData,
        })

        const status = String(subData?.status || '').trim().toLowerCase()
        if (!['active', 'trialing'].includes(status)) return

        const inferredPlan = inferPlanFromSubscriptionData(subData, {
          stripePriceEsentialMonthly, stripePriceEsentialYearly,
          stripePricePlusMonthly, stripePricePlusYearly,
          stripePriceProMonthly, stripePriceProYearly,
          stripePriceStudioMonthly, stripePriceStudioYearly,
          stripePriceEsentialRegularMonthly, stripePriceEsentialRegularYearly,
          stripePricePlusRegularMonthly, stripePricePlusRegularYearly,
          stripePriceProRegularMonthly, stripePriceProRegularYearly,
          stripePriceStudioRegularMonthly, stripePriceStudioRegularYearly,
          stripePriceStarter, stripePricePro, stripePriceStudio,
        })

        const planPriority = { Studio: 4, Pro: 3, Plus: 2, 'Esențial': 1, Free: 0 }
        const current = activePlanByUid[uid] || 'Free'
        if ((planPriority[inferredPlan] || 0) > (planPriority[current] || 0)) {
          activePlanByUid[uid] = inferredPlan
        }
      })

      return {
        users,
        subscriptions,
        galleryCountByUid,
        planOverrideByUid,
        activePlanByUid,
        exchangeRates,
        adminActions,
      }
    },

    watchContactMessages(onChange, onError) {
      return onSnapshot(
        query(collection(db, 'contactMessages'), orderBy('createdAt', 'desc')),
        (snap) => onChange(snap.docs.map(mapDoc)),
        onError
      )
    },

    // Written nightly by reconcileStorageUsage: real bytes and photos per gallery.
    async getStorageReport() {
      const snap = await getDoc(doc(db, 'adminStorageReports', 'latest'))
      return snap.exists() ? snap.data() : null
    },

    async getPlatformSettings() {
      const snap = await getDoc(doc(db, 'adminSettings', 'platform'))
      return snap.exists() ? snap.data() : null
    },

    watchPlatformSettings(onChange, onError) {
      return onSnapshot(
        doc(db, 'adminSettings', 'platform'),
        (snap) => onChange(snap.exists() ? snap.data() : null),
        onError
      )
    },

    async savePlatformSettings(settings) {
      await setDoc(
        doc(db, 'adminSettings', 'platform'),
        { ...settings, updatedAt: new Date() },
        { merge: true }
      )
    },

    // The four below return the line saved in the admin history (or null).
    // plan: null removes the manual plan.
    async setPlanOverride(uid, plan) {
      const response = await httpsCallable(functions, 'adminSetUserPlan')({ uid, plan })
      return response.data?.action || null
    },

    // Blocks or restores the login itself (functions adminSetUserSuspended).
    async setUserStatus(uid, status) {
      const response = await httpsCallable(functions, 'adminSetUserSuspended')({ uid, suspended: status === 'suspended' })
      return response.data?.action || null
    },

    async setUserAdmin(uid, isAdmin, confirmEmail = '') {
      const response = await httpsCallable(functions, 'adminSetUserRole')({ uid, isAdmin: !!isAdmin, confirmEmail })
      return response.data?.action || null
    },

    // Deletes the whole account: subscription, galleries, photos, data and login.
    async deleteUser(uid, confirmEmail) {
      const response = await httpsCallable(functions, 'adminDeleteUser', { timeout: 540000 })({ uid, confirmEmail })
      return response.data?.action || null
    },

    async markContactMessageRead(id) {
      await updateDoc(doc(db, 'contactMessages', id), { read: true })
    },
  }
}
