import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { tt, useLocale } from '../i18n'
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom'
import imageCompression from 'browser-image-compression'
import { increment } from 'firebase/firestore'
import './Dashboard.css'
import { useUserSubscription } from '../hooks/useUserSubscription'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { 
  Check,
  Instagram, 
  Mail, 
  MessageCircle, 
  Layout, 
  Palette,
  BarChart3, 
  FileText, 
  Settings as SettingsIcon 
} from 'lucide-react'
import AdminGalleryTable from './AdminGalleryTable'
import GalleryDetailView from './GalleryDetailView'
import Settings from '../pages/Settings'
import SubscriptionSection from './SubscriptionSection'
import SiteEditor from './SiteEditor'
import LaunchChecklist from './LaunchChecklist'
import { trackEvent } from '../services/analytics'
import MinaHelpAssistant from './MinaHelpAssistant'
import { getGalleryPublicUrl } from '../utils/publicLinks'
import { resolveActiveFolderId } from '../modules/galleries/folder-visibility'
import './DashboardFineArt.css'
import { FirstStepsPill } from './FirstSteps'
import { markFirstStep, useFirstSteps } from '../hooks/useFirstSteps'
import { pickStepGallery } from '../modules/onboarding/first-steps'
import { useFileDrop } from '../hooks/useFileDrop'
import { splitAlreadyUploaded } from '../modules/media/upload-dedupe'
import { orderForUpload, queueProgressPercent, uploadBaseName, waitingFolderNames, withUploadedPhoto, withoutQueuedFiles } from '../modules/media/upload-queue'
import { findFolderByName } from '../modules/media/dropped-folders'
import {
  COMPRESSION_CONCURRENCY,
  UPLOAD_CONCURRENCY,
  createLimiter,
  createSingleFlight,
  runPool,
} from '../modules/media/upload-pool'
import {
  PRESIGN_MAX_AGE_MS,
  fetchWithRateLimitRetry,
  needsFreshPresign,
  summarizeFailedNames,
  withRetry,
} from '../modules/media/upload-resilience'

const {
  auth: authService,
  galleries: galleriesService,
  media: mediaService,
  sites: sitesService,
} = getAppServices()

// Three sections; each groups pages that used to be separate menu items.
// `target` is the page a section opens on. Old ?tab= links keep working.
const SIDEBAR_TABS = [
  { key: 'galerii', label: 'Galerii', mobileLabel: 'Galerii', icon: Layout, target: 'galerii' },
  { key: 'brand', label: 'Brand', mobileLabel: 'Brand', icon: Palette, target: 'card' },
  { key: 'cont', label: 'Cont', mobileLabel: 'Cont', icon: SettingsIcon, target: 'abonament', secondaryStart: true },
]
const NAV_KEY_BY_TAB = {
  galerii: 'galerii', trash: 'galerii',
  card: 'brand', site: 'brand',
  abonament: 'cont', setari: 'cont',
}
// The presentation-site editor is hidden for launch; old links to it open Brand.
const TAB_ALIASES = { brand: 'card', cont: 'abonament', site: 'card' }
const SUB_TABS = {
  cont: [
    { tab: 'abonament', label: 'Plan' },
    { tab: 'setari', section: 'billing', label: 'Facturare' },
    { tab: 'setari', section: 'account', label: 'Detalii cont' },
    { tab: 'setari', section: 'security', label: 'Securitate' },
  ],
}
const TRASH_RETENTION_DAYS = 30
const ACTIVE_GALLERY_STORAGE_KEY = 'mina_active_gallery_id'
const MEDIUM_MAX_DIMENSION = 2048
const MEDIUM_QUALITY = 0.90
const THUMB_MAX_DIMENSION = 800
const THUMB_QUALITY = 0.92
const CARD_LOGO_PATH = (userId) => `branding/${userId}/logo.png`
const DEFAULT_FOLDER_ID = 'default'
const MINA_ASSISTANT_ENABLED = import.meta.env.VITE_MINA_ASSISTANT_ENABLED !== 'false'

