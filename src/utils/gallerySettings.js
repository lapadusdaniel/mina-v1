import { generateSlug } from './slug'
import {
  CUSTOM_DURATION,
  DEFAULT_STORAGE_DURATION,
  STORAGE_DURATION_OPTIONS,
  UNLIMITED_DURATION,
  effectiveStorageDuration,
  resolveStoreUntil,
  toDateInputValue,
} from './galleryExpiry'

export {
  CUSTOM_DURATION,
  DEFAULT_STORAGE_DURATION,
  STORAGE_DURATION_OPTIONS,
  effectiveStorageDuration,
  getStorageDurationOptions,
  getExpiryDateBounds,
  resolveStoreUntil,
  toDateInputValue,
} from './galleryExpiry'


export const DEFAULT_GALLERY_SETTINGS = {
  main: {
    allowOriginalDownloads: true,
    watermarkEnabled: false,
    language: 'ro',
  },
  favorites: {
    allowPhotoSelection: true,
    favoritesName: 'Selecție fotografii',
    limitSelectedPhotos: false,
    maxSelectedPhotos: 0,
    allowComments: false,
    requireEmail: false,
    requirePhoneNumber: false,
    requireAdditionalInfo: false,
  },
  reviews: {
    allowReviews: false,
    reviewMessage: 'Lasă o recenzie dacă ți-au plăcut fotografiile.',
    askReviewAfterDownload: false,
  },
  contacts: {
    showShareButton: true,
    showBusinessCardWidget: true,
    showNameWebsiteOnCover: true,
  },
  privacy: {
    passwordProtected: false,
  },
}

function cloneDefaults() {
  return JSON.parse(JSON.stringify(DEFAULT_GALLERY_SETTINGS))
}

function deepMerge(target, source) {
  if (!source || typeof source !== 'object') return target
  const output = { ...target }
  for (const [key, value] of Object.entries(source)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      output[key] = deepMerge(target?.[key] || {}, value)
    } else {
      output[key] = value
    }
  }
  return output
}

function normalizeDiacritics(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}


export function normalizeGallerySettings(rawSettings = {}) {
  const normalized = deepMerge(cloneDefaults(), rawSettings || {})
  if (normalized?.privacy && 'passwordHash' in normalized.privacy) {
    delete normalized.privacy.passwordHash
  }
  return normalized
}

export function slugifyGalleryName(name) {
  const normalized = normalizeDiacritics(name).toLowerCase().trim()
  const slug = normalized
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'galerie'
}

export function createGallerySlug(name, dateValue = null) {
  return generateSlug(name, dateValue)
}


function inferDurationKeyFromDates(startDate, expiryDate) {
  if (!startDate || !expiryDate) return DEFAULT_STORAGE_DURATION
  const start = new Date(startDate)
  const end = new Date(expiryDate)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return DEFAULT_STORAGE_DURATION
  const monthsDiff = Math.max(1, Math.round((end.getTime() - start.getTime()) / (30 * 24 * 3600000)))
  let closest = STORAGE_DURATION_OPTIONS[0]
  for (const option of STORAGE_DURATION_OPTIONS) {
    if (!option.months) continue
    if (Math.abs(option.months - monthsDiff) < Math.abs(closest.months - monthsDiff)) {
      closest = option
    }
  }
  return closest.key
}


export function buildGalleryFormState(gallery = null) {
  const settings = normalizeGallerySettings(gallery?.settings || {})

  const shootDate = toDateInputValue(gallery?.dataEveniment)
  const storeUntil = toDateInputValue(gallery?.dataExpirare)
  const storageMode = 'lifetime'
  // Empty for a new gallery: the form then shows the default of the plan.
  const storageDuration = !gallery
    ? ''
    : storeUntil
      ? inferDurationKeyFromDates(gallery?.createdAt?.toDate?.() || gallery?.data || null, gallery?.dataExpirare || null)
      : UNLIMITED_DURATION

  return {
    galleryName: gallery?.nume || '',
    category: String(gallery?.categoria || '').trim(),
    shootDate,
    storageMode,
    storageDuration,
    storeUntil,
    settings,
    privacyPassword: '',
    gridLayout: gallery?.gridLayout || '4col',
  }
}

export async function buildGalleryPayload({
  formState,
  mode,
  existingGallery = null,
  ownerUid,
  ownerName,
  isPaid = false,
}) {
  const settings = normalizeGallerySettings(formState?.settings || {})
  const privacyPassword = String(formState?.privacyPassword || '').trim()
  const wasPasswordProtected = existingGallery?.settings?.privacy?.passwordProtected === true
  if (settings.privacy.passwordProtected && !privacyPassword && (mode === 'create' || !wasPasswordProtected)) {
    throw new Error('Introdu o parolă pentru galeria protejată.')
  }

  const limitEnabled = !!settings.favorites.limitSelectedPhotos
  const maxSelected = Math.max(0, Number(settings.favorites.maxSelectedPhotos || 0))

  // An untouched date stays exactly as it is, whatever the plan allows today.
  const existingDay = mode === 'create' ? '' : toDateInputValue(existingGallery?.dataExpirare)
  const keepsExistingDate = Boolean(existingDay) && formState.storeUntil === existingDay
  const existingDate = keepsExistingDate
    ? (existingGallery.dataExpirare?.toDate?.() || new Date(existingGallery.dataExpirare))
    : null
  const expiryIso = keepsExistingDate ? existingDate.toISOString() : resolveStoreUntil({
    isPaid,
    storageMode: formState.storageMode,
    storageDuration: formState.storageDuration,
    shootDate: formState.shootDate,
    storeUntil: formState.storeUntil,
  })

  const payload = {
    nume: String(formState.galleryName || '').trim(),
    categoria: String(formState.category || '').trim() || null,
    dataEveniment: formState.shootDate ? new Date(formState.shootDate).toISOString() : null,
    dataExpirare: expiryIso,
    dataExpirareTs: expiryIso ? new Date(expiryIso) : null,
    storageDuration: formState.storeUntil ? CUSTOM_DURATION : effectiveStorageDuration(formState.storageDuration, isPaid),
    settings,
    gridLayout: formState.gridLayout || '4col',

    // Compatibility fields already consumed in existing flows.
    numeSelectieClient: settings.favorites.favoritesName || 'Selecție fotografii',
    limitSelectie: limitEnabled ? maxSelected : null,
    maxSelectie: limitEnabled ? maxSelected : null,
    allowOriginalDownloads: !!settings.main.allowOriginalDownloads,
  }

  if (mode === 'create') {
    payload.slug = createGallerySlug(payload.nume, payload.dataEveniment)
    payload.userId = ownerUid
    payload.userName = ownerName || 'Fotograf'
    payload.poze = 0
    payload.data = new Date().toISOString()
    payload.createdAt = new Date()
    payload.status = 'active'
    payload.statusActiv = true
  }

  return {
    payload,
    privacyPassword,
  }
}
