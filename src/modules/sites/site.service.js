import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { functions } from '../../firebase'

function firstOrNull(snapshot) {
  if (!snapshot || snapshot.empty) return null
  const first = snapshot.docs[0]
  return { id: first.id, ...first.data() }
}

export function createSitesModule({ db }) {
  const getNewCardProfileRef = (uid) => doc(db, 'users', uid, 'profile', 'main')
  const getLegacyCardProfileRef = (uid) => doc(db, 'users', uid, 'settings', 'profile')

  return {
    async resolveSlugTarget(slug) {
      if (!slug) return 'notfound'

      const siteQ = query(collection(db, 'photographerSites'), where('slug', '==', slug))
      const siteSnap = await getDocs(siteQ)
      if (!siteSnap.empty) return 'site'

      try {
        // Galleries are resolved through the public slug registry: visitors may open
        // one gallery by its link, but cannot list the galleries collection.
        const slugSnap = await getDoc(doc(db, 'slugs', String(slug).trim().toLowerCase()))
        const galleryId = String(slugSnap.exists() ? slugSnap.data()?.galleryId || '' : '').trim()
        if (galleryId) {
          const gallerySnap = await getDoc(doc(db, 'galerii', galleryId))
          const gallery = gallerySnap.exists() ? gallerySnap.data() : null
          if (gallery && gallery.status === 'active' && gallery.statusActiv === true) return 'gallery'
        }
      } catch (_) {
        return 'notfound'
      }

      return 'notfound'
    },

    async getSiteBySlug(slug) {
      if (!slug) return null
      const q = query(collection(db, 'photographerSites'), where('slug', '==', slug))
      const snap = await getDocs(q)
      return firstOrNull(snap)
    },

    async getSiteByOwnerUid(uid) {
      if (!uid) return null
      const snap = await getDoc(doc(db, 'photographerSites', uid))
      return snap.exists() ? { id: snap.id, ...snap.data() } : null
    },

    async saveSiteByOwnerUid(uid, data, { merge = true } = {}) {
      if (!uid) throw new Error('saveSiteByOwnerUid: uid este obligatoriu')
      const callable = httpsCallable(functions, 'savePhotographerSite')
      const response = await callable({ site: data, merge })
      return response?.data || { ok: true }
    },

    async getProfile(uid) {
      if (!uid) return null
      const snap = await getDoc(doc(db, 'profiles', uid))
      return snap.exists() ? snap.data() : null
    },

    async saveProfile(uid, data, { merge = true } = {}) {
      if (!uid) throw new Error('saveProfile: uid este obligatoriu')
      await setDoc(doc(db, 'profiles', uid), data, { merge })
    },

    async getLegacySettings(uid) {
      if (!uid) return null
      // Legacy settings are owner-only; a client viewing a gallery may not read
      // them, which is expected, so treat that as "no legacy settings".
      try {
        const snap = await getDoc(doc(db, 'setariFotografi', uid))
        return snap.exists() ? snap.data() : null
      } catch (error) {
        if (error?.code === 'permission-denied') return null
        throw error
      }
    },

    async getCardProfile(uid) {
      if (!uid) return null
      const snap = await getDoc(getNewCardProfileRef(uid))
      if (snap.exists()) return snap.data()

      try {
        const legacySnap = await getDoc(getLegacyCardProfileRef(uid))
        return legacySnap.exists() ? legacySnap.data() : null
      } catch (_) {
        return null
      }
    },

    async saveCardProfile(uid, data, { merge = true } = {}) {
      if (!uid) throw new Error('saveCardProfile: uid este obligatoriu')
      await setDoc(getNewCardProfileRef(uid), data, { merge })
      // Keep legacy path in sync temporarily to avoid breaking older reads.
      await setDoc(getLegacyCardProfileRef(uid), data, { merge })
    },

    async getGalleriesByIds(ids = []) {
      if (!Array.isArray(ids) || ids.length === 0) return []
      const snaps = await Promise.all(ids.map((id) => getDoc(doc(db, 'galerii', id))))
      return snaps.filter((s) => s.exists()).map((s) => ({ id: s.id, ...s.data() }))
    },

    async submitContactMessage({ name, email, phone, message, photographerUid, websiteConfirm }) {
      const callable = httpsCallable(functions, 'submitContactMessage')
      const response = await callable({
        name: name || '',
        email: email || '',
        phone: phone || '',
        message: message || '',
        photographerUid: photographerUid || null,
        websiteConfirm: websiteConfirm || '',
      })
      return response?.data || { ok: true }
    },
  }
}
