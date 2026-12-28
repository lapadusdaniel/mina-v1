import {
  collection,
  deleteField,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  limit as limitQuery,
} from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { functions } from '../../firebase'
import {
  extractLegacySelection,
  normalizeClientName,
  sanitizeKeys,
  toClientSelectionId,
} from './selection.utils'
import { createFoldersService } from './folders.service'

const DEFAULT_SELECTION_LIST_ID = 'default'
const DEFAULT_SELECTION_LIST_NAME = 'Favorite'
const SELECTION_ACCESS_TOKEN_PREFIX = 'mina_selection_access_v1'
const selectionAccessTokenCache = new Map()

function selectionAccessTokenKey(galleryId, clientId) {
  return `${SELECTION_ACCESS_TOKEN_PREFIX}:${galleryId}:${clientId}`
}

function createSelectionAccessToken() {
  if (globalThis.crypto?.randomUUID) {
    return `${globalThis.crypto.randomUUID()}${globalThis.crypto.randomUUID()}`
  }

  const bytes = new Uint8Array(32)
  globalThis.crypto?.getRandomValues?.(bytes)
  const token = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('')
  return token || `${Date.now()}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`.padEnd(40, '0')
}

function getOrCreateSelectionAccessToken(galleryId, clientId) {
  const storageKey = selectionAccessTokenKey(galleryId, clientId)
  const cached = selectionAccessTokenCache.get(storageKey)
  if (cached) return cached

  try {
    const stored = window.localStorage.getItem(storageKey)
    if (stored && stored.length >= 32) {
      selectionAccessTokenCache.set(storageKey, stored)
      return stored
    }
  } catch (_) {
  }

  const token = createSelectionAccessToken()
  selectionAccessTokenCache.set(storageKey, token)
  try {
    window.localStorage.setItem(storageKey, token)
  } catch (_) {
  }
  return token
}

function mapDoc(snap) {
  return { id: snap.id, ...snap.data() }
}

function sanitizeClientMeta(meta = {}) {
  const normalize = (value, maxLen) => String(value || '').trim().slice(0, maxLen)
  return {
    clientEmail: normalize(meta.clientEmail, 190),
    clientPhone: normalize(meta.clientPhone, 40),
    clientAdditionalInfo: normalize(meta.clientAdditionalInfo, 1000),
    clientComment: normalize(meta.clientComment, 1000),
  }
}

function sanitizeReviewPayload(payload = {}) {
  const name = String(payload.name || '').trim().slice(0, 120)
  const message = String(payload.message || '').trim().slice(0, 2000)
  const ratingRaw = Number(payload.rating)
  const rating = Number.isFinite(ratingRaw) ? Math.max(1, Math.min(5, Math.round(ratingRaw))) : null
  return {
    name,
    message,
    rating,
  }
}

function sanitizeSelectionListName(name = '') {
  const normalized = String(name || '').trim().slice(0, 80)
  return normalized || DEFAULT_SELECTION_LIST_NAME
}

function sanitizeSelectionListId(value = '', fallbackName = '', index = 0) {
  const normalized = String(value || '').trim()
  if (normalized) return normalized.slice(0, 120)

  const slug = sanitizeSelectionListName(fallbackName)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)

  if (slug) return `list_${slug}_${index}`
  return `list_${index}`
}

function aggregateSelectionKeysFromLists(lists = []) {
  return sanitizeKeys(
    lists.flatMap((list) => sanitizeKeys(list?.keys || []))
  )
}

function sanitizeSelectionLists(lists = [], fallbackKeys = []) {
  const seenIds = new Set()
  const normalizedLists = (Array.isArray(lists) ? lists : [])
    .map((list, index) => {
      const name = sanitizeSelectionListName(list?.name || '')
      let id = sanitizeSelectionListId(list?.id, name, index)
      while (seenIds.has(id)) {
        id = `${id}_${seenIds.size + 1}`
      }
      seenIds.add(id)
      return {
        id,
        name,
        keys: sanitizeKeys(list?.keys || []),
      }
    })

  if (normalizedLists.length > 0) {
    return normalizedLists
  }

  return [{
    id: DEFAULT_SELECTION_LIST_ID,
    name: DEFAULT_SELECTION_LIST_NAME,
    keys: sanitizeKeys(fallbackKeys),
  }]
}

