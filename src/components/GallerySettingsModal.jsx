import { useEffect, useMemo, useRef, useState } from 'react'
import { GALLERY_SUBTITLE_MAX } from '../modules/galleries/gallery-subtitle'
import { createPortal } from 'react-dom'
import { tt } from '../i18n'
import imageCompression from 'browser-image-compression'
import { UploadCloud, X, Trash2 } from 'lucide-react'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { trackEvent } from '../services/analytics'
import {
  buildGalleryFormState,
  buildGalleryPayload,
  CUSTOM_DURATION,
  effectiveStorageDuration,
  getStorageDurationOptions,
  getExpiryDateBounds,
} from '../utils/gallerySettings'
import { useUserSubscription } from '../hooks/useUserSubscription'
import GalleryFoldersField from './GalleryFoldersField'
import GalleryCategoryField from './GalleryCategoryField'
import './GallerySettingsFineArt.css'

const {
  auth: authService,
  galleries: galleriesService,
  media: mediaService,
} = getAppServices()

const TABS = [
  { key: 'main', label: 'Principal' },
  { key: 'favorites', label: 'Favorite' },
  { key: 'reviews', label: 'Recenzii' },
  { key: 'contacts', label: 'Contacte' },
  { key: 'privacy', label: 'Confidențialitate' },
]

const GRID_LAYOUTS = [
  {
    key: '3col',
    label: '3 coloane',
    icon: (
      /* 3-column masonry style */
      <svg width="36" height="28" viewBox="0 0 36 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="1" y="1" width="9" height="13" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="1" y="16" width="9" height="11" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="13.5" y="1" width="9" height="8" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="13.5" y="11" width="9" height="16" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="26" y="1" width="9" height="17" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="26" y="20" width="9" height="7" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
      </svg>
    ),
  },
  {
    key: '4col',
    label: '4 coloane',
    icon: (
      /* 4-column masonry style */
      <svg width="36" height="28" viewBox="0 0 36 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="1" y="1" width="6.5" height="14" rx="1.5" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="1" y="17" width="6.5" height="10" rx="1.5" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="10" y="1" width="6.5" height="9" rx="1.5" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="10" y="12" width="6.5" height="15" rx="1.5" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="19.5" y="1" width="6.5" height="17" rx="1.5" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="19.5" y="20" width="6.5" height="7" rx="1.5" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="28.5" y="1" width="6.5" height="11" rx="1.5" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="28.5" y="14" width="6.5" height="13" rx="1.5" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
      </svg>
    ),
  },
  {
    key: 'masonry',
    label: 'Auto',
    icon: (
      /* responsive masonry: 4→3→2→1 cols */
      <svg width="36" height="28" viewBox="0 0 36 28" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect x="1" y="1" width="9" height="11" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="1" y="15" width="9" height="12" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="13.5" y="1" width="9" height="16" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="13.5" y="20" width="9" height="7" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="26" y="1" width="9" height="8" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
        <rect x="26" y="12" width="9" height="15" rx="2" fill="currentColor" opacity="0.15" stroke="currentColor" strokeWidth="1.5"/>
      </svg>
    ),
  },
]

function ToggleField({ label, checked, onChange, hint }) {
  return (
    <div className="gallery-config-toggle-row">
      <div className="gallery-config-toggle-copy">
        <p className="gallery-config-toggle-label">{label}</p>
        {hint ? <p className="gallery-config-toggle-hint">{hint}</p> : null}
      </div>
      <button
        type="button"
        className={`gallery-config-toggle ${checked ? 'is-on' : ''}`}
        onClick={() => onChange(!checked)}
        aria-pressed={checked}
      >
        <span className="gallery-config-toggle-knob" />
      </button>
    </div>
  )
}

function sanitizeFileName(name) {
  return String(name || 'image').replace(/[^a-zA-Z0-9._-]/g, '_')
}

function resolveCoverAssetPath(key, type = 'original') {
  const str = String(key || '').trim()
  if (!str) return ''
  const match = str.match(/^galerii\/([^/]+)\/originals\/(.+)$/)
  if (match) {
    const [, galerieId, fileName] = match
    const base = fileName.replace(/\.[^.]+$/, '')
    if (type === 'thumb') return `galerii/${galerieId}/thumbnails/${base}.webp`
    if (type === 'medium') return `galerii/${galerieId}/medium/${base}.webp`
  }
  return str
}

function buildWorkerAssetUrl(path) {
  const workerUrl = String(import.meta.env.VITE_R2_WORKER_URL || '').trim()
  if (!workerUrl || !path) return null
  const normalizedWorkerUrl = workerUrl.endsWith('/') ? workerUrl : `${workerUrl}/`
  return `${normalizedWorkerUrl}${encodeURIComponent(path)}`
}