function Dashboard({ user, onLogout, initialTab, theme, setTheme }) {
  // Files dropped where the dashboard does not take them must never make the
  // browser open each one in a new tab (7 Dec 2026: 1700 tabs).
  useFileDrop()
  // Re-render the whole dashboard when the language changes.
  useLocale()
  const navigate = useNavigate()
  const location = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = location.pathname === '/settings' ? 'setari' : (searchParams.get('tab') || initialTab || 'galerii')
  const activeTab = TAB_ALIASES[rawTab] || rawTab
  const activeNavKey = NAV_KEY_BY_TAB[activeTab] || 'galerii'
  const settingsSection = ['account', 'billing', 'security'].includes(searchParams.get('section'))
    ? searchParams.get('section')
    : 'account'
  const [galerii, setGalerii] = useState([])
  const [loading, setLoading] = useState(true)
  const [galerieActiva, setGalerieActiva] = useState(null)
  const [restoringGallery, setRestoringGallery] = useState(() => {
    try { return !!localStorage.getItem(ACTIVE_GALLERY_STORAGE_KEY) } catch (_) { return false }
  })
  const [pozeGalerie, setPozeGalerie] = useState([])
  const [loadingPoze, setLoadingPoze] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploading, setUploading] = useState(false)
  const [uploadedCount, setUploadedCount] = useState(0)
  const [uploadTotalCount, setUploadTotalCount] = useState(0)
  const [uploadedBytes, setUploadedBytes] = useState(0)
  const [uploadStartedAt, setUploadStartedAt] = useState(null)
  const [galleryFolders, setGalleryFolders] = useState([])
  const [loadingFolders, setLoadingFolders] = useState(false)
  const [activeFolderId, setActiveFolderId] = useState(DEFAULT_FOLDER_ID)
  const [showPaymentSuccess, setShowPaymentSuccess] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [emailVerified, setEmailVerified] = useState(user?.emailVerified === true)
  const [verificationStatus, setVerificationStatus] = useState('idle')
  const userMenuRef = useRef(null)
  const mobileNavRef = useRef(null)

  const { userPlan, storageLimit, loading: planLoading, checkAccess } = useUserSubscription(user?.uid)

  useEffect(() => {
    setEmailVerified(user?.emailVerified === true)
  }, [user?.emailVerified])

  const resendVerificationEmail = async () => {
    setVerificationStatus('sending')
    try {
      await authService.sendVerificationEmail()
      setVerificationStatus('sent')
    } catch (error) {
      console.error('Verification email failed:', error)
      setVerificationStatus('error')
    }
  }

  const refreshVerificationStatus = async () => {
    setVerificationStatus('checking')
    try {
      const refreshedUser = await authService.refreshCurrentUser()
      const verified = refreshedUser?.emailVerified === true
      setEmailVerified(verified)
      setVerificationStatus(verified ? 'verified' : 'not-verified')
    } catch (error) {
      console.error('Verification refresh failed:', error)
      setVerificationStatus('error')
    }
  }

  // Show success modal when returning from Stripe with ?payment=success
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (params.get('payment') === 'success') {
      setShowPaymentSuccess(true)
      navigate(location.pathname, { replace: true })
    }
  }, [location.search, location.pathname, navigate])

  // Close user dropdown on outside click
  useEffect(() => {
    if (!userMenuOpen) return
    const handler = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [userMenuOpen])

  useEffect(() => {
    if (!mobileNavOpen) return
    const handler = (e) => {
      if (mobileNavRef.current && !mobileNavRef.current.contains(e.target)) {
        setMobileNavOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    document.addEventListener('touchstart', handler)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('touchstart', handler)
    }
  }, [mobileNavOpen])

  useEffect(() => {
    setMobileNavOpen(false)
  }, [location.pathname, location.search])

  // Profile / Branding State
  const [profileData, setProfileData] = useState({
    logoUrl: '',
    numeBrand: '',
    slogan: '',
    accentColor: '#2b2a28',
    whatsapp: '',
    instagram: '',
    email: '',
    website: '',
  })
  const [profileLoading, setProfileLoading] = useState(false)
  const [profileSaving, setProfileSaving] = useState(false)
  const [cardLogoPreview, setCardLogoPreview] = useState(null)
  const [cardLogoUploading, setCardLogoUploading] = useState(false)

  const cardLogoInputRef = useRef(null)
  const fileInputRef = useRef(null)
  const metadataBackfillQueueRef = useRef(new Set())
  const suppressAutoReopenRef = useRef(false)
  const cancelUploadRef = useRef(false)
  const uploadSessionRef = useRef(0)
  // Upload queue (see modules/media/upload-queue.js): one job per pick of photos.
  const uploadQueueRef = useRef([])
  const uploadQueueRunningRef = useRef(false)
  const uploadQueueTotalRef = useRef(0)
  const [uploadFolderLabel, setUploadFolderLabel] = useState({ current: '', next: [], toDefault: false })
  const galerieActivaRef = useRef(null)
  // Keys of photos already added to the open gallery while uploading.
  const shownUploadKeysRef = useRef(new Set())
  const activeFolderIdRef = useRef(DEFAULT_FOLDER_ID)
  // Latest values for the upload queue, which runs across many renders.
  galerieActivaRef.current = galerieActiva
  activeFolderIdRef.current = activeFolderId

  const persistActiveGalleryId = useCallback((galleryId) => {
    try {
      if (galleryId) localStorage.setItem(ACTIVE_GALLERY_STORAGE_KEY, galleryId)
      else localStorage.removeItem(ACTIVE_GALLERY_STORAGE_KEY)
    } catch (_) {
    }
  }, [])

  const attachFolderCounts = useCallback((folders = [], photos = []) => {
    const counts = new Map()
    photos.forEach((photo) => {
      if (!photo?.folderId) return
      counts.set(photo.folderId, (counts.get(photo.folderId) || 0) + 1)
    })
    return folders.map((folder) => ({
      ...folder,
      _storedPhotoCount: Number(folder.photoCount || 0),
      photoCount: counts.get(folder.id) || 0,
    }))
  }, [])

  const syncFolderCounts = useCallback((galleryId, folders = [], photos = []) => {
    if (!galleryId || !folders.length) return
    const nextFolders = attachFolderCounts(folders, photos)
    setGalleryFolders(nextFolders)
  }, [attachFolderCounts])

  const normalizePhotoFolderId = useCallback(
    (folderId) => String(folderId || '').trim() || DEFAULT_FOLDER_ID,
    []
  )

  // Auto-cleanup: șterge galeriile din coș mai vechi de TRASH_RETENTION_DAYS (R2 + Firestore)
  useEffect(() => {
    if (!user?.uid) return
    const run = async () => {
      try {
        const retentionCutoff = new Date()
        retentionCutoff.setDate(retentionCutoff.getDate() - TRASH_RETENTION_DAYS)
        const ownerGalleries = await galleriesService.listOwnerGalleries(user.uid)
        const oldTrash = ownerGalleries.filter((g) => {
          if (g.status !== 'trash') return false
          const deletedAt = g.deletedAt?.toDate?.() || (g.deletedAt ? new Date(g.deletedAt) : null)
          if (!deletedAt || Number.isNaN(deletedAt.getTime())) return false
          return deletedAt < retentionCutoff
        })
        if (!oldTrash.length) return
        const idToken = await authService.getCurrentIdToken()
        for (const g of oldTrash) {
          try {
            await mediaService.deleteGalleryAssets(g.id, idToken, g.userId || user.uid)
            await galleriesService.deleteGallery(g.id)
          } catch (e) {
            console.warn('Trash cleanup failed for gallery', g.id, e)
          }
        }
      } catch (e) {
        console.warn('Trash cleanup query failed', e)
      }
    }
    run()
  }, [user?.uid])

  // Real-time listener pentru galerii
  useEffect(() => {
    if (!user?.uid) return
    const unsubscribe = galleriesService.watchOwnerGalleries(user.uid, (data) => {
      data.sort((a, b) => {
        const da = a.createdAt?.toDate?.() || (a.data ? new Date(a.data) : null) || new Date(0)
        const dbVal = b.createdAt?.toDate?.() || (b.data ? new Date(b.data) : null) || new Date(0)
        return dbVal.getTime() - da.getTime()
      })
      setGalerii(data)
      setLoading(false)
    })
    return () => unsubscribe()
  }, [user?.uid])


  // Backfill metadata o singură dată pentru galerii vechi (fără N+1 în tabelul de listă).
  useEffect(() => {
    if (!user?.uid || !galerii.length) return

    let cancelled = false

    const missingMetadata = galerii.filter((gallery) => {
      if (!gallery?.id) return false
      if (gallery.status === 'trash') return false
      const missingCover = !gallery.coverKey
      const missingStorage = typeof gallery.storageBytes !== 'number'
      const missingCount = typeof gallery.poze !== 'number'
      if (!missingCover && !missingStorage && !missingCount) return false
      return !metadataBackfillQueueRef.current.has(gallery.id)
    })

    if (!missingMetadata.length) return

    const runBackfill = async () => {
      for (const gallery of missingMetadata.slice(0, 4)) {
        if (cancelled) return

        metadataBackfillQueueRef.current.add(gallery.id)
        let success = false

        try {
          const raw = await mediaService.listGalleryPhotos(gallery.id, user.uid)
          if (cancelled) return

          const items = Array.isArray(raw)
            ? raw
            : (raw?.Contents ?? raw?.objects ?? raw?.items ?? [])

          const normalized = items
            .map((item) => ({
              key: item?.Key ?? item?.key ?? item?.name ?? '',
              size: Number(item?.size ?? item?.Size ?? 0),
            }))
            .filter((item) => item.key)

          const patch = {}

          if (!gallery.coverKey) patch.coverKey = normalized[0]?.key || ''
          if (typeof gallery.storageBytes !== 'number') {
            patch.storageBytes = normalized.reduce((sum, item) => sum + Number(item.size || 0), 0)
          }
          if (typeof gallery.poze !== 'number' || gallery.poze !== normalized.length) {
            patch.poze = normalized.length
          }

          if (Object.keys(patch).length > 0) {
            await galleriesService.updateGallery(gallery.id, patch)
          }

          success = true
        } catch (_) {
        } finally {
          if (!success) {
            metadataBackfillQueueRef.current.delete(gallery.id)
          }
        }
      }
    }

    runBackfill()

    return () => {
      cancelled = true
    }
  }, [galerii, user?.uid])

  // Update galerie activă dacă se schimbă datele în Firebase
  useEffect(() => {
    if (galerieActiva && galerii.length) {
      const updated = galerii.find((g) => g.id === galerieActiva.id)
      if (updated) setGalerieActiva(updated)
    }
  }, [galerii])


  useEffect(() => {
    const hasDefaultPhotos = pozeGalerie.some(
      (photo) => normalizePhotoFolderId(photo?.folderId) === DEFAULT_FOLDER_ID
    )
    const nextActiveFolderId = resolveActiveFolderId({
      activeFolderId,
      gallery: galerieActiva,
      folders: galleryFolders,
      hasDefaultPhotos,
    })
    if (nextActiveFolderId !== activeFolderId) setActiveFolderId(nextActiveFolderId)
  }, [activeFolderId, galerieActiva, galleryFolders, normalizePhotoFolderId, pozeGalerie])
  const closeActiveGallery = useCallback(() => {
    suppressAutoReopenRef.current = true
    setGalerieActiva(null)
    setPozeGalerie([])
    setGalleryFolders([])
    setActiveFolderId(DEFAULT_FOLDER_ID)
    setRestoringGallery(false)
    persistActiveGalleryId(null)
  }, [persistActiveGalleryId])

  // Logica încărcare poze în galerie
  const handleDeschideGalerie = useCallback(async (galerie) => {
    if (!galerie?.id) return
    suppressAutoReopenRef.current = false
    setGalerieActiva(galerie)
    setLoadingPoze(true)
    setLoadingFolders(true)
    setActiveFolderId(DEFAULT_FOLDER_ID)
    setPozeGalerie([])
    setGalleryFolders([])
    persistActiveGalleryId(galerie.id)
    try {
      const [poze, folders, photoMetadata] = await Promise.all([
        mediaService.listGalleryPhotos(galerie.id, user.uid),
        galleriesService.getFolders(galerie.id).catch(() => []),
        galleriesService.listPhotoMetadata(galerie.id).catch(() => []),
      ])

      const validFolderIds = new Set((folders || []).map((folder) => folder.id))
      const photoMetaByKey = new Map(
        (photoMetadata || [])
          .filter((meta) => meta?.key)
          .map((meta) => [meta.key, {
            folderId: validFolderIds.has(meta.folderId) ? meta.folderId : null,
            size: Number(meta?.size || 0),
            downloads: Number(meta?.downloads || 0),
          }])
      )

      const normalizedPhotos = poze
        .map((poza) => {
          const key = poza.key || poza.name || poza.Key
          if (!key) return null
          const metadata = photoMetaByKey.get(key) || null
          return {
            key,
            url: null,
            size: metadata?.size > 0 ? metadata.size : (poza.size ?? poza.Size),
            lastModified: poza.lastModified ?? poza.uploaded ?? poza.LastModified,
            folderId: metadata?.folderId || null,
            downloads: metadata?.downloads || 0,
          }
        })
        .filter(Boolean)
      setPozeGalerie(normalizedPhotos)

      syncFolderCounts(galerie.id, folders || [], photoMetadata || [])
      const hasDefaultPhotos = normalizedPhotos.some(
        (photo) => normalizePhotoFolderId(photo?.folderId) === DEFAULT_FOLDER_ID
      )
      setActiveFolderId(resolveActiveFolderId({
        activeFolderId: DEFAULT_FOLDER_ID,
        gallery: galerie,
        folders,
        hasDefaultPhotos,
      }))

      // Backfill metadata once for older galleries to avoid future N+1 listing in table rows.
      const needsBackfill = !galerie?.coverKey || typeof galerie?.storageBytes !== 'number'
      if (needsBackfill) {
        const coverKey = normalizedPhotos[0]?.key || ''
        const storageBytes = normalizedPhotos.reduce((sum, p) => sum + Number(p?.size || 0), 0)
        galleriesService.updateGallery(galerie.id, {
          coverKey,
          storageBytes,
          poze: normalizedPhotos.length,
        }).catch(() => {})
      }
    } catch (error) {
      console.error('Error loading poze:', error)
      alert(tt('dash.eroare_la_incarcarea_pozelor'))
    } finally {
      setLoadingPoze(false)
      setLoadingFolders(false)
    }
  }, [persistActiveGalleryId, syncFolderCounts, user.uid])

  const handleGalleryCreated = useCallback((galerieCreata) => {
    if (!galerieCreata?.id) return

    setGalerii((prev) => {
      const next = [galerieCreata, ...prev.filter((galerie) => galerie.id !== galerieCreata.id)]
      return next.sort((a, b) => {
        const dateA = a?.createdAt?.toDate?.() || (a?.data ? new Date(a.data) : null) || new Date(0)
        const dateB = b?.createdAt?.toDate?.() || (b?.data ? new Date(b.data) : null) || new Date(0)
        return dateB.getTime() - dateA.getTime()
      })
    })

    handleDeschideGalerie(galerieCreata)
  }, [handleDeschideGalerie])

  // Redeschide ultima galerie după refresh, fără să blocheze navigarea prin URL.
  useEffect(() => {
    if (activeTab !== 'galerii') return
    if (galerieActiva?.id) return
    if (!galerii.length) return
    if (suppressAutoReopenRef.current) {
      setRestoringGallery(false)
      return
    }

    let savedGalleryId = null
    try {
      savedGalleryId = localStorage.getItem(ACTIVE_GALLERY_STORAGE_KEY)
    } catch (_) {
    }
    if (!savedGalleryId) {
      setRestoringGallery(false)
      return
    }

    const target = galerii.find((g) => g.id === savedGalleryId && g.status === 'active')
    if (!target) {
      persistActiveGalleryId(null)
      setRestoringGallery(false)
      return
    }

    handleDeschideGalerie(target)
  }, [
    activeTab,
    galerieActiva?.id,
    galerii,
    handleDeschideGalerie,
    persistActiveGalleryId,
  ])

  // A photo that finished uploading shows up in the open gallery right away
  // (and in its folder's count), instead of only after the whole folder is done.
  const showUploadedPhoto = (galleryId, photo) => {
    if (galerieActivaRef.current?.id !== galleryId || !photo?.key) return
    if (shownUploadKeysRef.current.has(photo.key)) return
    shownUploadKeysRef.current.add(photo.key)
    setPozeGalerie((prev) => withUploadedPhoto(prev, photo))
    if (photo.folderId) {
      setGalleryFolders((folders) => folders.map((folder) => (
        folder.id === photo.folderId
          ? { ...folder, photoCount: Number(folder.photoCount || 0) + 1 }
          : folder
      )))
    }
  }

  // Logica Upload (Original + Medium + Thumb)
  // Uploads one job (photos picked for one folder). Progress is reported against
  // the whole queue; failures are collected and shown once the queue is done.
  const runUploadJob = async (job, queueState) => {
    // In file-name order, so the gallery shows them in the order they were taken.
    const files = orderForUpload(job.files)
    const jobGallery = job.gallery
    const progressPerFile = Array(files.length).fill(0)
    const uploadPartsPerFile = Array.from({ length: files.length }, () => [0, 0, 0])
    const uploadedBytesPerFile = Array.from({ length: files.length }, () => [0, 0, 0])
    let totalTransferredBytes = 0

    const syncUploadProgress = () => {
      const totalProgress = progressPerFile.reduce((sum, value) => sum + value, 0)
      setUploadProgress(queueProgressPercent(queueState.doneFiles, totalProgress, uploadQueueTotalRef.current))
    }

    const reportProgress = (fileIndex, variantIndex, percent, variantSize = 0) => {
      const safePercent = Math.max(0, Math.min(100, Number(percent) || 0))
      const safeVariantSize = Math.max(0, Number(variantSize) || 0)

      uploadPartsPerFile[fileIndex][variantIndex] = safePercent
      progressPerFile[fileIndex] = uploadPartsPerFile[fileIndex]
        .reduce((sum, value) => sum + value, 0) / 3
      syncUploadProgress()

      const nextTransferredBytes = safeVariantSize * (safePercent / 100)
      const previousTransferredBytes = uploadedBytesPerFile[fileIndex][variantIndex]
      uploadedBytesPerFile[fileIndex][variantIndex] = nextTransferredBytes
      totalTransferredBytes += nextTransferredBytes - previousTransferredBytes
      setUploadedBytes(Math.round(queueState.doneBytes + totalTransferredBytes))
    }

    const markFileUploaded = (fileIndex, variantSizes) => {
      variantSizes.forEach((variantSize, variantIndex) => {
        uploadPartsPerFile[fileIndex][variantIndex] = 100
        progressPerFile[fileIndex] = 100

        const safeVariantSize = Math.max(0, Number(variantSize) || 0)
        const previousTransferredBytes = uploadedBytesPerFile[fileIndex][variantIndex]
        uploadedBytesPerFile[fileIndex][variantIndex] = safeVariantSize
        totalTransferredBytes += safeVariantSize - previousTransferredBytes
      })

      syncUploadProgress()
      setUploadedBytes(Math.round(queueState.doneBytes + totalTransferredBytes))
      // Guard: only increment if this closure's session is still the active one.
      // This prevents stale markFileUploaded calls from a cancelled/superseded
      // upload from inflating the counter (e.g. "160/100" display bug).
      if (uploadSessionRef.current === queueState.sessionId) {
        setUploadedCount((count) => Math.min(count + 1, uploadQueueTotalRef.current))
      }
    }
    try {
      // Refreshed before every batch: a whole wedding can take longer than the
      // one hour an ID token (and a presigned URL) stays valid.
      let idToken = await authService.getCurrentIdToken()
      const uploadFolderId = job.folderId
      const explicitFolderIds = new Set(job.explicitFolderIds)
      let uploadedStorageBytes = 0
      let firstUploadedOriginal = ''
      const uploadStamp = Date.now()
      const uploadPlans = files.map((file, fileIndex) => {
        const baseName = uploadBaseName(uploadStamp, fileIndex, (file.name || 'image').replace(/[^a-zA-Z0-9.-]/g, '_'))
        const baseNameNoExt = baseName.replace(/\.[^.]+$/, '')
        return {
          file,
          fileIndex,
          origPath: `galerii/${jobGallery.id}/originals/${baseName}`,
          mediumPath: `galerii/${jobGallery.id}/medium/${baseNameNoExt}.webp`,
          thumbPath: `galerii/${jobGallery.id}/thumbnails/${baseNameNoExt}.webp`,
        }
      })
      const presignedUrlByKey = new Map()
      const workerBaseUrl = String(import.meta.env.VITE_R2_WORKER_URL || '').trim().replace(/\/+$/, '')

      // Presigned URLs are requested just before they are needed (50 photos at a
      // time, 3 files each) and renewed before their one-hour expiry.
      const PRESIGN_FILES_PER_REQUEST = 50
      let presignedUntilIndex = 0
      let presignedAt = 0
      const presignPlans = async (plans) => {
        if (!workerBaseUrl || !plans.length) return
        const presignFiles = plans.flatMap(({ file, origPath, mediumPath, thumbPath }) => ([
          { key: origPath, contentType: file.type || 'image/jpeg', maxBytes: file.size },
          { key: mediumPath, contentType: 'image/webp', maxBytes: file.size },
          { key: thumbPath, contentType: 'image/webp', maxBytes: file.size },
        ]))
        try {
          const response = await fetchWithRateLimitRetry(() => fetch(`${workerBaseUrl}/presign`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({
              galleryId: jobGallery.id,
              files: presignFiles,
            }),
          }))

          if (!response.ok) {
            throw new Error(`Presign failed (${response.status})`)
          }

          const payload = await response.json().catch(() => ({}))
          const urls = Array.isArray(payload?.urls) ? payload.urls : []
          urls.forEach(({ key, url, contentType }) => {
            if (key && url) presignedUrlByKey.set(key, { url, contentType: contentType || '' })
          })
        } catch (error) {
          plans.forEach(({ origPath, mediumPath, thumbPath }) => {
            presignedUrlByKey.delete(origPath)
            presignedUrlByKey.delete(mediumPath)
            presignedUrlByKey.delete(thumbPath)
          })
          console.warn('Presigned upload unavailable, falling back to Worker PUT.', error)
        }
      }

      // One photo that fails (after one retry) is skipped and listed at the end,
      // instead of stopping the whole upload.
      const failedUploads = []
      let uploadedFileCount = 0
      const uploadFileSafely = async (plan, uploadFile) => {
        try {
          return await withRetry(() => uploadFile(plan), {
            attempts: 2,
            delayMs: 2000,
            shouldRetry: () => !cancelUploadRef.current,
          })
        } catch (error) {
          console.error('Upload failed:', plan.file?.name, error)
          failedUploads.push({ name: plan.file?.name || '', message: String(error?.message || error) })
          // Remove whatever reached storage for this photo, so a failed photo does
          // not show up later as an unrecorded copy. Best effort; the nightly
          // storage check removes any leftover duplicate as well.
          if (workerBaseUrl) {
            await Promise.all([plan.origPath, plan.mediumPath, plan.thumbPath].map((path) => (
              fetch(`${workerBaseUrl}/${path}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${idToken}` },
              }).catch(() => null)
            )))
          }
          return null
        }
      }

      // Continuous pool: UPLOAD_CONCURRENCY photos in flight; when one finishes
      // the next starts. Web-size copies are made a few at a time.
      const compressionLimiter = createLimiter(COMPRESSION_CONCURRENCY)
      const presignOnce = createSingleFlight()
      let lowestUploadedIndex = Number.POSITIVE_INFINITY
      let missedPhotoCountUpdates = 0
      const presignIsNeeded = (index) => needsFreshPresign({
        batchEnd: index + 1,
        presignedUntilIndex,
        presignedAt,
        now: Date.now(),
      })
      const ensurePresigned = async (index) => {
        for (let attempt = 0; attempt < 3 && presignIsNeeded(index); attempt += 1) {
          await presignOnce(async () => {
            if (!presignIsNeeded(index)) return
            const stale = presignedAt > 0 && (Date.now() - presignedAt) > PRESIGN_MAX_AGE_MS
            const start = stale ? index : Math.min(presignedUntilIndex, index)
            const chunkEnd = Math.min(uploadPlans.length, Math.max(start + PRESIGN_FILES_PER_REQUEST, index + 1))
            await presignPlans(uploadPlans.slice(start, chunkEnd))
            presignedUntilIndex = chunkEnd
            presignedAt = Date.now()
          })
        }
      }

      await runPool(uploadPlans, UPLOAD_CONCURRENCY, async (plan, index) => {
        idToken = await authService.getCurrentIdToken()
        await ensurePresigned(index)
        const result = await uploadFileSafely(plan, async ({ file, fileIndex, origPath, mediumPath, thumbPath }) => {

            const { mediumFile, thumbFile } = await compressionLimiter(async () => {
              const medium = await imageCompression(file, {
                maxWidthOrHeight: MEDIUM_MAX_DIMENSION,
                fileType: 'image/webp',
                initialQuality: MEDIUM_QUALITY,
                useWebWorker: true,
              })
              const thumb = await imageCompression(medium || file, {
                maxWidthOrHeight: THUMB_MAX_DIMENSION,
                fileType: 'image/webp',
                initialQuality: THUMB_QUALITY,
                useWebWorker: true,
              })
              return { mediumFile: medium, thumbFile: thumb }
            })
            const variantSizes = [
              Number(file.size || 0),
              Number(mediumFile?.size || 0),
              Number(thumbFile?.size || 0),
            ]

            const uploadVariant = async (variantFile, targetPath, variantIndex) => {
              const presignedEntry = presignedUrlByKey.get(targetPath)
              if (presignedEntry) {
                const { url: presignedUrl, contentType: presignedContentType } = typeof presignedEntry === 'object'
                  ? presignedEntry
                  : { url: presignedEntry, contentType: variantFile.type || 'application/octet-stream' }
                const putResponse = await fetch(presignedUrl, {
                  method: 'PUT',
                  headers: { 'Content-Type': presignedContentType || variantFile.type || 'application/octet-stream' },
                  body: variantFile,
                })
                if (!putResponse.ok) {
                  throw new Error(`Presigned upload failed (${putResponse.status})`)
                }
                // Confirm upload server-side: worker checks size and type, deletes if violation
                try {
                  const confirmResponse = await fetchWithRateLimitRetry(() => fetch(`${workerBaseUrl}/confirm-upload`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` },
                    body: JSON.stringify({ key: targetPath, contentType: presignedContentType }),
                  }))
                  if (!confirmResponse.ok) {
                    throw new Error(`Confirm upload failed (${confirmResponse.status})`)
                  }
                } catch (confirmErr) {
                  throw new Error(`Upload validation failed: ${confirmErr.message}`)
                }
                reportProgress(fileIndex, variantIndex, 100, variantSizes[variantIndex])
                return targetPath
              }

              return mediaService.uploadPhoto(
                variantFile,
                jobGallery.id,
                user.uid,
                (p) => reportProgress(fileIndex, variantIndex, p, variantSizes[variantIndex]),
                targetPath,
                idToken,
              )
            }

            await Promise.all([
              uploadVariant(file, origPath, 0),
              uploadVariant(mediumFile, mediumPath, 1),
              uploadVariant(thumbFile, thumbPath, 2),
            ])
            markFileUploaded(fileIndex, variantSizes)

            const storedSize = variantSizes.reduce((sum, value) => sum + Number(value || 0), 0)
            await galleriesService.upsertPhotoMetadata(jobGallery.id, origPath, {
              folderId: uploadFolderId,
              size: storedSize,
              lastModified: file.lastModified ? new Date(file.lastModified) : null,
              createdAt: new Date(),
            })
            showUploadedPhoto(jobGallery.id, {
              key: origPath,
              url: null,
              size: storedSize,
              lastModified: new Date(),
              folderId: uploadFolderId === DEFAULT_FOLDER_ID ? null : uploadFolderId,
              downloads: 0,
            })
            // Several photos finish at once; a busy gallery document must not fail a
            // photo that is already stored. Missed counts are added at the end.
            await galleriesService.updateGallery(jobGallery.id, { poze: increment(1) })
              .catch(() => { missedPhotoCountUpdates += 1 })

            return {
              uploadedSize: Number(file.size || 0) + Number(mediumFile.size || 0) + Number(thumbFile.size || 0),
              originalPath: origPath,
            }
        })
        if (!result) return
        uploadedFileCount += 1
        uploadedStorageBytes += result.uploadedSize
        // The cover is the first photo in the folder's order, not the first to finish.
        if (index < lowestUploadedIndex) {
          lowestUploadedIndex = index
          firstUploadedOriginal = result.originalPath
        }
      }, { shouldStop: () => cancelUploadRef.current })
      if (missedPhotoCountUpdates > 0) {
        await galleriesService.updateGallery(jobGallery.id, { poze: increment(missedPhotoCountUpdates) }).catch(() => {})
      }

      if (explicitFolderIds.has(uploadFolderId)) {
        await galleriesService.incrementFolderPhotoCount(jobGallery.id, uploadFolderId, uploadedFileCount).catch(() => {})
      }

      // increment(): several jobs in a row must add up, not overwrite each other.
      const galleryUpdate = { storageBytes: increment(uploadedStorageBytes) }
      if (!jobGallery?.coverKey && !queueState.coverSet.has(jobGallery.id) && firstUploadedOriginal) {
        galleryUpdate.coverKey = firstUploadedOriginal
        queueState.coverSet.add(jobGallery.id)
      }
      await galleriesService.updateGallery(jobGallery.id, galleryUpdate)
      if (uploadedStorageBytes > 0 && !cancelUploadRef.current) {
        trackEvent('photos_uploaded', {
          photo_count: files.length,
          total_megabytes: Math.round((uploadedStorageBytes / (1024 * 1024)) * 10) / 10,
          folder_type: uploadFolderId === DEFAULT_FOLDER_ID ? 'default' : 'custom',
        })
      }
      return { uploadedFileCount, uploadedBytes: totalTransferredBytes, failedUploads }
    } catch (error) {
      console.error('Error uploading:', error)
      return { uploadedFileCount: 0, uploadedBytes: totalTransferredBytes, failedUploads: [], error }
    }
  }

  // Panel text (current folder, folders waiting) and whether any queued photos go
  // to the first folder, which only then needs its tab while uploading.
  const refreshUploadLabel = () => {
    const [current, ...waiting] = uploadQueueRef.current
    setUploadFolderLabel({
      current: current?.folderName || '',
      next: waitingFolderNames(waiting, current?.folderName || ''),
      toDefault: uploadQueueRef.current.some((job) => job.folderId === DEFAULT_FOLDER_ID),
    })
  }

  // Runs queued jobs one after another until the queue is empty or Stop is pressed.
  const processUploadQueue = async () => {
    if (uploadQueueRunningRef.current) return
    uploadQueueRunningRef.current = true
    cancelUploadRef.current = false
    const sessionId = ++uploadSessionRef.current
    const queueState = { sessionId, doneFiles: 0, doneBytes: 0, coverSet: new Set() }
    const allFailed = []
    let okCount = 0
    let hadError = false
    setUploading(true)
    setUploadProgress(0)
    setUploadedCount(0)
    setUploadedBytes(0)
    setUploadStartedAt(Date.now())
    try {
      while (uploadQueueRef.current.length > 0 && !cancelUploadRef.current) {
        const job = uploadQueueRef.current[0]
        refreshUploadLabel()
        const result = await runUploadJob(job, queueState)
        uploadQueueRef.current.shift()
        queueState.doneFiles += job.files.length
        queueState.doneBytes += Number(result.uploadedBytes || 0)
        okCount += result.uploadedFileCount
        allFailed.push(...result.failedUploads)
        if (result.error) hadError = true
        // Show the finished folder's photos right away, keeping the folder the
        // photographer is looking at now.
        const openGallery = galerieActivaRef.current
        if (openGallery?.id === job.gallery.id) {
          const keepFolderId = activeFolderIdRef.current
          await handleDeschideGalerie(openGallery)
          setActiveFolderId(keepFolderId)
        }
      }
      if (allFailed.length > 0) {
        const { shown, rest } = summarizeFailedNames(allFailed)
        alert(tt('dash.upload_partial', {
          ok: okCount,
          total: okCount + allFailed.length,
          failed: allFailed.length,
          names: rest > 0 ? tt('dash.upload_partial_names_more', { names: shown, rest }) : shown,
        }))
      } else if (hadError) {
        alert(tt('dash.eroare_la_upload'))
      }
    } finally {
      uploadQueueRef.current = []
      uploadQueueTotalRef.current = 0
      uploadQueueRunningRef.current = false
      if (uploadSessionRef.current === sessionId) {
        setUploading(false)
        setUploadProgress(0)
        setUploadedCount(0)
        setUploadTotalCount(0)
        setUploadedBytes(0)
        setUploadStartedAt(null)
        setUploadFolderLabel({ current: '', next: [], toDefault: false })
      }
    }
  }

  // Picking photos (button, folder menu or drag and drop) adds a job to the
  // queue for the folder open right now; the queue starts if it is idle.
  const handleUploadPoze = async (e) => {
    const input = e?.target
    let files = Array.from(input?.files || [])
    if (input) input.value = ''
    if (!files.length || !galerieActiva) return
    if (!emailVerified) {
      alert(tt('dash.confirma_adresa_de_email_inainte'))
      return
    }
    // The folder is fixed now, at the moment of picking.
    const explicitFolderIds = galleryFolders.map((folder) => folder.id)
    const hasExplicitFolders = explicitFolderIds.length > 0
    const folderId = hasExplicitFolders
      ? ((activeFolderId === DEFAULT_FOLDER_ID || explicitFolderIds.includes(activeFolderId))
        ? activeFolderId
        : (galleryFolders[0]?.id || DEFAULT_FOLDER_ID))
      : DEFAULT_FOLDER_ID
    const folderName = folderId === DEFAULT_FOLDER_ID
      ? (String(galerieActiva?.defaultFolderName || '').trim() || tt('gallery.default_folder'))
      : (galleryFolders.find((folder) => folder.id === folderId)?.name || '')

    // Resuming an interrupted upload: photos already in the gallery (same name
    // and modification time) are skipped, so nothing is uploaded twice. Photos
    // already waiting in the queue are skipped as well.
    const existingPhotos = await galleriesService.listPhotoMetadata(galerieActiva.id).catch(() => [])
    const { fresh: notStored, duplicates } = splitAlreadyUploaded(files, existingPhotos)
    const { fresh, repeated } = withoutQueuedFiles(notStored, uploadQueueRef.current)
    const skipped = duplicates.length + repeated.length
    if (skipped > 0) {
      if (fresh.length === 0) {
        alert(tt('dash.upload_all_already_there', { n: skipped }))
        return
      }
      if (!window.confirm(tt('dash.upload_skip_already_there', { dup: skipped, fresh: fresh.length }))) {
        return
      }
    }
    files = fresh

    uploadQueueRef.current.push({
      gallery: galerieActiva,
      folderId,
      folderName,
      explicitFolderIds,
      files,
    })
    uploadQueueTotalRef.current += files.length
    setUploadTotalCount(uploadQueueTotalRef.current)
    if (uploadQueueRunningRef.current) {
      refreshUploadLabel()
      return
    }
    processUploadQueue()
  }

  // Folders dragged from Finder (planned in dropped-folders.js). Each group goes
  // to the gallery folder with the same name, created when missing; a group
  // without a name goes to the folder open right now, like picked photos.
  const handleDropFolders = async (groups) => {
    const gallery = galerieActiva
    if (!gallery) return
    if (!groups?.length) {
      alert(tt('dash.drop_no_photos'))
      return
    }
    if (!emailVerified) {
      alert(tt('dash.confirma_adresa_de_email_inainte'))
      return
    }
    const defaultName = String(gallery?.defaultFolderName || '').trim()
    const openFolderIds = galleryFolders.map((folder) => folder.id)
    const openFolderId = openFolderIds.length > 0
      ? ((activeFolderId === DEFAULT_FOLDER_ID || openFolderIds.includes(activeFolderId))
        ? activeFolderId
        : (galleryFolders[0]?.id || DEFAULT_FOLDER_ID))
      : DEFAULT_FOLDER_ID
    const openFolderName = openFolderId === DEFAULT_FOLDER_ID
      ? (defaultName || tt('gallery.default_folder'))
      : (galleryFolders.find((folder) => folder.id === openFolderId)?.name || '')
    // The first folder only matches by name once the photographer has named it.
    const knownFolders = defaultName
      ? [{ id: DEFAULT_FOLDER_ID, name: defaultName }, ...galleryFolders]
      : [...galleryFolders]

    // Where each group goes (folders still to create have no id yet).
    const planned = groups.map((group) => {
      if (!group.folderName) return { ...group, folderId: openFolderId, targetName: openFolderName }
      const match = findFolderByName(group.folderName, knownFolders)
      if (match) return { ...group, folderId: match.id, targetName: match.name }
      if (group.exactOnly) return { ...group, folderId: openFolderId, targetName: openFolderName }
      return { ...group, folderId: null, targetName: String(group.folderName).trim() }
    })

    // Same rule as picked photos: photos already in the gallery or in the queue are skipped.
    const existingPhotos = await galleriesService.listPhotoMetadata(gallery.id).catch(() => [])
    const pendingJobs = [...uploadQueueRef.current]
    let skipped = 0
    let freshTotal = 0
    for (const group of planned) {
      const { fresh: notStored, duplicates } = splitAlreadyUploaded(group.files, existingPhotos)
      const { fresh, repeated } = withoutQueuedFiles(notStored, pendingJobs)
      group.files = fresh
      skipped += duplicates.length + repeated.length
      freshTotal += fresh.length
      pendingJobs.push({ files: fresh })
    }
    if (skipped > 0) {
      if (freshTotal === 0) {
        alert(tt('dash.upload_all_already_there', { n: skipped }))
        return
      }
      if (!window.confirm(tt('dash.upload_skip_already_there', { dup: skipped, fresh: freshTotal }))) {
        return
      }
    }

    // Missing folders are created now, in the order they were dropped.
    let folders = [...galleryFolders]
    const createdByName = new Map()
    for (const group of planned) {
      if (group.folderId || group.files.length === 0) continue
      const key = group.targetName.toLowerCase()
      if (createdByName.has(key)) {
        group.folderId = createdByName.get(key).id
        continue
      }
      try {
        const created = await galleriesService.createFolder(gallery.id, { name: group.targetName })
        const folder = { ...created, photoCount: 0 }
        folders = [...folders, folder]
        createdByName.set(key, folder)
        group.folderId = folder.id
        group.targetName = folder.name
        if (galerieActivaRef.current?.id === gallery.id) {
          setGalleryFolders((prev) => [...prev, folder])
        }
      } catch (error) {
        console.error('Error creating dropped folder:', error)
        alert(tt('dash.drop_folder_failed', { name: group.targetName }))
      }
    }

    const explicitFolderIds = folders.map((folder) => folder.id)
    let queued = 0
    for (const group of planned) {
      if (!group.folderId || group.files.length === 0) continue
      uploadQueueRef.current.push({
        gallery,
        folderId: group.folderId,
        folderName: group.targetName,
        explicitFolderIds,
        files: group.files,
      })
      queued += group.files.length
    }
    if (queued === 0) return
    uploadQueueTotalRef.current += queued
    setUploadTotalCount(uploadQueueTotalRef.current)
    if (uploadQueueRunningRef.current) {
      refreshUploadLabel()
      return
    }
    processUploadQueue()
  }

  const handleCancelUpload = () => {
    cancelUploadRef.current = true
    // Stop also drops the folders still waiting; the photo in progress finishes or is cleaned up.
    uploadQueueRef.current = uploadQueueRef.current.slice(0, 1)
  }

  const handleDeletePoza = async (pozaKey) => {
    if (!window.confirm(tt('dash.stergi_aceasta_poza'))) return
    try {
      const removedPhoto = pozeGalerie.find((p) => p.key === pozaKey)
      const idToken = await authService.getCurrentIdToken()
      await mediaService.deletePhoto(pozaKey, idToken)

      if (galerieActiva?.id) {
        await galleriesService.deletePhotoMetadata(galerieActiva.id, pozaKey)
        if (galleryFolders.some((folder) => folder.id === removedPhoto?.folderId)) {
          await galleriesService.incrementFolderPhotoCount(galerieActiva.id, removedPhoto.folderId, -1).catch(() => {})
        }
      }

      const nextPhotos = pozeGalerie.filter((p) => p.key !== pozaKey)
      setPozeGalerie(nextPhotos)

      if (galerieActiva?.id) {
        await syncFolderCounts(galerieActiva.id, galleryFolders, nextPhotos)

        const nextCoverKey = galerieActiva?.coverKey === pozaKey ? (nextPhotos[0]?.key || '') : (galerieActiva?.coverKey || '')
        const currentPhotoCount = Number(galerieActiva?.poze ?? pozeGalerie.length ?? 0)
        const currentBytes = Number(galerieActiva?.storageBytes || 0)
        const removedBytes = Number(removedPhoto?.size || 0)
        await galleriesService.updateGallery(galerieActiva.id, {
          poze: Math.max(0, currentPhotoCount - 1),
          storageBytes: Math.max(0, currentBytes - removedBytes),
          coverKey: nextCoverKey,
        })
      }
    } catch (error) {
      console.error('Error:', error)
      alert(tt('dash.eroare_la_stergere'))
    }
  }


  const handleBatchDeletePoza = async (pozaKeys) => {
    if (!pozaKeys || pozaKeys.length === 0) return
    if (!window.confirm(tt('dash.stergi_pozakeys_length_pozakeys_length', { v0: pozaKeys.length, v1: pozaKeys.length === 1 ? tt('common.photo') : tt('common.photos') }))) return
    for (const pozaKey of pozaKeys) {
      try {
        const removedPhoto = pozeGalerie.find((p) => p.key === pozaKey)
        const idToken = await authService.getCurrentIdToken()
        await mediaService.deletePhoto(pozaKey, idToken)

        if (galerieActiva?.id) {
          await galleriesService.deletePhotoMetadata(galerieActiva.id, pozaKey)
          if (galleryFolders.some((folder) => folder.id === removedPhoto?.folderId)) {
            await galleriesService.incrementFolderPhotoCount(galerieActiva.id, removedPhoto.folderId, -1).catch(() => {})
          }
        }

        setPozeGalerie((prev) => prev.filter((p) => p.key !== pozaKey))

        if (galerieActiva?.id) {
          const nextCoverKey = galerieActiva?.coverKey === pozaKey
            ? (pozeGalerie.filter((p) => p.key !== pozaKey)[0]?.key || '')
            : (galerieActiva?.coverKey || '')
          const currentPhotoCount = Number(galerieActiva?.poze ?? pozeGalerie.length ?? 0)
          const currentBytes = Number(galerieActiva?.storageBytes || 0)
          const removedBytes = Number(removedPhoto?.size || 0)
          await galleriesService.updateGallery(galerieActiva.id, {
            poze: Math.max(0, currentPhotoCount - 1),
            storageBytes: Math.max(0, currentBytes - removedBytes),
            coverKey: nextCoverKey,
          })
        }
      } catch (error) {
        console.error('Error deleting photo:', pozaKey, error)
      }
    }
    if (galerieActiva?.id) {
      await syncFolderCounts(galerieActiva.id, galleryFolders, pozeGalerie.filter((p) => !pozaKeys.includes(p.key)))
    }
  }

  // The name comes from the inline field in GalleryDetailView (no browser prompt).
  // Returns true when the folder was created, so the field can close.
  const handleCreateFolder = async (rawName) => {
    if (!galerieActiva?.id) return false
    const name = String(rawName || '').trim()
    if (!name) return false

    try {
      const createdFolder = await galleriesService.createFolder(galerieActiva.id, { name })
      setGalleryFolders((prev) => [...prev, { ...createdFolder, photoCount: 0 }])
      setActiveFolderId(createdFolder.id)
      return true
    } catch (error) {
      console.error('Error creating folder:', error)
      alert(tt('dash.nu_am_putut_crea_folderul'))
      return false
    }
  }

  const handleRenameFolder = async (folderId, nextName) => {
    if (!galerieActiva?.id || !folderId) return
    const name = String(nextName || '').trim()
    if (!name) {
      throw new Error(tt('dash.numele_folderului_este_obligatoriu'))
    }

    try {
      if (folderId === DEFAULT_FOLDER_ID) {
        await galleriesService.updateGallery(galerieActiva.id, { defaultFolderName: name })
        setGalerieActiva((prev) => (
          prev?.id === galerieActiva.id
            ? { ...prev, defaultFolderName: name }
            : prev
        ))
        setGalerii((prev) => prev.map((gallery) => (
          gallery.id === galerieActiva.id
            ? { ...gallery, defaultFolderName: name }
            : gallery
        )))
        return
      }

      await galleriesService.updateFolder(galerieActiva.id, folderId, { name })
      setGalleryFolders((prev) => prev.map((folder) => (
        folder.id === folderId
          ? { ...folder, name }
          : folder
      )))
    } catch (error) {
      console.error('Error renaming folder:', error)
      alert(tt('dash.nu_am_putut_redenumi_folderul'))
      throw error
    }
  }

  const handleReorderFolders = async (draggedFolderId, targetFolderId, insertPosition = 'before') => {
    if (!galerieActiva?.id || !draggedFolderId || !targetFolderId || draggedFolderId === targetFolderId) return

    const sourceIndex = galleryFolders.findIndex((folder) => folder.id === draggedFolderId)
    if (sourceIndex === -1) return

    const nextFolders = [...galleryFolders]
    const [movedFolder] = nextFolders.splice(sourceIndex, 1)
    const targetIndex = nextFolders.findIndex((folder) => folder.id === targetFolderId)
    if (targetIndex === -1) return

    const insertionIndex = insertPosition === 'after' ? targetIndex + 1 : targetIndex
    nextFolders.splice(insertionIndex, 0, movedFolder)

    setGalleryFolders(nextFolders)
    try {
      await galleriesService.reorderFolders(
        galerieActiva.id,
        nextFolders.map((folder) => folder.id)
      )
    } catch (error) {
      console.error('Error reordering folders:', error)
      await handleDeschideGalerie(galerieActiva)
      alert(tt('dash.nu_am_putut_reordona_folderele'))
      throw error
    }
  }

  const handleDeleteFolder = async (folderId) => {
    if (!galerieActiva?.id || !folderId || folderId === DEFAULT_FOLDER_ID) return
    const folder = galleryFolders.find((f) => f.id === folderId)
    const folderName = folder?.name || 'Acest folder'
    const photosInFolder = pozeGalerie.filter((photo) => photo.folderId === folderId)

    if (!window.confirm(tt('dash.foldername_stergi_folderul_si_photosinfolder', { v0: folderName, v1: photosInFolder.length }))) return

    try {
      const idToken = await authService.getCurrentIdToken()
      const deletedKeys = new Set()
      let removedBytes = 0
      const failedKeys = []

      for (const photo of photosInFolder) {
        try {
          await mediaService.deletePhoto(photo.key, idToken)
          await galleriesService.deletePhotoMetadata(galerieActiva.id, photo.key)
          deletedKeys.add(photo.key)
          removedBytes += Number(photo.size || 0)
        } catch (_) {
          failedKeys.push(photo.key)
        }
      }

      if (failedKeys.length > 0) {
        await handleDeschideGalerie(galerieActiva)
        alert(tt('dash.au_ramas_failedkeys_length_poze', { v0: failedKeys.length }))
        return
      }

      await galleriesService.deletePhotoMetadataByFolder(galerieActiva.id, folderId).catch(() => {})
      await galleriesService.deleteFolder(galerieActiva.id, folderId)

      const nextPhotos = pozeGalerie.filter((photo) => !deletedKeys.has(photo.key))
      const nextFolders = galleryFolders.filter((item) => item.id !== folderId)
      setPozeGalerie(nextPhotos)
      setGalleryFolders(nextFolders)
      setActiveFolderId(nextFolders[0]?.id || DEFAULT_FOLDER_ID)

      await syncFolderCounts(galerieActiva.id, nextFolders, nextPhotos)

      const nextCoverKey = deletedKeys.has(galerieActiva?.coverKey) ? (nextPhotos[0]?.key || '') : (galerieActiva?.coverKey || '')
      const currentPhotoCount = Number(galerieActiva?.poze ?? pozeGalerie.length ?? 0)
      const currentBytes = Number(galerieActiva?.storageBytes || 0)
      await galleriesService.updateGallery(galerieActiva.id, {
        poze: Math.max(0, currentPhotoCount - deletedKeys.size),
        storageBytes: Math.max(0, currentBytes - removedBytes),
        coverKey: nextCoverKey,
      })
    } catch (error) {
      console.error('Error deleting folder:', error)
      alert(tt('dash.nu_am_putut_sterge_folderul'))
    }
  }
  // Management Galerii (Trash / Delete / Restore)
  const handleMoveToTrash = async (id) => {
    try {
      await galleriesService.moveToTrash(id, new Date())
      if (galerieActiva?.id === id) {
        closeActiveGallery()
      }
    } catch (error) {
      console.error('Error:', error)
    }
  }

  const handleDeletePermanently = async (id, { skipConfirm = false } = {}) => {
    if (!skipConfirm && !window.confirm(tt('dash.aceasta_actiune_va_sterge_definitiv'))) return
    try {
      const idToken = await authService.getCurrentIdToken()
      const explicitFunctionUrl = String(import.meta.env.VITE_DELETE_GALLERY_ASSETS_URL || '').trim()
      const projectId = String(import.meta.env.VITE_FIREBASE_PROJECT_ID || '').trim()
      const endpoint = explicitFunctionUrl || (projectId ? `https://us-central1-${projectId}.cloudfunctions.net/deleteGalleryAssets` : '')
      if (!endpoint) throw new Error('URL funcției deleteGalleryAssets nu este configurat.')

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ galleryId: id }),
      })
      const payload = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(String(payload?.error || '').trim() || `Delete failed (${response.status}).`)
      }
    } catch (error) {
      console.error('Error:', error)
      alert(tt('dash.eroare_la_stergere_definitiva_incearca'))
    }
  }

  const handleRestoreGalerie = async (id) => {
    try {
      await galleriesService.restoreGallery(id)
    } catch (error) {
      console.error('Error:', error)
    }
  }

  const handlePreview = async (galerie) => {
    if (!galerie?.id) return
    const url = getGalleryPublicUrl(galerie)
    if (!url) return
    window.open(url, '_blank', 'noopener,noreferrer')
    void markFirstStep('preview')
  }

  const handleLogout = async () => {
    await onLogout?.()
  }

  useEffect(() => {
    if (!user?.uid || activeTab !== 'card') return
    let cancelled = false

    const loadCardProfile = async () => {
      setProfileLoading(true)
      try {
        const [cardData, brandingData] = await Promise.all([
          sitesService.getCardProfile(user.uid),
          sitesService.getProfile(user.uid).catch(() => null),
        ])

        if (cancelled) return

        const mergedProfile = {
          logoUrl: cardData?.logoUrl ?? brandingData?.logoUrl ?? '',
          numeBrand: cardData?.numeBrand ?? brandingData?.brandName ?? '',
          slogan: cardData?.slogan ?? '',
          accentColor: cardData?.accentColor ?? brandingData?.accentColor ?? '#2b2a28',
          whatsapp: cardData?.whatsapp ?? cardData?.telefon ?? brandingData?.whatsappNumber ?? '',
          instagram: cardData?.instagram ?? brandingData?.instagramUrl ?? '',
          email: cardData?.email ?? brandingData?.emailContact ?? '',
          website: cardData?.website ?? brandingData?.websiteUrl ?? '',
        }

        setProfileData(mergedProfile)

        if (mergedProfile.logoUrl) {
          try {
            const logoUrl = await mediaService.getBrandingAsset(mergedProfile.logoUrl)
            if (!cancelled) setCardLogoPreview(logoUrl)
          } catch (_) {
            if (!cancelled) setCardLogoPreview(null)
          }
        } else {
          setCardLogoPreview(null)
        }
      } catch (error) {
        console.error('Error loading card profile:', error)
      } finally {
        if (!cancelled) setProfileLoading(false)
      }
    }

    loadCardProfile()
    return () => { cancelled = true }
  }, [user?.uid, activeTab])

  const saveProfileSettings = async (e) => {
    e?.preventDefault?.()
    if (!user?.uid) return

    const normalizedProfile = {
      logoUrl: String(profileData.logoUrl || '').trim(),
      numeBrand: String(profileData.numeBrand || '').trim(),
      slogan: String(profileData.slogan || '').trim(),
      accentColor: String(profileData.accentColor || '#2b2a28').trim() || '#2b2a28',
      whatsapp: String(profileData.whatsapp || '').trim(),
      instagram: String(profileData.instagram || '').trim(),
      email: String(profileData.email || '').trim(),
      website: String(profileData.website || '').trim(),
    }

    setProfileSaving(true)
    try {
      await sitesService.saveCardProfile(
        user.uid,
        { ...normalizedProfile, updatedAt: new Date() },
        { merge: true }
      )

      // Keep public profile in sync for gallery/site branding compatibility.
      await sitesService.saveProfile(
        user.uid,
        {
          brandName: normalizedProfile.numeBrand,
          instagramUrl: normalizedProfile.instagram,
          whatsappNumber: normalizedProfile.whatsapp,
          websiteUrl: normalizedProfile.website,
          emailContact: normalizedProfile.email,
          accentColor: normalizedProfile.accentColor,
          logoUrl: normalizedProfile.logoUrl,
          updatedAt: new Date(),
        },
        { merge: true }
      )

      alert(tt('dash.modificarile_au_fost_salvate'))
    } catch (err) {
      console.error('Error:', err)
      alert(tt('dash.nu_am_putut_salva_datele'))
    } finally {
      setProfileSaving(false)
    }
  }

  const handleCardLogoChange = async (event) => {
    const file = event.target.files?.[0]
    if (!file || !user?.uid) return

    if (!file.type.startsWith('image/')) {
      alert(tt('dash.selecteaza_un_fisier_imagine_png'))
      return
    }

    setCardLogoUploading(true)
    try {
      const path = CARD_LOGO_PATH(user.uid)
      const idToken = await authService.getCurrentIdToken()
      await mediaService.uploadFileToPath(file, path, undefined, idToken)
      const logoUrl = await mediaService.getBrandingAsset(path)

      setCardLogoPreview(logoUrl)
      setProfileData((prev) => ({ ...prev, logoUrl: path }))

      await sitesService.saveCardProfile(user.uid, { logoUrl: path, updatedAt: new Date() }, { merge: true })
      await sitesService.saveProfile(user.uid, { logoUrl: path, updatedAt: new Date() }, { merge: true })
    } catch (error) {
      console.error(error)
      alert(tt('dash.eroare_la_incarcarea_logo_ului'))
    } finally {
      setCardLogoUploading(false)
      if (cardLogoInputRef.current) cardLogoInputRef.current.value = ''
    }
  }

  const userInitial = (user?.name || 'U').charAt(0).toUpperCase()
  const runUiTransition = (callback) => {
    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => callback())
      return
    }
    callback?.()
  }

  const handleGoToGalerii = useCallback(() => {
    setMobileNavOpen(false)
    closeActiveGallery()
    if (location.pathname === '/settings') navigate('/dashboard?tab=galerii')
    else setSearchParams({ tab: 'galerii' })
  }, [closeActiveGallery, location.pathname, navigate, setSearchParams])

  const handleSelectTab = useCallback((key, section) => {
    setMobileNavOpen(false)
    closeActiveGallery()
    if (key === 'setari') {
      navigate(section ? `/settings?section=${section}` : '/settings')
      return
    }
    if (location.pathname === '/settings') navigate(`/dashboard?tab=${key}`)
    else setSearchParams({ tab: key })
  }, [closeActiveGallery, location.pathname, navigate, setSearchParams])

  const pozeGalerieFiltrate = useMemo(() => {
    if (activeFolderId === DEFAULT_FOLDER_ID) {
      if (!galleryFolders.length) return pozeGalerie
      return pozeGalerie.filter((photo) => normalizePhotoFolderId(photo?.folderId) === DEFAULT_FOLDER_ID)
    }
    return pozeGalerie.filter((photo) => normalizePhotoFolderId(photo?.folderId) === activeFolderId)
  }, [activeFolderId, galleryFolders, normalizePhotoFolderId, pozeGalerie])

  // "First steps" for new photographers: welcome card without galleries,
  // then a progress pill on the galleries page.
  const firstSteps = useFirstSteps({ user, galerii, emailVerified, refreshKey: activeTab })
  const firstStepActions = {
    email: resendVerificationEmail,
    brand: () => runUiTransition(() => handleSelectTab('card')),
    contacts: () => runUiTransition(() => handleSelectTab('card')),
    photos: () => { const g = pickStepGallery(galerii, 'photos'); if (g) handleDeschideGalerie(g) },
    preview: () => { const g = pickStepGallery(galerii, 'preview'); if (g) handlePreview(g) },
    send: () => { const g = pickStepGallery(galerii, 'send'); if (g) handleDeschideGalerie(g) },
  }
  const hasAnyGallery = galerii.some((g) => g?.status !== 'trash')
  const showFirstStepsPill = firstSteps.ready && hasAnyGallery && !firstSteps.allDone && !firstSteps.dismissed

  const dashboardStatsLine = useMemo(() => {
    const galeriiActive = galerii.filter((g) => g?.status !== 'trash' && g?.status !== 'archived')
    const totalBytes = galerii.reduce((sum, g) => sum + Math.max(0, Number(g?.storageBytes || 0)), 0)
    const usedGB = (totalBytes / (1024 ** 3)).toFixed(1)
    const limitGB = storageLimit ?? 5
    const limitGbNumber = Math.max(0, Number(limitGB) || 0)
    const storagePercent = limitGbNumber > 0
      ? Math.min(100, (totalBytes / (1024 ** 3) / limitGbNumber) * 100)
      : 0

    const galeriiLabel = galeriiActive.length === 1
      ? tt('dash.1_galerie_activa')
      : tt('dash.galeriiactive_length_galerii_active', { v0: galeriiActive.length })

    // Unlimited shows no ceiling: the 5 TB safety net is not a plan limit.
    if (userPlan === 'Studio') {
      return {
        text: `${galeriiLabel} · ${usedGB} GB · ${tt('dash.storage_unlimited')}`,
        storagePercent: 0,
      }
    }

    return {
      text: `${galeriiLabel} · ${usedGB} GB / ${limitGbNumber.toLocaleString('ro-RO')} GB`,
      storagePercent,
    }
  }, [galerii, storageLimit, userPlan])

  const renderSidebar = () => (
    <div className="dashboard-sidebar">
      <div className="sidebar-logo-area">
        <h1 className="dashboard-logo" onClick={() => runUiTransition(handleGoToGalerii)}>
          <span style={{
  fontFamily: "'Cormorant Garamond', Georgia, serif",
  fontWeight: 300,
  fontSize: '2.2rem',
  letterSpacing: '0.15em',
  color: '#2b2a28',
  fontStyle: 'normal',
  textDecoration: 'none'
}}>MINA</span>
        </h1>
      </div>
      <nav className="sidebar-nav">
        {SIDEBAR_TABS.map(({ key, label, icon: Icon, secondaryStart, target }) => (
          <button
            key={key}
            type="button"
            className={`dashboard-sidebar-btn ${secondaryStart ? 'dashboard-sidebar-btn--secondary-start' : ''} ${activeNavKey === key ? 'active' : ''}`}
            onClick={() => runUiTransition(() => handleSelectTab(target))}
          >
            <span className="dashboard-sidebar-btn-indicator" />
            {Icon && <Icon size={18} className="dashboard-sidebar-btn-icon" />}
            {tt(`dashnav.${key}`) || label}
          </button>
        ))}
      </nav>
      <div className="sidebar-user-area" ref={userMenuRef}>
        {userMenuOpen && (
          <div className="sidebar-user-menu">
            <button
              className="sidebar-user-menu-item"
              onClick={() => { setUserMenuOpen(false); navigate('/settings') }}
            >
              {tt('dash.profil')}
            </button>
            <button
              className="sidebar-user-menu-item sidebar-user-menu-item--danger"
              onClick={() => { setUserMenuOpen(false); handleLogout() }}
            >
              {tt('dash.iesire')}
            </button>
          </div>
        )}
        <button
          className="sidebar-user-trigger"
          onClick={() => setUserMenuOpen((v) => !v)}
          aria-expanded={userMenuOpen}
        >
          <div className="sidebar-avatar">{userInitial}</div>
          <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
            <p className="sidebar-user-name">{user?.name || 'Fotograf'}</p>
            <p className="sidebar-user-email">{user?.email}</p>
          </div>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ flexShrink: 0, opacity: 0.4 }}>
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>
    </div>
  )

  const renderMobileHeader = () => (
    <div className="dashboard-mobile-nav-shell" ref={mobileNavRef}>
      <div className="dashboard-mobile-header">
        <button
          type="button"
          className="dashboard-mobile-logo"
          onClick={() => runUiTransition(handleGoToGalerii)}
        >
          MINA
        </button>
        <button
          type="button"
          className="dashboard-mobile-menu-trigger"
          onClick={() => {
            setUserMenuOpen(false)
            setMobileNavOpen((open) => !open)
          }}
          aria-expanded={mobileNavOpen}
          aria-controls="dashboard-mobile-menu"
          aria-label={mobileNavOpen ? tt('dash.inchide_meniul_de_navigare') : tt('dash.deschide_meniul_de_navigare')}
        >
          <span aria-hidden="true">☰</span>
        </button>
      </div>
      {mobileNavOpen && (
        <div
          className="dashboard-mobile-menu-overlay"
          onClick={() => setMobileNavOpen(false)}
          aria-hidden="true"
        />
      )}
      <div
        id="dashboard-mobile-menu"
        className={`dashboard-mobile-menu ${mobileNavOpen ? 'is-open' : ''}`}
      >
        {SIDEBAR_TABS.map(({ key, mobileLabel, label, secondaryStart, target }) => (
          <button
            key={key}
            type="button"
            className={`dashboard-mobile-menu-item ${secondaryStart ? 'dashboard-mobile-menu-item--secondary-start' : ''} ${activeNavKey === key ? 'active' : ''}`}
            onClick={() => runUiTransition(() => handleSelectTab(target))}
          >
            {tt(`dashnav.${key}`) || mobileLabel || label}
          </button>
        ))}
        {user?.email && (
          <div className="dashboard-mobile-menu-user" title={user.email}>{user.email}</div>
        )}
        <button
          type="button"
          className="dashboard-mobile-menu-item dashboard-mobile-menu-item--logout"
          onClick={() => { setMobileNavOpen(false); handleLogout() }}
        >
          {tt('dash.iesire')}
        </button>
      </div>
    </div>
  )

  const renderMainContent = () => {
    // Suppress gallery list flash while restoring last active gallery from localStorage
    if (restoringGallery && !galerieActiva) {
      return (
        <div key="view-restoring" className="dashboard-view-animate">
          <div className="dashboard-loading-state" style={{ paddingTop: 80 }}>
            <p>{tt('dash.se_incarca_galeria')}</p>
          </div>
        </div>
      )
    }

    // Vizualizare poze într-o galerie specifică
    if (galerieActiva) {
      return (
        <div key={`view-gallery-${galerieActiva.id}`} className="dashboard-view-animate">
          <GalleryDetailView
            galerie={galerieActiva}
            pozeGalerie={pozeGalerieFiltrate}
            allPozeGalerie={pozeGalerie}
            loadingPoze={loadingPoze}
            loadingFolders={loadingFolders}
            galleryFolders={galleryFolders}
            activeFolderId={activeFolderId}
            user={user}
            uploading={uploading}
            uploadProgress={uploadProgress}
            uploadedCount={uploadedCount}
            totalCount={uploadTotalCount}
            uploadedBytes={uploadedBytes}
            uploadStartedAt={uploadStartedAt}
            uploadFolderLabel={uploadFolderLabel}
            fileInputRef={fileInputRef}
            onBack={closeActiveGallery}
            onPreview={handlePreview}
            onSelectFolder={setActiveFolderId}
            onCreateFolder={handleCreateFolder}
            onRenameFolder={handleRenameFolder}
            onReorderFolders={handleReorderFolders}
            onDeleteFolder={handleDeleteFolder}
            onUploadPoze={handleUploadPoze}
            onDropFolders={handleDropFolders}
            onCancelUpload={handleCancelUpload}
            onDeletePoza={handleDeletePoza}
            onBatchDeletePoza={handleBatchDeletePoza}
            onDeleteGallery={handleMoveToTrash}
          />
        </div>
      )
    }

    const activeTabLabel = SIDEBAR_TABS.find((t) => t.key === activeTab)?.label ?? activeTab

    return (
      <div key={`view-${activeTab}`} className="dashboard-view-animate">
        {SUB_TABS[activeNavKey] && (
          <div className="dashboard-subtabs" role="tablist" aria-label="Cont">
            {SUB_TABS[activeNavKey].map(({ tab, section, label }) => {
              const isActive = tab === activeTab && (!section || section === settingsSection)
              return (
                <button
                  key={`${tab}-${section || ''}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`dashboard-subtab ${isActive ? 'is-active' : ''}`}
                  onClick={() => runUiTransition(() => handleSelectTab(tab, section))}
                >
                  {tt(`dashsub.${tab}${section ? `.${section}` : ''}`) || label}
                </button>
              )
            })}
          </div>
        )}
        {activeTab === 'galerii' && (
          <div className="fs-stats-row">
          <div className="dashboard-stats-line">
            <span className="dashboard-stats-line-text">{dashboardStatsLine.text}</span>
            <span className="dashboard-stats-line-progress" aria-hidden="true">
              <div
                className="dashboard-stats-line-progress-fill"
                style={{ width: `${dashboardStatsLine.storagePercent}%` }}
              />
            </span>
          </div>
            {showFirstStepsPill && (
              <FirstStepsPill
                steps={firstSteps.steps}
                nextId={firstSteps.nextId}
                doneCount={firstSteps.doneCount}
                total={firstSteps.total}
                actions={firstStepActions}
                onDismiss={firstSteps.dismiss}
              />
            )}
          </div>
        )}

        {/* Tab-uri Galerii / Coș */}
        {(activeTab === 'galerii' || activeTab === 'trash') && (
          <AdminGalleryTable
            user={user}
            galerii={galerii}
            loading={loading}
            activeTab={activeTab}
            userPlan={userPlan}
            storageLimit={storageLimit}
            onDeschideGalerie={handleDeschideGalerie}
            onGalleryCreated={handleGalleryCreated}
            onMoveToTrash={handleMoveToTrash}
            onDeletePermanently={handleDeletePermanently}
            onRestore={handleRestoreGalerie}
            onPreview={handlePreview}
            firstSteps={firstSteps.ready && !firstSteps.dismissed ? { ...firstSteps, actions: firstStepActions } : null}
            onSelectTrash={() => runUiTransition(() => handleSelectTab('trash'))}
            onSelectGalleries={() => runUiTransition(() => handleSelectTab('galerii'))}
          />
        )}

        {/* Tab Branding / Card */}
        {activeTab === 'card' && (
          <div className="brand-card-container">
            <div className="brand-card-editor">
              <h2 className="brand-card-title">{tt('dash.card_fotograf')}</h2>
              {profileLoading ? (
                <p>{tt('dash.se_incarca')}</p>
              ) : (
                <form onSubmit={saveProfileSettings} className="brand-card-form">
                  <div className="brand-card-form-group">
                    <label>{tt('dash.logo')}</label>
                    <input
                      ref={cardLogoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleCardLogoChange}
                      style={{ display: 'none' }}
                    />
                    <div className="brand-card-logo-row">
                      <button
                        type="button"
                        className="btn-secondary brand-card-logo-btn"
                        onClick={() => cardLogoInputRef.current?.click()}
                        disabled={cardLogoUploading}
                      >
                        {cardLogoUploading ? tt('dash.se_incarca') : tt('dash.incarca_logo')}
                      </button>
                      {cardLogoPreview ? (
                        <img src={cardLogoPreview} alt={tt('dash.logo')} className="brand-card-logo-preview" />
                      ) : (
                        <span className="brand-card-logo-placeholder">{tt('dash.fara_logo')}</span>
                      )}
                    </div>
                  </div>

                  <div className="brand-card-form-group">
                    <label>{tt('dash.nume_brand')}</label>
                    <input
                      className="brand-card-input"
                      type="text"
                      value={profileData.numeBrand}
                      onChange={(e) => setProfileData((p) => ({ ...p, numeBrand: e.target.value }))}
                      placeholder="Ex: Studio Foto XYZ"
                    />
                  </div>

                  <div className="brand-card-form-group">
                    <label>{tt('dash.slogan')}</label>
                    <input
                      className="brand-card-input"
                      type="text"
                      value={profileData.slogan}
                      onChange={(e) => setProfileData((p) => ({ ...p, slogan: e.target.value }))}
                      placeholder={tt('dash.ex_fotografii_care_spun_povesti')}
                    />
                  </div>

                  <div className="brand-card-form-group">
                    <label>{tt('dash.culoare_accent')}</label>
                    <div className="brand-card-color-row">
                      <input
                        className="brand-card-color-input"
                        type="color"
                        value={profileData.accentColor || '#2b2a28'}
                        onChange={(e) => setProfileData((p) => ({ ...p, accentColor: e.target.value }))}
                      />
                      <input
                        className="brand-card-input brand-card-color-text"
                        type="text"
                        value={profileData.accentColor || '#2b2a28'}
                        onChange={(e) => setProfileData((p) => ({ ...p, accentColor: e.target.value }))}
                        placeholder="#2b2a28"
                      />
                    </div>
                  </div>

                  <div className="brand-card-form-group">
                    <label>WhatsApp</label>
                    <input
                      className="brand-card-input"
                      type="tel"
                      value={profileData.whatsapp}
                      onChange={(e) => setProfileData((p) => ({ ...p, whatsapp: e.target.value }))}
                      placeholder="+40 712 345 678"
                    />
                  </div>

                  <div className="brand-card-form-group">
                    <label>Instagram</label>
                    <input
                      className="brand-card-input"
                      type="text"
                      value={profileData.instagram}
                      onChange={(e) => setProfileData((p) => ({ ...p, instagram: e.target.value }))}
                      placeholder={tt('dash.username_sau_link_complet')}
                    />
                  </div>

                  <div className="brand-card-form-group">
                    <label>{tt('dash.email_contact')}</label>
                    <input
                      className="brand-card-input"
                      type="email"
                      value={profileData.email}
                      onChange={(e) => setProfileData((p) => ({ ...p, email: e.target.value }))}
                      placeholder="contact@studio.ro"
                    />
                  </div>

                  <div className="brand-card-form-group">
                    <label>Website</label>
                    <input
                      className="brand-card-input"
                      type="text"
                      inputMode="url"
                      value={profileData.website}
                      onChange={(e) => setProfileData((p) => ({ ...p, website: e.target.value }))}
                      placeholder="https://exemplu.ro"
                    />
                  </div>

                  <div className="brand-card-actions">
                    <button type="submit" className="btn-primary" disabled={profileSaving}>
                      {profileSaving ? tt('dash.se_salveaza') : tt('dash.salveaza_cardul')}
                    </button>
                    <a className="brand-card-copy-link" href={'/card/' + (user?.uid || '')} target="_blank" rel="noreferrer">
                      {tt('dash.vezi_cardul_public')}
                    </a>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}

        {/* Tab Site ── ADĂUGAT */}
        {activeTab === 'site' && (
          <SiteEditor
            user={user}
            userGalleries={galerii}
            userPlan={userPlan}
            planLoading={planLoading}
          />
        )}

        {/* Tab Lansare */}
        {activeTab === 'lansare' && <LaunchChecklist />}

        {/* Tab Setări Generale */}
        {activeTab === 'setari' && (
          <div className="dashboard-subscription-wrap" style={{ width: '100%', padding: '20px 40px' }}>
            <Settings
              user={user}
              theme={theme}
              setTheme={setTheme}
              userPlan={userPlan}
              storageLimit={storageLimit}
              checkAccess={checkAccess}
              section={settingsSection}
            />
          </div>
        )}

        {/* Tab Abonament */}
        {activeTab === 'abonament' && (
          <div className="dashboard-subscription-wrap" style={{ width: '100%', padding: '20px 40px' }}>
            <SubscriptionSection
              user={user}
              userPlan={userPlan}
              storageLimit={storageLimit}
              checkAccess={checkAccess}
              mode="plansOnly"
              initialBillingCycle={searchParams.get('cycle') === 'yearly' ? 'yearly' : 'monthly'}
              initialPlanKey={searchParams.get('plan') || ''}
            />
          </div>
        )}

        {/* Placeholder pentru tab-uri în lucru */}
        {['statistici', 'contracte'].includes(activeTab) && (
          <div className="dashboard-tab-placeholder">
            Secțiunea {activeTabLabel} urmează să fie implementată.
          </div>
        )}
      </div>
    )
  }

  return (
    <div className="dashboard-layout">
      {renderSidebar()}
      <div className={`dashboard-main-content ${!galerieActiva ? 'page-content dashboard-app' : ''}`}>
        {renderMobileHeader()}
        {!emailVerified && (
          <div className="dashboard-verification-banner" role="status">
            <div>
              <strong>{tt('dash.confirma_adresa_de_email')}</strong>
              <span>{tt('dash.ti_am_trimis_un_link')}</span>
            </div>
            <div className="dashboard-verification-actions">
              <button type="button" onClick={resendVerificationEmail} disabled={verificationStatus === 'sending'}>
                {verificationStatus === 'sending' ? 'Se trimite...' : verificationStatus === 'sent' ? 'Email trimis' : 'Retrimite emailul'}
              </button>
              <button type="button" onClick={refreshVerificationStatus} disabled={verificationStatus === 'checking'}>
                {verificationStatus === 'checking' ? 'Verific...' : 'Am confirmat'}
              </button>
            </div>
            {verificationStatus === 'not-verified' && <small>{tt('dash.adresa_nu_apare_inca_verificata')}</small>}
            {verificationStatus === 'error' && <small>{tt('dash.nu_am_putut_verifica_acum')}</small>}
          </div>
        )}
        {renderMainContent()}
      </div>

      <MinaHelpAssistant
        enabled={MINA_ASSISTANT_ENABLED && emailVerified}
        page={galerieActiva ? 'interior galerie' : activeTab}
        plan={userPlan}
      />

      {showPaymentSuccess && (
        <div className="dashboard-payment-success-overlay" onClick={() => setShowPaymentSuccess(false)}>
          <div className="dashboard-payment-success-modal" onClick={(e) => e.stopPropagation()}>
            <div className="dashboard-payment-success-icon">
              <Check size={28} strokeWidth={2.5} />
            </div>
            <h3>{tt('dash.plata_a_fost_primita')}</h3>
            <p>{tt('dash.contul_tau_a_fost_actualizat')}</p>
            <button type="button" onClick={() => setShowPaymentSuccess(false)}>
              {tt('dash.inteles')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default Dashboard