function stripLegacyGalleryPasswordHash(data = {}) {
  const next = { ...(data || {}) }
  const settings = next.settings && typeof next.settings === 'object'
    ? { ...next.settings }
    : null
  const privacy = settings?.privacy && typeof settings.privacy === 'object'
    ? { ...settings.privacy }
    : null

  if (privacy && Object.prototype.hasOwnProperty.call(privacy, 'passwordHash')) {
    delete privacy.passwordHash
    settings.privacy = privacy
    next.settings = settings
  }

  return next
}

async function syncSelectionAggregates(db, galleryId) {
  const allSnap = await getDocs(collection(db, 'gallerySelections', galleryId, 'clients'))
  let clientsCount = 0
  let totalCount = 0

  allSnap.forEach((d) => {
    const data = d.data()
    const list = sanitizeKeys(data?.keys || [])
    if (list.length > 0) {
      clientsCount += 1
      totalCount += list.length
    }
  })

  await updateDoc(doc(db, 'galerii', galleryId), {
    selectionClientsCount: clientsCount,
    selectionTotalCount: totalCount,
  })

  return { clientsCount, totalCount }
}

export function createGalleriesModule({ db }) {
  const foldersService = createFoldersService({ db })

  const parseExpiryDate = (gallery) => {
    const raw = gallery?.dataExpirare ?? gallery?.expiryDate ?? gallery?.expiresAt ?? gallery?.dataExpirarii
    if (!raw) return null

    if (typeof raw?.toDate === 'function') {
      const date = raw.toDate()
      return Number.isNaN(date?.getTime?.()) ? null : date
    }

    const date = new Date(raw)
    return Number.isNaN(date.getTime()) ? null : date
  }

  const isExpiredAndActive = (gallery) => {
    if (!gallery || gallery.status === 'trash' || gallery.status === 'archived') return false
    const expiryDate = parseExpiryDate(gallery)
    if (!expiryDate) return false
    return Date.now() > expiryDate.getTime()
  }

  const ensureArchivedIfExpired = async (gallery) => {
    if (!isExpiredAndActive(gallery) || !gallery?.id) return gallery

    try {
      await updateDoc(doc(db, 'galerii', gallery.id), {
        status: 'archived',
        archivedAt: new Date(),
      })
    } catch (_) {
    }

    return {
      ...gallery,
      status: 'archived',
      archivedAt: gallery?.archivedAt || new Date(),
    }
  }

  return {
    ...foldersService,
    db,

    watchOwnerGalleries(ownerUid, onChange) {
      const q = query(collection(db, 'galerii'), where('userId', '==', ownerUid))
      return onSnapshot(q, async (snapshot) => {
        const data = snapshot.docs.map(mapDoc)
        const normalized = await Promise.all(data.map((gallery) => ensureArchivedIfExpired(gallery)))
        onChange(normalized)
      })
    },

    async listOwnerGalleries(ownerUid) {
      const q = query(collection(db, 'galerii'), where('userId', '==', ownerUid))
      const snapshot = await getDocs(q)
      const data = snapshot.docs.map(mapDoc)
      return Promise.all(data.map((gallery) => ensureArchivedIfExpired(gallery)))
    },

    async getGalleryById(galleryId) {
      const snap = await getDoc(doc(db, 'galerii', galleryId))
      if (!snap.exists()) return null
      const gallery = mapDoc(snap)
      return ensureArchivedIfExpired(gallery)
    },

    async getGalleryIdBySlug(slug) {
      const normalizedSlug = String(slug || '').trim().toLowerCase()
      if (!normalizedSlug) return null

      const slugSnap = await getDoc(doc(db, 'slugs', normalizedSlug))
      if (slugSnap.exists()) {
        const slugData = slugSnap.data() || {}
        const galleryId = String(slugData.galleryId || '').trim()
        if (galleryId) return galleryId
      }

      // Fallback for galleries without a slug registry entry. Only the owner/admin may
      // query the galleries collection, so visitors get null here instead of an error.
      try {
        const q = query(collection(db, 'galerii'), where('slug', '==', normalizedSlug), limitQuery(1))
        const snapshot = await getDocs(q)
        if (snapshot.empty) return null
        return snapshot.docs[0].id
      } catch (error) {
        if (error?.code === 'permission-denied') return null
        throw error
      }
    },

    async getGalleryBySlug(slug) {
      const galleryId = await this.getGalleryIdBySlug(slug)
      if (!galleryId) return null

      const gallery = await this.getGalleryById(galleryId)
      if (!gallery) return null
      if (gallery.status === 'trash') return null
      if (gallery.statusActiv === false) return null
      return gallery
    },

    async createGallery(data) {
      const sanitizedData = stripLegacyGalleryPasswordHash(data)
      const callable = httpsCallable(functions, 'createGallery')
      const response = await callable({ gallery: sanitizedData })
      return response?.data || {}
    },

    async updateGallery(galleryId, data) {
      const sanitizedData = stripLegacyGalleryPasswordHash(data)
      if (Object.prototype.hasOwnProperty.call(sanitizedData, 'settings')) {
        await updateDoc(doc(db, 'galerii', galleryId), sanitizedData)
        return
      }

      await updateDoc(doc(db, 'galerii', galleryId), {
        ...sanitizedData,
        'settings.privacy.passwordHash': deleteField(),
      })
    },

    async saveGalleryPassword(galleryId, password = '') {
      if (!galleryId) throw new Error('saveGalleryPassword: galleryId este obligatoriu')
      const callable = httpsCallable(functions, 'saveGalleryPassword')
      const response = await callable({
        galleryId,
        password: String(password || ''),
      })
      return response?.data || { ok: true }
    },

    async moveToTrash(galleryId, deletedAt = new Date()) {
      void deletedAt
      return this.setGalleryStatus(galleryId, 'trash')
    },

    async restoreGallery(galleryId) {
      return this.setGalleryStatus(galleryId, 'active')
    },

    async setGalleryStatus(galleryId, status) {
      const callable = httpsCallable(functions, 'setGalleryStatus')
      const response = await callable({ galleryId, status })
      return response?.data || { ok: true, status }
    },

    async setSelectionTitle(galleryId, title) {
      await updateDoc(doc(db, 'galerii', galleryId), { numeSelectieClient: title })
    },

    async setGalleryExpiry(galleryId, expiryIsoStringOrNull) {
      await updateDoc(doc(db, 'galerii', galleryId), {
        dataExpirare: expiryIsoStringOrNull || deleteField(),
        dataExpirareTs: expiryIsoStringOrNull ? new Date(expiryIsoStringOrNull) : deleteField(),
      })
    },

    async getClientSelection(galleryId, clientName) {
      const normalizedName = normalizeClientName(clientName)
      if (!galleryId || !normalizedName) return null

      const clientId = toClientSelectionId(normalizedName)
      if (!clientId) return null

      const selectionRef = doc(db, 'gallerySelections', galleryId, 'clients', clientId)
      const selectionSnap = await getDoc(selectionRef)
      if (selectionSnap.exists()) {
        const data = selectionSnap.data()
        const lists = sanitizeSelectionLists(data?.lists || [], data?.keys || [])
        const keys = aggregateSelectionKeysFromLists(lists)
        return {
          id: selectionSnap.id,
          clientId: data?.clientId || clientId,
          clientName: data?.clientName || normalizedName,
          clientEmail: String(data?.clientEmail || ''),
          clientPhone: String(data?.clientPhone || ''),
          clientAdditionalInfo: String(data?.clientAdditionalInfo || ''),
          clientComment: String(data?.clientComment || ''),
          lists,
          keys,
          count: Number(data?.count || keys.length),
          selectionTitle: data?.selectionTitle || '',
          status: String(data?.status || 'draft') === 'finalized' ? 'finalized' : 'draft',
          finalizedAt: data?.finalizedAt || null,
          reopenedAt: data?.reopenedAt || null,
          updatedAt: data?.updatedAt || null,
          source: 'new',
        }
      }

      const gallerySnap = await getDoc(doc(db, 'galerii', galleryId))
      if (!gallerySnap.exists()) return null

      const legacyKeys = extractLegacySelection(gallerySnap.data(), normalizedName)
      if (!legacyKeys.length) return null

      return {
        id: clientId,
        clientId,
        clientName: normalizedName,
        clientEmail: '',
        clientPhone: '',
        clientAdditionalInfo: '',
        clientComment: '',
        lists: [{
          id: DEFAULT_SELECTION_LIST_ID,
          name: DEFAULT_SELECTION_LIST_NAME,
          keys: legacyKeys,
        }],
        keys: legacyKeys,
        count: legacyKeys.length,
        selectionTitle: gallerySnap.data()?.numeSelectieClient || '',
        status: 'draft',
        finalizedAt: null,
        reopenedAt: null,
        updatedAt: null,
        source: 'legacy',
      }
    },

    async listGallerySelections(galleryId) {
      if (!galleryId) return []

      const snap = await getDocs(collection(db, 'gallerySelections', galleryId, 'clients'))
      const fromNew = snap.docs
        .map((d) => {
          const data = d.data()
          const lists = sanitizeSelectionLists(data?.lists || [], data?.keys || [])
          const keys = aggregateSelectionKeysFromLists(lists)
          return {
            id: d.id,
            clientId: data?.clientId || d.id,
            clientName: data?.clientName || d.id,
            clientEmail: String(data?.clientEmail || ''),
            clientPhone: String(data?.clientPhone || ''),
            clientAdditionalInfo: String(data?.clientAdditionalInfo || ''),
            clientComment: String(data?.clientComment || ''),
            lists,
            keys,
            count: Number(data?.count || keys.length),
            selectionTitle: data?.selectionTitle || '',
            status: String(data?.status || 'draft') === 'finalized' ? 'finalized' : 'draft',
            finalizedAt: data?.finalizedAt || null,
            reopenedAt: data?.reopenedAt || null,
            updatedAt: data?.updatedAt || null,
            source: 'new',
          }
        })
        .filter((item) => item.keys.length > 0)

      if (fromNew.length > 0) {
        fromNew.sort((a, b) => {
          const at = a.updatedAt?.toMillis?.() || 0
          const bt = b.updatedAt?.toMillis?.() || 0
          return bt - at
        })
        return fromNew
      }

      const gallerySnap = await getDoc(doc(db, 'galerii', galleryId))
      if (!gallerySnap.exists()) return []

      const galleryData = gallerySnap.data()
      const legacyMap = galleryData?.selectii || {}
      const fromLegacy = Object.entries(legacyMap)
        .map(([clientName, keys]) => {
          const normalizedName = normalizeClientName(clientName)
          const normalizedKeys = sanitizeKeys(keys)
          return {
            id: toClientSelectionId(normalizedName) || normalizedName,
            clientId: toClientSelectionId(normalizedName) || normalizedName,
            clientName: normalizedName,
            clientEmail: '',
            clientPhone: '',
            clientAdditionalInfo: '',
            clientComment: '',
            lists: [{
              id: DEFAULT_SELECTION_LIST_ID,
              name: DEFAULT_SELECTION_LIST_NAME,
              keys: normalizedKeys,
            }],
            keys: normalizedKeys,
            count: normalizedKeys.length,
            selectionTitle: galleryData?.numeSelectieClient || '',
            status: 'draft',
            finalizedAt: null,
            reopenedAt: null,
            updatedAt: null,
            source: 'legacy',
          }
        })
        .filter((item) => item.keys.length > 0)

      // Auto-migrate legacy selections to scalable subcollection when discovered in owner/admin flows.
      if (fromLegacy.length > 0) {
        try {
          await this.migrateLegacySelections(galleryId, {
            selectionTitle: galleryData?.numeSelectieClient || '',
          })
        } catch (_) {
        }
      }

      return fromLegacy
    },

    async saveClientSelection(galleryId, clientName, keys, selectionTitle = '', clientMeta = {}) {
      const cleanKeys = sanitizeKeys(keys)
      return this.saveClientSelectionLists(
        galleryId,
        clientName,
        [{
          id: DEFAULT_SELECTION_LIST_ID,
          name: DEFAULT_SELECTION_LIST_NAME,
          keys: cleanKeys,
        }],
        selectionTitle,
        clientMeta
      )
    },

    async saveClientSelectionLists(galleryId, clientName, lists, selectionTitle = '', clientMeta = {}) {
      const normalizedName = normalizeClientName(clientName)
      if (!galleryId || !normalizedName) throw new Error('saveClientSelection: galleryId și clientName sunt obligatorii')

      const clientId = toClientSelectionId(normalizedName)
      if (!clientId) throw new Error('saveClientSelection: clientId invalid')

      const normalizedLists = sanitizeSelectionLists(lists)
      const cleanKeys = aggregateSelectionKeysFromLists(normalizedLists)
      const cleanMeta = sanitizeClientMeta(clientMeta)
      const clientAccessToken = getOrCreateSelectionAccessToken(galleryId, clientId)
      const callable = httpsCallable(functions, 'saveGallerySelection')
      const response = await callable({
        galleryId,
        clientName: normalizedName,
        ...cleanMeta,
        lists: normalizedLists,
        selectionTitle: selectionTitle || '',
        accessToken: clientAccessToken,
      })
      const saved = response?.data || {}

      return {
        clientId: saved.clientId || clientId,
        clientName: saved.clientName || normalizedName,
        ...cleanMeta,
        ...saved,
        lists: Array.isArray(saved.lists) ? saved.lists : normalizedLists,
        keys: Array.isArray(saved.keys) ? saved.keys : cleanKeys,
      }
    },

    async getClientSelectionAccess(galleryId, clientName) {
      const normalizedName = normalizeClientName(clientName)
      const clientId = toClientSelectionId(normalizedName)
      if (!galleryId || !clientId) return null

      const callable = httpsCallable(functions, 'getGallerySelectionAccess')
      const response = await callable({
        galleryId,
        clientName: normalizedName,
        accessToken: getOrCreateSelectionAccessToken(galleryId, clientId),
      })
      return response?.data || null
    },

    // The key that lets this device edit the selection; it goes in the personal link.
    getSelectionAccessToken(galleryId, clientName) {
      const clientId = toClientSelectionId(clientName)
      return galleryId && clientId ? getOrCreateSelectionAccessToken(galleryId, clientId) : ''
    },

    // Opened from the personal link: this device may now edit that selection too.
    adoptSelectionAccessToken(galleryId, clientName, token) {
      const clientId = toClientSelectionId(clientName)
      if (!galleryId || !clientId || !token) return
      const storageKey = selectionAccessTokenKey(galleryId, clientId)
      selectionAccessTokenCache.set(storageKey, token)
      try {
        window.localStorage.setItem(storageKey, token)
      } catch (_) {
      }
    },

    // Who a gallery link belongs to; known even after the gallery is closed.
    async getSlugOwnerId(slug) {
      const normalizedSlug = String(slug || '').trim().toLowerCase()
      if (!normalizedSlug) return ''
      const snap = await getDoc(doc(db, 'slugs', normalizedSlug))
      return snap.exists() ? String(snap.data()?.uid || '') : ''
    },

    async finalizeClientSelection(galleryId, clientName) {
      const normalizedName = normalizeClientName(clientName)
      const clientId = toClientSelectionId(normalizedName)
      if (!galleryId || !clientId) throw new Error('Selecția este invalidă.')

      const callable = httpsCallable(functions, 'finalizeGallerySelection')
      const response = await callable({
        galleryId,
        clientName: normalizedName,
        accessToken: getOrCreateSelectionAccessToken(galleryId, clientId),
      })
      return response?.data || null
    },

    async reopenClientSelection(galleryId, clientId) {
      if (!galleryId || !clientId) throw new Error('Selecția este invalidă.')
      const callable = httpsCallable(functions, 'reopenGallerySelection')
      const response = await callable({ galleryId, clientId })
      return response?.data || null
    },

    async migrateLegacySelections(galleryId, { selectionTitle = '' } = {}) {
      if (!galleryId) return { migratedClients: 0, migratedPhotos: 0 }

      const galleryRef = doc(db, 'galerii', galleryId)
      const gallerySnap = await getDoc(galleryRef)
      if (!gallerySnap.exists()) return { migratedClients: 0, migratedPhotos: 0 }

      const galleryData = gallerySnap.data() || {}
      const legacyMap = galleryData?.selectii || {}
      const defaultTitle = selectionTitle || galleryData?.numeSelectieClient || ''

      let migratedClients = 0
      let migratedPhotos = 0

      for (const [rawClientName, rawKeys] of Object.entries(legacyMap)) {
        const clientName = normalizeClientName(rawClientName)
        const keys = sanitizeKeys(rawKeys)
        if (!clientName || keys.length === 0) continue

        const clientId = toClientSelectionId(clientName)
        if (!clientId) continue

        await setDoc(
          doc(db, 'gallerySelections', galleryId, 'clients', clientId),
          {
            clientId,
            clientName,
            keys,
            count: keys.length,
            selectionTitle: defaultTitle,
            updatedAt: new Date(),
          },
          { merge: true }
        )

        migratedClients += 1
        migratedPhotos += keys.length
      }

      if (migratedClients > 0) {
        try {
          await syncSelectionAggregates(db, galleryId)
        } catch (_) {
        }

        // Legacy `selectii` map can become very large; keep only scalable subcollection data.
        try {
          await updateDoc(galleryRef, {
            selectii: deleteField(),
            selectionLegacyMigratedAt: new Date(),
          })
        } catch (_) {
        }
      }

      return { migratedClients, migratedPhotos }
    },

    async addClientFavorite(galleryId, clientName, photoKey, selectionTitle = '', clientMeta = {}) {
      const current = await this.getClientSelection(galleryId, clientName)
      const merged = sanitizeKeys([...(current?.keys || []), photoKey])
      return this.saveClientSelection(
        galleryId,
        clientName,
        merged,
        selectionTitle,
        {
          clientEmail: clientMeta.clientEmail ?? current?.clientEmail ?? '',
          clientPhone: clientMeta.clientPhone ?? current?.clientPhone ?? '',
          clientAdditionalInfo: clientMeta.clientAdditionalInfo ?? current?.clientAdditionalInfo ?? '',
          clientComment: clientMeta.clientComment ?? current?.clientComment ?? '',
        }
      )
    },

    async removeClientFavorite(galleryId, clientName, photoKey, selectionTitle = '', clientMeta = {}) {
      const current = await this.getClientSelection(galleryId, clientName)
      const filtered = sanitizeKeys((current?.keys || []).filter((k) => k !== photoKey))
      return this.saveClientSelection(
        galleryId,
        clientName,
        filtered,
        selectionTitle,
        {
          clientEmail: clientMeta.clientEmail ?? current?.clientEmail ?? '',
          clientPhone: clientMeta.clientPhone ?? current?.clientPhone ?? '',
          clientAdditionalInfo: clientMeta.clientAdditionalInfo ?? current?.clientAdditionalInfo ?? '',
          clientComment: clientMeta.clientComment ?? current?.clientComment ?? '',
        }
      )
    },

    async submitGalleryReview(galleryId, payload = {}) {
      if (!galleryId) throw new Error('submitGalleryReview: galleryId este obligatoriu')
      const clean = sanitizeReviewPayload(payload)
      if (!clean.name) throw new Error('Numele este obligatoriu.')
      if (!clean.message) throw new Error('Mesajul recenziei este obligatoriu.')

      const callable = httpsCallable(functions, 'submitGalleryReview')
      const response = await callable({
        galleryId,
        name: clean.name,
        message: clean.message,
        rating: clean.rating,
        websiteConfirm: String(payload.websiteConfirm || '').slice(0, 200),
      })
      return {
        id: response?.data?.id || null,
        name: clean.name,
        message: clean.message,
        rating: clean.rating,
        createdAt: new Date(),
      }
    },

    // Counts a client view or photo downloads; never throws, the client gallery
    // must keep working if counting fails.
    // photoKeys (optional): which photos were downloaded, so each photo keeps
    // its own count for the photographer.
    // options.source: 'single' (one photo) or 'bulk' (whole gallery / favourites);
    // options.bulkStart: true on the first report of a bulk download.
    async recordGalleryActivity(galleryId, kind, count = 1, photoKeys = [], options = {}) {
      if (!galleryId || !['view', 'download'].includes(kind)) return false
      const safeCount = Math.max(1, Math.floor(Number(count) || 1))
      const keys = Array.isArray(photoKeys) ? photoKeys.filter((key) => typeof key === 'string').slice(0, 2000) : []
      const source = ['single', 'bulk'].includes(options?.source) ? options.source : ''
      try {
        const callable = httpsCallable(functions, 'recordGalleryActivity')
        const response = await callable({
          galleryId,
          kind,
          count: safeCount,
          ...(keys.length ? { photoKeys: keys } : {}),
          ...(source ? { source } : {}),
          ...(source === 'bulk' && options?.bulkStart === true ? { bulkStart: true } : {}),
        })
        return response?.data?.counted === true
      } catch (_) {
        return false
      }
    },

    async listGalleryReviews(galleryId, maxItems = 50) {
      if (!galleryId) return []
      const cappedLimit = Math.max(1, Math.min(100, Number(maxItems) || 50))
      const reviewsRef = collection(db, 'galleryReviews', galleryId, 'items')
      const reviewsQuery = query(reviewsRef, orderBy('createdAt', 'desc'), limitQuery(cappedLimit))
      const snap = await getDocs(reviewsQuery)
      return snap.docs.map((d) => {
        const data = d.data() || {}
        return {
          id: d.id,
          name: String(data.name || ''),
          message: String(data.message || ''),
          rating: Number.isFinite(Number(data.rating)) ? Number(data.rating) : null,
          createdAt: data.createdAt || null,
        }
      })
    },

    async deleteGallery(galleryId) {
      if (!galleryId) return
      const gallery = await this.getGalleryById(galleryId)
      const gallerySlug = String(gallery?.slug || '').trim().toLowerCase()

      if (gallerySlug) {
        await deleteDoc(doc(db, 'slugs', gallerySlug)).catch(() => {})
      }

      await deleteDoc(doc(db, 'galerii', galleryId))
    },
  }
}