function fileLabel(fileCount) {
  if (fileCount <= 0) return tt('gsettings.niciun_fisier_adaugat')
  if (fileCount === 1) return tt('gsettings.1_fisier_pregatit_pentru_upload')
  return tt('gsettings.filecount_fisiere_pregatite_pentru_upload', { v0: fileCount })
}

function hasFormChanges(formState, initialSnapshot) {
  if (!initialSnapshot) return true
  const current = JSON.stringify({
    ...formState,
    privacyPassword: '',
  })
  return current !== initialSnapshot
}

function normalizeFocalPoint(value) {
  const fallback = { x: 50, y: 50 }
  if (!value || typeof value !== 'object') return fallback

  const rawX = Number(value.x)
  const rawY = Number(value.y)
  const x = Number.isFinite(rawX) ? Math.max(0, Math.min(100, rawX)) : fallback.x
  const y = Number.isFinite(rawY) ? Math.max(0, Math.min(100, rawY)) : fallback.y
  return { x, y }
}

function focalPointsAreEqual(a, b) {
  const left = normalizeFocalPoint(a)
  const right = normalizeFocalPoint(b)
  return Math.round(left.x * 10) === Math.round(right.x * 10)
    && Math.round(left.y * 10) === Math.round(right.y * 10)
}

function CoverPhotoOption({ photoKey, isSelected, onSelect }) {
  const [thumbUrl, setThumbUrl] = useState('')

  useEffect(() => {
    let cancelled = false
    let createdUrl = ''

    if (!photoKey) {
      setThumbUrl('')
      return () => {}
    }

    setThumbUrl('')
    mediaService.getPhotoUrl(photoKey, 'thumb')
      .then((url) => {
        if (cancelled) {
          if (typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url)
          return
        }
        createdUrl = url
        setThumbUrl(url)
      })
      .catch(() => {
        if (!cancelled) setThumbUrl('')
      })

    return () => {
      cancelled = true
      if (createdUrl && createdUrl.startsWith('blob:')) {
        URL.revokeObjectURL(createdUrl)
      }
    }
  }, [photoKey])

  return (
    <button
      type="button"
      onClick={() => onSelect?.(photoKey)}
      style={{
        border: isSelected ? '2px solid #2b2a28' : '1px solid #ece8e1',
        borderRadius: 12,
        overflow: 'hidden',
        background: '#fff',
        padding: 0,
        cursor: 'pointer',
        aspectRatio: '1 / 1',
        minHeight: 92,
        boxShadow: isSelected ? '0 8px 20px rgba(0, 0, 0, 0.08)' : 'none',
      }}
      aria-pressed={isSelected}
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={tt('gsettings.coperta_disponibila')}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          loading="lazy"
        />
      ) : (
        <div style={{ width: '100%', height: '100%', background: '#f7f5f1' }} />
      )}
    </button>
  )
}

export default function GallerySettingsModal({
  galerie,
  user,
  open,
  onClose,
  mode = 'edit',
  onCreated,
  onSaved,
  onDeleted,
  initialFiles = [],
  pozeGalerie = [],
  photosToUpload = 0,
}) {
  const isCreate = mode === 'create'
  const [activeTab, setActiveTab] = useState('main')
  // Paid plans can keep a gallery with no expiry; Free picks 1 or 3 months.
  const { userPlan } = useUserSubscription(user?.uid)
  const isPaid = userPlan !== 'Free'
  const [formState, setFormState] = useState(() => buildGalleryFormState(galerie || null))
  const [pendingFiles, setPendingFiles] = useState(initialFiles)
  const [newFolderNames, setNewFolderNames] = useState([])
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [draftCoverKey, setDraftCoverKey] = useState(galerie?.coverKey || '')
  const [coverPreviewUrl, setCoverPreviewUrl] = useState('')
  const [coverFocalPoint, setCoverFocalPoint] = useState({ x: 50, y: 50 })
  const [coverPickerOpen, setCoverPickerOpen] = useState(false)
  const fileInputRef = useRef(null)
  const coverUploadInputRef = useRef(null)
  const initialSnapshotRef = useRef('')
  const initialFocalPointRef = useRef({ x: 50, y: 50 })
  const initializedModalKeyRef = useRef('')

  useEffect(() => {
    if (!open) {
      initializedModalKeyRef.current = ''
      return
    }

    const galleryId = galerie?.id || 'create'
    const modalKey = `${mode}:${galleryId}`
    if (initializedModalKeyRef.current === modalKey) return
    initializedModalKeyRef.current = modalKey

    setActiveTab('main')
    const initialForm = buildGalleryFormState(galerie || null)
    setFormState(initialForm)
    setPendingFiles(isCreate ? [] : (Array.isArray(initialFiles) ? initialFiles : []))
    setDraftCoverKey(galerie?.coverKey || '')
    setCoverPickerOpen(false)
    const initialFocalPoint = normalizeFocalPoint(galerie?.coverFocalPoint)
    initialFocalPointRef.current = initialFocalPoint
    setCoverFocalPoint(initialFocalPoint)
    initialSnapshotRef.current = JSON.stringify({
      ...initialForm,
      privacyPassword: '',
    })
  }, [open, galerie?.id, mode, initialFiles])

  useEffect(() => {
    if (!open || isCreate || !draftCoverKey) {
      setCoverPreviewUrl('')
      return
    }

    let cancelled = false

    const loadCoverPreview = async () => {
      try {
        const previewUrl = await mediaService.getPhotoUrl(draftCoverKey, 'medium')
        if (!cancelled) setCoverPreviewUrl(previewUrl || '')
      } catch (_) {
        try {
          const fallbackUrl = await mediaService.getPhotoUrl(draftCoverKey, 'thumb')
          if (!cancelled) setCoverPreviewUrl(fallbackUrl || '')
        } catch (_) {
          try {
            const originalUrl = await mediaService.getPhotoUrl(draftCoverKey, 'original')
            if (!cancelled) setCoverPreviewUrl(originalUrl || '')
          } catch (_) {
            if (!cancelled) setCoverPreviewUrl('')
          }
        }
      }
    }

    loadCoverPreview()
    return () => { cancelled = true }
  }, [open, isCreate, draftCoverKey])

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  const hasChanges = useMemo(() => {
    if (isCreate) return true
    return hasFormChanges(formState, initialSnapshotRef.current)
  }, [formState, isCreate])
  const focalPointChanged = useMemo(() => {
    if (isCreate) return false
    return !focalPointsAreEqual(coverFocalPoint, initialFocalPointRef.current)
  }, [coverFocalPoint, isCreate])
  const coverChanged = useMemo(() => {
    if (isCreate) return false
    return String(draftCoverKey || '') !== String(galerie?.coverKey || '')
  }, [draftCoverKey, galerie?.coverKey, isCreate])
  const availableCoverPhotos = useMemo(
    () => (Array.isArray(pozeGalerie) ? pozeGalerie.filter((photo) => photo?.key) : []),
    [pozeGalerie]
  )

  if (!open) return null

  const requestClose = () => {
    if (saving || uploading) return
    onClose?.()
  }

  const setField = (field, value) => {
    setFormState((prev) => ({ ...prev, [field]: value }))
  }

  // Picking a period recomputes the expiry from today, so drop any manual date.
  const setStorageDuration = (value) => {
    setFormState((prev) => ({ ...prev, storageMode: 'lifetime', storageDuration: value, storeUntil: '' }))
  }

  const setSetting = (section, key, value) => {
    setFormState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        [section]: {
          ...prev.settings[section],
          [key]: value,
        },
      },
    }))
  }

  const addSelectedFiles = (filesList) => {
    const imageFiles = Array.from(filesList || []).filter((file) => file.type.startsWith('image/'))
    if (!imageFiles.length) return
    setPendingFiles((prev) => [...prev, ...imageFiles])
  }

  const removePendingFile = (index) => {
    setPendingFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const handleDrop = (event) => {
    event.preventDefault()
    addSelectedFiles(event.dataTransfer.files)
  }

  const handleSave = async () => {
    if (!user?.uid) return
    if (!String(formState.galleryName || '').trim()) {
      alert(tt('gsettings.numele_galeriei_este_obligatoriu'))
      return
    }

    setSaving(true)
    try {
      const { payload, privacyPassword } = await buildGalleryPayload({
        formState,
        mode: isCreate ? 'create' : 'edit',
        existingGallery: galerie,
        ownerUid: user.uid,
        ownerName: user?.name || 'Fotograf',
        isPaid,
      })

      if (isCreate) {
        const created = await galleriesService.createGallery(payload)
        const createdGalleryId = created.id
        if (payload.settings?.privacy?.passwordProtected && privacyPassword) {
          await galleriesService.saveGalleryPassword(createdGalleryId, privacyPassword)
        }

        // Folders typed in the form, created in order; the first one opens first.
        const createdFolders = []
        for (const name of newFolderNames) {
          try {
            createdFolders.push({ ...await galleriesService.createFolder(createdGalleryId, { name }), photoCount: 0 })
          } catch (folderError) {
            console.error('Error creating folder:', name, folderError)
          }
        }

        trackEvent('gallery_created', {
          category: payload.categoria || 'other',
          password_protected: payload.settings?.privacy?.passwordProtected === true,
          storage_duration: payload.storageDuration || 'unspecified',
        })

        onCreated?.({
          id: createdGalleryId,
          ...payload,
          poze: 0,
          coverKey: '',
          storageBytes: 0,
        }, createdFolders)
      } else if (galerie?.id) {
        const coverKey = String(draftCoverKey || '').trim()
        const coverUrl = coverKey
          ? buildWorkerAssetUrl(resolveCoverAssetPath(coverKey, 'medium'))
          : null

        await galleriesService.updateGallery(galerie.id, {
          ...payload,
          coverKey,
          coverUrl,
          coverFocalPoint: normalizeFocalPoint(coverFocalPoint),
        })

        if (payload.settings?.privacy?.passwordProtected) {
          if (privacyPassword) {
            await galleriesService.saveGalleryPassword(galerie.id, privacyPassword)
          }
        } else {
          await galleriesService.saveGalleryPassword(galerie.id, '')
        }
      }

      onSaved?.()
      requestClose()
    } catch (error) {
      console.error(error)
      alert(error?.message || tt('gsettings.nu_am_putut_salva_setarile'))
    } finally {
      setSaving(false)
      setUploading(false)
      setUploadProgress(0)
    }
  }

  const handleDelete = async () => {
    if (!galerie?.id) return
    const confirmed = window.confirm(tt('gsettings.sigur_vrei_sa_stergi_aceasta'))
    if (!confirmed) return
    try {
      await onDeleted?.(galerie.id)
      onClose?.()
    } catch (error) {
      console.error(error)
      alert(tt('gsettings.nu_am_putut_sterge_galeria'))
    }
  }

  const saveDisabled = saving
    || uploading
    || !String(formState.galleryName || '').trim()
    || (!isCreate && !hasChanges && !focalPointChanged && !coverChanged)

  const handleDirectCoverUpload = async (event) => {
    const file = Array.from(event.target.files || []).find((item) => item?.type?.startsWith('image/'))
    if (!file || !galerie?.id) return

    setUploading(true)
    setUploadProgress(0)

    const safeName = sanitizeFileName(file.name || 'cover-image')
    const baseNameNoExt = safeName.replace(/\.[^.]+$/, '')
    const originalPath = `galerii/${galerie.id}/originals/${safeName}`
    const mediumPath = `galerii/${galerie.id}/medium/${baseNameNoExt}.webp`
    const thumbPath = `galerii/${galerie.id}/thumbnails/${baseNameNoExt}.webp`
    const progress = [0, 0, 0]
    const updateOverallProgress = () => {
      setUploadProgress(Math.round((progress[0] + progress[1] + progress[2]) / 3))
    }

    try {
      const idToken = await authService.getCurrentIdToken()
      const [mediumFile, thumbFile] = await Promise.all([
        imageCompression(file, {
          maxWidthOrHeight: 2048,
          initialQuality: 0.90,
          useWebWorker: true,
          fileType: 'image/webp',
        }),
        imageCompression(file, {
          maxWidthOrHeight: 800,
          initialQuality: 0.92,
          useWebWorker: true,
          fileType: 'image/webp',
        }),
      ])

      await Promise.all([
        mediaService.uploadFileToPath(file, originalPath, (value) => {
          progress[0] = Number(value || 0)
          updateOverallProgress()
        }, idToken),
        mediaService.uploadFileToPath(mediumFile, mediumPath, (value) => {
          progress[1] = Number(value || 0)
          updateOverallProgress()
        }, idToken),
        mediaService.uploadFileToPath(thumbFile, thumbPath, (value) => {
          progress[2] = Number(value || 0)
          updateOverallProgress()
        }, idToken),
      ])

      setDraftCoverKey(originalPath)
      setCoverFocalPoint({ x: 50, y: 50 })
      setCoverPickerOpen(false)
    } catch (error) {
      console.error(error)
      alert(tt('gsettings.nu_am_putut_incarca_coperta'))
    } finally {
      setUploading(false)
      setUploadProgress(0)
      if (event.target) event.target.value = ''
    }
  }

  const handleSelectCoverFromGallery = (photoKey) => {
    if (!photoKey) return
    setDraftCoverKey(photoKey)
    setCoverFocalPoint({ x: 50, y: 50 })
    setCoverPickerOpen(false)
  }

  const handleCoverFocalPointClick = (event) => {
    if (!coverPreviewUrl) return

    const bounds = event.currentTarget.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return

    const x = Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100))
    const y = Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100))

    setCoverFocalPoint({
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
    })
  }

  if (isCreate) {
    return createPortal(
      <div className="gallery-config-overlay" onClick={requestClose}>
        <div className="gallery-config-modal gallery-config-modal--create" onClick={(event) => event.stopPropagation()}>
          <div className="gallery-config-header gallery-config-header--create">
            <h3>{tt('gsettings.galerie_noua')}</h3>
            <button type="button" className="gallery-config-close" onClick={requestClose}>
              <X size={20} />
            </button>
          </div>

          <div className="gallery-config-body gallery-config-body--create">
            <section className="gallery-config-card gallery-config-card--create">
              {photosToUpload > 0 && (
                <p className="gallery-config-upload-meta" role="status">
                  {photosToUpload === 1 ? tt('gsettings.dropped_one') : tt('gsettings.dropped_many', { n: photosToUpload })}
                </p>
              )}
              <label className="gallery-config-label">{tt('gsettings.nume_galerie')}</label>
              <input
                type="text"
                value={formState.galleryName}
                onChange={(event) => setField('galleryName', event.target.value)}
                className="gallery-config-input"
                placeholder={tt('gsettings.ex_nunta_ana_si_mihai')}
              />

              <label className="gallery-config-label">{tt('gsettings.data_eveniment')}</label>
              <input
                type="date"
                value={formState.shootDate}
                onChange={(event) => setField('shootDate', event.target.value)}
                className="gallery-config-input gallery-config-date-input"
              />

              <GalleryCategoryField
                uid={user?.uid}
                value={formState.category}
                onChange={(value) => setField('category', value)}
              />

              <GalleryFoldersField
                value={newFolderNames}
                onChange={setNewFolderNames}
                disabled={saving}
              />

              <label className="gallery-config-label">{tt('gsettings.timp_de_stocare')}</label>
              <select
                value={effectiveStorageDuration(formState.storageDuration, isPaid)}
                onChange={(event) => setStorageDuration(event.target.value)}
                className="gallery-config-input"
              >
                {getStorageDurationOptions(isPaid).map((option) => (
                  <option key={option.key} value={option.key}>{tt(`duration.${option.key}`) || option.label}</option>
                ))}
              </select>
              <p className="gallery-config-sub-label">{tt(isPaid ? 'gsettings.storage_hint_paid' : 'gsettings.storage_hint')}</p>

              <div className="gallery-config-create-toggle-wrap">
                <ToggleField
                  label={tt('gsettings.permite_descarcarea_fisierelor_originale')}
                  checked={!!formState.settings.main.allowOriginalDownloads}
                  onChange={(value) => setSetting('main', 'allowOriginalDownloads', value)}
                />
              </div>
            </section>
          </div>

          <div className="gallery-config-footer gallery-config-footer--create">
            <div className="gallery-config-actions gallery-config-actions--create">
              <button type="button" className="btn-secondary" onClick={requestClose} disabled={saving || uploading}>
                {tt('gsettings.anuleaza')}
              </button>
              <button type="button" className="btn-primary" onClick={handleSave} disabled={saveDisabled}>
                {saving ? tt('gsettings.se_salveaza') : tt('gsettings.creeaza_galerie')}
              </button>
            </div>
          </div>
        </div>
      </div>,
      document.body
    )
  }

  return createPortal(
    <div className="gallery-config-overlay" onClick={requestClose}>
      <div className="gallery-config-modal" onClick={(event) => event.stopPropagation()}>
        <div className="gallery-config-header">
          <h3>{isCreate ? tt('gsettings.galerie_noua') : tt('gsettings.setari_galerie')}</h3>
          <button type="button" className="gallery-config-close" onClick={requestClose}>
            <X size={20} />
          </button>
        </div>

        <div className="gallery-config-tabs" role="tablist" aria-label={tt('gsettings.setari_galerie')}>
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`gallery-config-tab ${activeTab === tab.key ? 'active' : ''}`}
              role="tab"
              aria-selected={activeTab === tab.key}
              onClick={() => setActiveTab(tab.key)}
            >
              {tt(`gsettings.tab.${tab.key}`) || tab.label}
            </button>
          ))}
        </div>

        {/* key: each tab opens from the top, not where the previous one was scrolled */}
        <div key={activeTab} className="gallery-config-body">
          {activeTab === 'main' && (
            <>
              <section className="gallery-config-card">
                <label className="gallery-config-label">{tt('gsettings.nume_galerie')}</label>
                <input
                  type="text"
                  value={formState.galleryName}
                  onChange={(event) => setField('galleryName', event.target.value)}
                  className="gallery-config-input"
                  placeholder={tt('gsettings.ex_nunta_ana_si_mihai')}
                />

                <label className="gallery-config-label">{tt('gsettings.subtitle')}</label>
                <input
                  type="text"
                  value={formState.settings?.main?.subtitle || ''}
                  onChange={(event) => setSetting('main', 'subtitle', event.target.value.slice(0, GALLERY_SUBTITLE_MAX))}
                  maxLength={GALLERY_SUBTITLE_MAX}
                  className="gallery-config-input"
                  placeholder={tt('gsettings.subtitle_placeholder')}
                />
                <p className="gallery-config-sub-label">{tt('gsettings.subtitle_hint')}</p>

                <label className="gallery-config-label">{tt('gsettings.data_eveniment')}</label>
                <input
                  type="date"
                  value={formState.shootDate}
                  onChange={(event) => setField('shootDate', event.target.value)}
                  className="gallery-config-input"
                />

                <GalleryCategoryField
                  uid={user?.uid}
                  value={formState.category}
                  onChange={(value) => setField('category', value)}
                />

                <label className="gallery-config-label">{tt('gsettings.timp_de_stocare_de_azi')}</label>
                <select
                  value={formState.storeUntil ? CUSTOM_DURATION : effectiveStorageDuration(formState.storageDuration, isPaid)}
                  onChange={(event) => setStorageDuration(event.target.value)}
                  className="gallery-config-input"
                >
                  {formState.storeUntil && <option value={CUSTOM_DURATION}>{tt('duration.custom')}</option>}
                  {getStorageDurationOptions(isPaid).map((option) => (
                    <option key={option.key} value={option.key}>{tt(`duration.${option.key}`) || option.label}</option>
                  ))}
                </select>

                <label className="gallery-config-sub-label">{tt('gsettings.sau_alege_manual_data_expirarii')}</label>
                <input
                  type="date"
                  value={formState.storeUntil}
                  min={getExpiryDateBounds(new Date(), isPaid).min}
                  max={getExpiryDateBounds(new Date(), isPaid).max}
                  onChange={(event) => setField('storeUntil', event.target.value)}
                  className="gallery-config-input"
                />
                <p className="gallery-config-sub-label">{tt(isPaid ? 'gsettings.storage_hint_paid' : 'gsettings.storage_hint')}</p>

                <label className="gallery-config-label">{tt('gsettings.client_language')}</label>
                <select
                  value={formState.settings?.main?.clientLanguage || ''}
                  onChange={(event) => setSetting('main', 'clientLanguage', event.target.value)}
                  className="gallery-config-input"
                >
                  <option value="">{tt('gsettings.client_language_auto')}</option>
                  <option value="ro">Română</option>
                  <option value="en">English</option>
                </select>
                <p className="gallery-config-sub-label">{tt('gsettings.client_language_hint')}</p>

              </section>

              <section className="gallery-config-card">
                <ToggleField
                  label={tt('gsettings.permite_descarcarea_fisierelor_originale')}
                  checked={!!formState.settings.main.allowOriginalDownloads}
                  onChange={(value) => setSetting('main', 'allowOriginalDownloads', value)}
                />
                <ToggleField
                  label={tt('gsettings.aplica_watermark')}
                  hint={tt('gsettings.disponibil_in_etapa_urmatoare')}
                  checked={!!formState.settings.main.watermarkEnabled}
                  onChange={(value) => setSetting('main', 'watermarkEnabled', value)}
                />
              </section>

              <section className="gallery-config-card">
                <label className="gallery-config-label">{tt('gsettings.layout_grila')}</label>
                <div className="gallery-config-grid-picker">
                  {/* "Auto" looked the same as 3 columns everywhere, so it is no longer offered. */}
                  {GRID_LAYOUTS.filter((layout) => layout.key !== 'masonry').map((layout) => (
                    <button
                      key={layout.key}
                      type="button"
                      className={`gallery-config-grid-opt${(formState.gridLayout === 'masonry' ? '3col' : formState.gridLayout) === layout.key ? ' is-active' : ''}`}
                      onClick={(e) => { e.stopPropagation(); setField('gridLayout', layout.key) }}
                      aria-pressed={(formState.gridLayout === 'masonry' ? '3col' : formState.gridLayout) === layout.key}
                    >
                      <span className="gallery-config-grid-icon">{layout.icon}</span>
                      <span className="gallery-config-grid-label">{tt(`gsettings.grid.${layout.key}`) || layout.label}</span>
                    </button>
                  ))}
                </div>
                <p className="gallery-config-toggle-hint">{tt('gsettings.grid_hint')}</p>
              </section>

              <section className="gallery-config-card">
                <label className="gallery-config-label">{tt('gsettings.coperta_galerie')}</label>
                <input
                  ref={coverUploadInputRef}
                  type="file"
                  accept="image/*"
                  className="dashboard-file-input-hidden"
                  onChange={handleDirectCoverUpload}
                />
                {coverPreviewUrl ? (
                  <>
                    <div
                      className="gallery-config-cover-preview"
                      role="button"
                      tabIndex={0}
                      onClick={handleCoverFocalPointClick}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          setCoverFocalPoint({ x: 50, y: 50 })
                        }
                      }}
                      aria-label={tt('gsettings.seteaza_focal_point_pentru_coperta')}
                    >
                      <img
                        src={coverPreviewUrl}
                        alt={tt('gsettings.preview_coperta')}
                        className="gallery-config-cover-preview-img"
                        style={{ objectPosition: coverFocalPoint.x + '% ' + coverFocalPoint.y + '%' }}
                      />
                      <span
                        className="gallery-config-cover-focal-dot"
                        style={{ left: coverFocalPoint.x + '%', top: coverFocalPoint.y + '%' }}
                      />
                    </div>
                    <p className="gallery-config-sub-label">
                      {tt('gsettings.click_pe_imagine_pentru_a')}
                    </p>
                    <p className="gallery-config-cover-focal-values">
                      X: {Math.round(coverFocalPoint.x)}% · Y: {Math.round(coverFocalPoint.y)}%
                    </p>
                  </>
                ) : (
                  <p className="gallery-config-sub-label">
                    {tt('gsettings.coperta_se_poate_pozitiona_dupa')}
                  </p>
                )}
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 16 }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => coverUploadInputRef.current?.click()}
                    disabled={uploading}
                  >
                    {uploading ? tt('gsettings.se_incarca_uploadprogress', { v0: uploadProgress }) : tt('gsettings.incarca_coperta')}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setCoverPickerOpen((prev) => !prev)}
                    disabled={availableCoverPhotos.length === 0}
                  >
                    {tt('gsettings.alege_din_galerie')}
                  </button>
                </div>
                {coverPickerOpen && (
                  <div style={{ marginTop: 16 }}>
                    {availableCoverPhotos.length > 0 ? (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))',
                          gap: 12,
                        }}
                      >
                        {availableCoverPhotos.map((photo) => (
                          <CoverPhotoOption
                            key={photo.key}
                            photoKey={photo.key}
                            isSelected={photo.key === draftCoverKey}
                            onSelect={handleSelectCoverFromGallery}
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="gallery-config-sub-label">{tt('gsettings.galeria_nu_are_inca_poze')}</p>
                    )}
                  </div>
                )}
              </section>

              {isCreate && (
                <section className="gallery-config-card">
                  <label className="gallery-config-label">{tt('gsettings.upload_initial_optional')}</label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*"
                    className="dashboard-file-input-hidden"
                    onChange={(event) => addSelectedFiles(event.target.files)}
                  />

                  <div
                    className="gallery-config-upload-dropzone"
                    onDrop={handleDrop}
                    onDragOver={(event) => event.preventDefault()}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault()
                        fileInputRef.current?.click()
                      }
                    }}
                  >
                    <UploadCloud size={18} />
                    <span>{tt('gsettings.adauga_fotografii_sau_trage_aici')}</span>
                  </div>

                  <p className="gallery-config-upload-meta">{fileLabel(pendingFiles.length)}</p>
                  {pendingFiles.length > 0 && (
                    <div className="gallery-config-upload-list">
                      {pendingFiles.slice(0, 8).map((file, index) => (
                        <div key={`${file.name}-${index}`} className="gallery-config-upload-item">
                          <span>{file.name}</span>
                          <button type="button" onClick={() => removePendingFile(index)} aria-label={tt('gsettings.elimina_fisier')}>
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                      {pendingFiles.length > 8 && (
                        <p className="gallery-config-upload-more">+{pendingFiles.length - 8} {tt('gsettings.files_word')}</p>
                      )}
                    </div>
                  )}
                </section>
              )}
            </>
          )}

          {activeTab === 'favorites' && (
            <>
              <section className="gallery-config-card">
                <ToggleField
                  label={tt('gsettings.permite_selectia_de_fotografii')}
                  checked={!!formState.settings.favorites.allowPhotoSelection}
                  onChange={(value) => setSetting('favorites', 'allowPhotoSelection', value)}
                />

                <label className="gallery-config-label">{tt('gsettings.nume_sectiune_favorite')}</label>
                <input
                  type="text"
                  value={formState.settings.favorites.favoritesName}
                  onChange={(event) => setSetting('favorites', 'favoritesName', event.target.value)}
                  className="gallery-config-input"
                />

                <ToggleField
                  label={tt('gsettings.limiteaza_numarul_de_fotografii_selectate')}
                  checked={!!formState.settings.favorites.limitSelectedPhotos}
                  onChange={(value) => setSetting('favorites', 'limitSelectedPhotos', value)}
                />

                {formState.settings.favorites.limitSelectedPhotos && (
                  <input
                    type="number"
                    min="1"
                    value={formState.settings.favorites.maxSelectedPhotos || ''}
                    onChange={(event) => setSetting('favorites', 'maxSelectedPhotos', Number(event.target.value || 0))}
                    className="gallery-config-input"
                    placeholder="Ex: 40"
                  />
                )}

                <ToggleField
                  label={tt('gsettings.permite_comentarii_la_selectii')}
                  checked={!!formState.settings.favorites.allowComments}
                  onChange={(value) => setSetting('favorites', 'allowComments', value)}
                />
              </section>

              <section className="gallery-config-card">
                <p className="gallery-config-label">{tt('gsettings.date_client_solicitate')}</p>
                <ToggleField
                  label={tt('gsettings.solicita_email')}
                  checked={!!formState.settings.favorites.requireEmail}
                  onChange={(value) => setSetting('favorites', 'requireEmail', value)}
                />
                <ToggleField
                  label={tt('gsettings.solicita_numar_de_telefon')}
                  checked={!!formState.settings.favorites.requirePhoneNumber}
                  onChange={(value) => setSetting('favorites', 'requirePhoneNumber', value)}
                />
                <ToggleField
                  label={tt('gsettings.solicita_informatii_aditionale')}
                  checked={!!formState.settings.favorites.requireAdditionalInfo}
                  onChange={(value) => setSetting('favorites', 'requireAdditionalInfo', value)}
                />
              </section>
            </>
          )}

          {activeTab === 'reviews' && (
            <section className="gallery-config-card">
              <ToggleField
                label={tt('gsettings.permite_recenzii')}
                checked={!!formState.settings.reviews.allowReviews}
                onChange={(value) => setSetting('reviews', 'allowReviews', value)}
              />

              <label className="gallery-config-label">{tt('gsettings.mesaj_recenzie')}</label>
              <textarea
                rows="4"
                value={formState.settings.reviews.reviewMessage}
                onChange={(event) => setSetting('reviews', 'reviewMessage', event.target.value)}
                className="gallery-config-textarea"
                placeholder={tt('gsettings.spune_clientului_ce_tip_de')}
              />

              <ToggleField
                label={tt('gsettings.solicita_recenzie_dupa_download')}
                checked={!!formState.settings.reviews.askReviewAfterDownload}
                onChange={(value) => setSetting('reviews', 'askReviewAfterDownload', value)}
              />
            </section>
          )}

          {activeTab === 'contacts' && (
            <section className="gallery-config-card">
              <ToggleField
                label={tt('gsettings.afiseaza_buton_share')}
                checked={!!formState.settings.contacts.showShareButton}
                onChange={(value) => setSetting('contacts', 'showShareButton', value)}
              />
              <ToggleField
                label={tt('gsettings.afiseaza_card_de_business')}
                checked={!!formState.settings.contacts.showBusinessCardWidget}
                onChange={(value) => setSetting('contacts', 'showBusinessCardWidget', value)}
              />
              <ToggleField
                label={tt('gsettings.afiseaza_numele_si_website_ul')}
                checked={!!formState.settings.contacts.showNameWebsiteOnCover}
                onChange={(value) => setSetting('contacts', 'showNameWebsiteOnCover', value)}
              />
            </section>
          )}

          {activeTab === 'privacy' && (
            <section className="gallery-config-card">
              <ToggleField
                label={tt('gsettings.protejeaza_galeria_cu_parola')}
                hint={tt('gsettings.varianta_simpla_pentru_mvp')}
                checked={!!formState.settings.privacy.passwordProtected}
                onChange={(value) => setSetting('privacy', 'passwordProtected', value)}
              />

              {formState.settings.privacy.passwordProtected && (
                <>
                  <label className="gallery-config-label">{tt('gsettings.parola')}</label>
                  <input
                    type="password"
                    value={formState.privacyPassword}
                    onChange={(event) => setField('privacyPassword', event.target.value)}
                    className="gallery-config-input"
                    placeholder={isCreate ? 'Introdu parola galeriei' : tt('gsettings.lasa_gol_ca_sa_pastrezi')}
                  />
                </>
              )}
            </section>
          )}

          {uploading && (
            <div className="gallery-config-progress">
              <div className="dashboard-progress-bar">
                <div className="dashboard-progress-fill" style={{ width: `${uploadProgress}%` }} />
              </div>
              <p>{tt('gsettings.uploading_files')}: {uploadProgress}%</p>
            </div>
          )}
        </div>

        <div className="gallery-config-footer">
          {!isCreate && onDeleted ? (
            <button type="button" className="gallery-config-danger" onClick={handleDelete}>
              <Trash2 size={14} />
              {tt('gsettings.sterge_galerie')}
            </button>
          ) : <span />}

          <div className="gallery-config-actions">
            <button type="button" className="btn-secondary" onClick={requestClose} disabled={saving || uploading}>
              {tt('gsettings.anuleaza')}
            </button>
            <button type="button" className="btn-primary" onClick={handleSave} disabled={saveDisabled}>
              {saving ? tt('gsettings.se_salveaza') : isCreate ? tt('gsettings.creeaza_galerie') : tt('gsettings.salveaza')}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
