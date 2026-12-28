import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { tt } from '../i18n'
import Masonry from 'react-masonry-css'
import { httpsCallable } from 'firebase/functions'
import { Check, ChevronLeft, ChevronRight, Eye, FolderPlus, ImagePlus, Link as LinkIcon, MessageCircle, MoreHorizontal, Pencil, Send, Settings, Trash2, X } from 'lucide-react'
import AdminSelections from './AdminSelections'
import GalleryReviews from './GalleryReviews'
import GallerySettingsModal from './GallerySettingsModal'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { functions as firebaseFunctions } from '../firebase'
import { getGalleryPublicPath, getGalleryPublicUrl } from '../utils/publicLinks'
import { shouldShowDefaultFolderTab } from '../modules/galleries/folder-visibility'
import { trackEvent } from '../services/analytics'
import { useNearViewport } from '../hooks/useNearViewport'
import { markFirstStep } from '../hooks/useFirstSteps'
import { formatGalleryMeta } from '../modules/galleries/gallery-meta'
import { clientFileName } from '../modules/galleries/photo-save'
import { sortGalleryPhotos } from '../modules/galleries/photo-sort'
import { createPressSelect } from '../modules/galleries/press-select'
import { countPhotoPicks } from '../modules/galleries/gallery-insights'
import './DashboardFineArt.css'
import { useFileDrop } from '../hooks/useFileDrop'
import GalleryDropOverlay from './GalleryDropOverlay'

const { media: mediaService, galleries: galleriesService } = getAppServices()
const sendGalleryLinkCallable = httpsCallable(firebaseFunctions, 'sendGalleryLink')
const DEFAULT_FOLDER_ID = 'default'
const DEFAULT_FOLDER_NAME = 'Galeria mea'
const uploadProgressOverlayCss = `
  .gallery-upload-progress-overlay {
    position: fixed;
    bottom: 28px;
    left: 50%;
    transform: translateX(-50%);
    width: min(420px, calc(100vw - 32px));
    background: #fcfbf9;
    border: 1px solid rgba(43, 42, 40, 0.14);
    border-radius: 2px;
    box-shadow: 0 6px 24px rgba(43, 42, 40, 0.06);
    padding: 20px 24px 18px;
    z-index: 1000;
    box-sizing: border-box;
    font-family: 'Jost', sans-serif;
    color: #2b2a28;
  }

  .gallery-upload-progress-overlay__label {
    margin: 0 0 6px;
    font-size: 10px;
    font-weight: 500;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: #7d776f;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .gallery-upload-progress-overlay__count {
    margin: 0 0 14px;
    font-family: 'Cormorant Garamond', serif;
    font-size: 26px;
    font-weight: 400;
    line-height: 1.1;
    color: #2b2a28;
  }

  .gallery-upload-progress-overlay__track {
    position: relative;
    height: 2px;
    background: rgba(43, 42, 40, 0.1);
    overflow: hidden;
  }

  .gallery-upload-progress-overlay__fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: #a8895a;
    transition: width 0.4s ease;
  }

  .gallery-upload-progress-overlay__meta {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
    margin-top: 12px;
    font-size: 12px;
    color: #7d776f;
    letter-spacing: 0.02em;
  }

  .gallery-upload-progress-overlay__stop {
    flex: none;
    background: none;
    border: none;
    padding: 0;
    font: inherit;
    font-size: 11px;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    color: #2b2a28;
    border-bottom: 1px solid rgba(43, 42, 40, 0.35);
    cursor: pointer;
  }

  .gallery-upload-progress-overlay__stop:hover {
    color: #a8895a;
    border-bottom-color: #a8895a;
  }

  @media (max-width: 440px) {
    .gallery-upload-progress-overlay {
      bottom: 16px;
      padding: 16px 18px 14px;
    }
  }
`
const shareOptionsModalCss = `
  .gallery-share-modal {
    width: min(480px, calc(100vw - 32px));
  }

  .gallery-share-modal .gallery-config-header {
    padding: 20px 24px 14px;
  }

  .gallery-share-modal .gallery-config-body {
    padding: 24px;
    gap: 12px;
    background: var(--theme-bg-card);
  }

  .gallery-share-modal .gallery-config-card {
    padding: 0;
    border: none;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }

  .gallery-share-modal .gallery-config-actions {
    padding: 0 24px 24px;
  }

  .gallery-share-modal .gallery-config-input {
    padding: 10px 14px;
  }

  .gallery-share-tabs {
    display: flex;
    gap: 24px;
    margin-bottom: 18px;
    border-bottom: 1px solid rgba(0, 0, 0, 0.08);
  }

  .gallery-share-tab {
    border: none;
    background: transparent;
    border-bottom: 2px solid transparent;
    padding: 0 0 10px;
    font-family: 'Jost', sans-serif;
    font-size: 13px;
    line-height: 1;
    color: #a8a299;
    cursor: pointer;
    transition: color 0.15s ease, border-color 0.15s ease;
  }

  .gallery-share-tab.is-active {
    color: #2b2a28;
    border-bottom-color: #2b2a28;
  }

  .gallery-share-link-panel,
  .gallery-share-email-panel {
    display: grid;
    gap: 14px;
  }

  .gallery-share-url-row {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .gallery-share-url-input {
    flex: 1 1 auto;
    min-width: 0;
    border: none;
    border-radius: 10px;
    background: #f7f5f1;
    color: #2b2a28;
    font-family: 'Jost', sans-serif;
    font-size: 13px;
    line-height: 1.4;
    padding: 10px 14px;
  }

  .gallery-share-url-input:focus {
    outline: none;
  }

  .gallery-share-copy-btn {
    border: none;
    border-radius: 999px;
    background: #2b2a28;
    color: #fff;
    font-family: 'Jost', sans-serif;
    font-size: 12px;
    font-weight: 500;
    padding: 10px 14px;
    cursor: pointer;
    flex-shrink: 0;
  }

  .gallery-share-copy-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .gallery-share-social-grid {
    display: flex;
    gap: 12px;
  }

  .gallery-share-social-btn {
    flex: 1 1 0;
    min-width: 0;
    border: none;
    border-radius: 10px;
    background: #f7f5f1;
    padding: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    cursor: pointer;
    transition: background 0.15s ease;
  }

  .gallery-share-social-btn:hover {
    background: #ece8e1;
  }

  .gallery-share-social-btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .gallery-share-social-btn__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: #2b2a28;
    flex-shrink: 0;
  }

  .gallery-share-social-btn__icon--messenger {
    font-family: 'Jost', sans-serif;
    font-size: 18px;
    font-weight: 700;
    line-height: 1;
  }

  .gallery-share-social-btn__label {
    font-family: 'Jost', sans-serif;
    font-size: 14px;
    line-height: 1;
    color: #2b2a28;
  }

  .gallery-share-divider {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 4px 0 0;
  }

  .gallery-share-divider::before,
  .gallery-share-divider::after {
    content: '';
    flex: 1;
    height: 1px;
    background: rgba(0, 0, 0, 0.08);
  }

  .gallery-share-divider__text {
    font-family: 'Jost', sans-serif;
    font-size: 13px;
    line-height: 1;
    color: #a8a299;
    white-space: nowrap;
  }

  .gallery-share-email-submit {
    width: 100%;
    border: none;
    border-radius: 10px;
    background: #2b2a28;
    color: #fff;
    font-family: 'Jost', sans-serif;
    font-size: 14px;
    font-weight: 500;
    padding: 12px 16px;
    cursor: pointer;
  }

  .gallery-share-email-submit:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  @media (max-width: 720px) {
    .gallery-share-social-grid,
    .gallery-share-url-row {
      flex-direction: column;
      align-items: stretch;
    }

    .gallery-share-copy-btn {
      width: 100%;
    }
  }
`

function GalleryPhotoTile({ photo, onDeletePoza, isSelected, onToggleSelect, selectionMode, picks = 0 }) {
  const [thumbUrl, setThumbUrl] = useState(photo?.url || null)
  // Only photos near the screen fetch their thumbnail (a wedding has 1700+).
  const tileRef = useRef(null)
  const nearViewport = useNearViewport(tileRef)

  useEffect(() => {
    let cancelled = false
    let createdUrl = ''

    if (photo?.url) {
      setThumbUrl(photo.url)
      return () => {}
    }

    setThumbUrl(null)
    if (!photo?.key || !nearViewport) return () => {}

    mediaService.getPhotoUrl(photo.key, 'thumb')
      .then((url) => {
        if (cancelled) {
          if (typeof url === 'string' && url.startsWith('blob:')) URL.revokeObjectURL(url)
          return
        }
        createdUrl = url
        setThumbUrl(url)
      })
      .catch(() => {
      })

    return () => {
      cancelled = true
      if (createdUrl && createdUrl.startsWith('blob:')) {
        URL.revokeObjectURL(createdUrl)
      }
    }
  }, [photo?.key, photo?.url, nearViewport])

  // Hold to select. Scrolling with the finger on a photo does not count as holding.
  const onHoldRef = useRef(null)
  useEffect(() => {
    onHoldRef.current = () => onToggleSelect?.(photo.key)
  })
  // The ref is read when the timer fires, not while rendering.
  // eslint-disable-next-line react-hooks/refs
  const [press] = useState(() => createPressSelect({ onSelect: () => onHoldRef.current?.() }))
  useEffect(() => () => press.cancel(), [press])
  const mousePoint = (e) => ({ x: e.clientX, y: e.clientY })
  const touchPoint = (e) => ({ x: e.touches[0]?.clientX || 0, y: e.touches[0]?.clientY || 0 })

  const handleClick = (e) => {
    if (press.swallowClick()) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    if (selectionMode) {
      e.preventDefault()
      e.stopPropagation()
      onToggleSelect?.(photo.key)
    }
  }

  return (
    <div
      ref={tileRef}
      className={`dashboard-masonry-item${isSelected ? ' is-selected' : ''}`}
      onMouseDown={(e) => { if (e.button === 0) press.mouseDown(mousePoint(e)) }}
      onMouseMove={(e) => press.move(mousePoint(e))}
      onMouseUp={press.cancel}
      onMouseLeave={press.cancel}
      onTouchStart={(e) => press.touchStart(touchPoint(e), e.touches.length)}
      onTouchMove={(e) => press.move(touchPoint(e))}
      onTouchEnd={press.end}
      onTouchCancel={press.end}
      onClick={handleClick}
    >
      {thumbUrl ? (
        <img src={thumbUrl} alt={tt('gallery.poza_galerie')} className="dashboard-masonry-img" loading="lazy" />
      ) : (
        <div className="dashboard-masonry-placeholder" />
      )}
      <div className="dashboard-photo-caption">
        <span className="dashboard-photo-name">{clientFileName(photo?.key)}</span>
        {picks > 0 && (
          <span className="dashboard-photo-picks" title={picks === 1 ? tt('gallery.photo_picks_one') : tt('gallery.photo_picks', { n: picks })}>
            ♥ {picks}
          </span>
        )}
        {Number(photo?.downloads || 0) > 0 && (
          <span className="dashboard-photo-downloads" title={tt('gallery.photo_downloads', { n: photo.downloads })}>
            ↓ {photo.downloads}
          </span>
        )}
      </div>
      <button
        className={`gallery-photo-checkbox${isSelected ? ' gallery-photo-checkbox--checked' : ''}`}
        onClick={(e) => { e.stopPropagation(); onToggleSelect?.(photo.key) }}
        aria-label={tt('gallery.selecteaza_poza')}
        tabIndex={-1}
      >
        {isSelected && (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
            <path d="M1.5 5l2.5 2.5 4.5-5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        )}
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); if (!selectionMode) onDeletePoza(photo.key) }}
        className="dashboard-delete-poza-btn"
      >
        ×
      </button>
    </div>
  )
}

/**
 * Gallery detail view: header, folders, AdminSelections, photo grid.
 */
export default function GalleryDetailView({
  galerie,
  pozeGalerie,
  allPozeGalerie = [],
  loadingPoze,
  loadingFolders = false,
  galleryFolders = [],
  activeFolderId = DEFAULT_FOLDER_ID,
  user,
  uploading = false,
  uploadProgress = 0,
  uploadedCount = 0,
  totalCount = 0,
  uploadedBytes = 0,
  uploadStartedAt = null,
  uploadFolderLabel = null,
  fileInputRef,
  onBack,
  onPreview,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onReorderFolders,
  onDeleteFolder,
  onUploadPoze,
  onDropFolders,
  onCancelUpload,
  onDeletePoza,
  onBatchDeletePoza,
  onDeleteGallery
}) {
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [editingFolderId, setEditingFolderId] = useState(null)
  const [editingFolderName, setEditingFolderName] = useState('')
  const [renamingFolderId, setRenamingFolderId] = useState(null)
  const [draggedFolderId, setDraggedFolderId] = useState(null)
  const [dragOverDropIndex, setDragOverDropIndex] = useState(null)
  const [folderMenuId, setFolderMenuId] = useState(null)
  const [creatingFolder, setCreatingFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [savingNewFolder, setSavingNewFolder] = useState(false)
  // File-name order by default, the same order the client sees.
  const [photoSort, setPhotoSort] = useState('name')
  const [folderMenuPosition, setFolderMenuPosition] = useState(null)
  const [selectedKeys, setSelectedKeys] = useState(new Set())
  const [batchDeleting, setBatchDeleting] = useState(false)
  const [sendLinkOpen, setSendLinkOpen] = useState(false)
  const [sendLinkEmail, setSendLinkEmail] = useState('')
  const [sendLinkName, setSendLinkName] = useState('')
  const [sendLinkPassword, setSendLinkPassword] = useState('')
  const [sendingLink, setSendingLink] = useState(false)
  const [sendLinkTab, setSendLinkTab] = useState('link')
  const [copyLinkSuccess, setCopyLinkSuccess] = useState(false)
  const copyLinkTimeoutRef = useRef(null)
  const folderMenuRef = useRef(null)

  const selectionMode = selectedKeys.size > 0

  const toggleSelect = (key) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const selectAll = () => {
    setSelectedKeys(new Set(pozeGalerie.map((p) => p.key)))
  }

  const clearSelection = () => {
    setSelectedKeys(new Set())
  }

  const handleBatchDelete = async () => {
    if (batchDeleting || selectedKeys.size === 0) return
    setBatchDeleting(true)
    try {
      const done = await onBatchDeletePoza?.(Array.from(selectedKeys))
      if (done !== false) clearSelection()
    } finally {
      setBatchDeleting(false)
    }
  }

  useEffect(() => {
    if (!selectionMode) return
    const handler = (e) => { if (e.key === 'Escape') clearSelection() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [selectionMode])
  // The selection belongs to the folder on screen: photos ticked in another
  // folder would be deleted without being seen.
  useEffect(() => {
    setSelectedKeys((prev) => (prev.size > 0 ? new Set() : prev))
  }, [activeFolderId])

  const getEffectiveFolderId = (folderId) => String(folderId || '').trim() || DEFAULT_FOLDER_ID

  // How many clients chose each photo, for the hearts and "Most chosen".
  const [pickCounts, setPickCounts] = useState(() => new Map())
  useEffect(() => {
    let cancelled = false
    setPickCounts(new Map())
    if (!galerie?.id) return undefined
    galleriesService.listGallerySelections(galerie.id)
      .then((selections) => { if (!cancelled) setPickCounts(countPhotoPicks(selections)) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [galerie?.id, galerie?.selectionTotalCount])

  const sortedPozeGalerie = useMemo(() => sortGalleryPhotos(pozeGalerie, photoSort, pickCounts), [pozeGalerie, photoSort, pickCounts])

  const masonryBreakpoints = {
    default: 5,
    1500: 4,
    1150: 3,
    760: 2
  }

  useEffect(() => {
    if (!uploading || !uploadStartedAt) return undefined

    setNow(Date.now())
    const intervalId = window.setInterval(() => {
      setNow(Date.now())
    }, 500)

    return () => window.clearInterval(intervalId)
  }, [uploadStartedAt, uploading])

  const totalPhotosCount = Array.isArray(allPozeGalerie) ? allPozeGalerie.length : pozeGalerie.length
  const hasExplicitFolders = galleryFolders.length > 0
  const defaultFolderName = String(galerie?.defaultFolderName || '').trim() || tt('gallery.default_folder') || DEFAULT_FOLDER_NAME
  const isPasswordProtected = galerie?.settings?.privacy?.passwordProtected === true
  const galleryShareUrl = useMemo(() => getGalleryPublicUrl(galerie), [galerie])
  const defaultPhotosCount = hasExplicitFolders
    ? allPozeGalerie.filter((photo) => getEffectiveFolderId(photo?.folderId) === DEFAULT_FOLDER_ID).length
    : totalPhotosCount
  // Keep "Galeria mea" visible during an active upload: newly-uploaded photos
  // aren't in allPozeGalerie yet, so defaultPhotosCount may be 0 even when
  // the upload is targeting the default folder.
  const showDefaultTab = shouldShowDefaultFolderTab({
    gallery: galerie,
    hasExplicitFolders,
    defaultPhotosCount,
    // Only when photos are going to the first folder: otherwise its tab would
    // appear mid-upload and push the other folders sideways under the cursor.
    uploading: uploading && Boolean(uploadFolderLabel?.toDefault),
  })
  const defaultFolder = useMemo(
    () => ({ id: DEFAULT_FOLDER_ID, name: defaultFolderName, photoCount: defaultPhotosCount }),
    [defaultFolderName, defaultPhotosCount]
  )
  const selectedFolder = useMemo(
    () => galleryFolders.find((folder) => folder.id === activeFolderId) || (
      activeFolderId === DEFAULT_FOLDER_ID && showDefaultTab
        ? defaultFolder
        : null
    ),
    [activeFolderId, defaultFolder, galleryFolders, showDefaultTab]
  )
  // Photos dragged from the computer upload into the open folder, like Add photos.
  const dropFolderName = selectedFolder?.name
    || (hasExplicitFolders ? galleryFolders[0]?.name : defaultFolderName)
    || ''
  const fileDragActive = useFileDrop({
    // While an upload runs, dropped photos join the queue for the open folder.
    onFiles: (files) => {
      onUploadPoze?.({ target: { files, value: '' } })
    },
    // Folders from Finder: each to the gallery folder with its name (created when missing).
    onFolders: onDropFolders ? (groups) => { onDropFolders(groups) } : undefined,
  })
  const subtitle = activeFolderId === DEFAULT_FOLDER_ID
    ? (hasExplicitFolders
      ? tt('gallery.defaultfoldername_pozegalerie_length_din_totalphotoscount', { v0: defaultFolderName, v1: pozeGalerie.length, v2: totalPhotosCount })
      : tt('gallery.defaultfoldername_totalphotoscount_poze', { v0: defaultFolderName, v1: totalPhotosCount }))
    : tt('gallery.selectedfolder_name_folder_pozegalerie_length', { v0: selectedFolder?.name || 'Folder', v1: pozeGalerie.length, v2: totalPhotosCount })
  const elapsedSeconds = uploadStartedAt
    ? Math.max((now - uploadStartedAt) / 1000, 0.001)
    : 0
  const uploadSpeedMbPerSecond = elapsedSeconds > 0
    ? uploadedBytes / (1024 * 1024) / elapsedSeconds
    : 0
  // Time left, estimated from progress so far; shown once the estimate is meaningful.
  const uploadEtaText = (() => {
    if (!uploading || uploadProgress < 2 || uploadProgress >= 100 || elapsedSeconds < 8) return ''
    const secondsLeft = elapsedSeconds * (100 - uploadProgress) / uploadProgress
    if (secondsLeft < 60) return tt('gallery.upload_eta_under_minute')
    return tt('gallery.upload_eta_minutes', { n: Math.round(secondsLeft / 60) })
  })()
  // The folder the upload started in (it keeps going there even if another folder is opened).
  const [uploadFolderName, setUploadFolderName] = useState('')
  useEffect(() => {
    if (uploading) setUploadFolderName((prev) => prev || dropFolderName)
    else setUploadFolderName('')
  }, [uploading, dropFolderName])

  useEffect(() => {
    if (!editingFolderId) return
    if (editingFolderId === DEFAULT_FOLDER_ID) {
      if (!showDefaultTab) {
        setEditingFolderId(null)
        setEditingFolderName('')
        setRenamingFolderId(null)
      }
      return
    }
    if (!galleryFolders.some((folder) => folder.id === editingFolderId)) {
      setEditingFolderId(null)
      setEditingFolderName('')
      setRenamingFolderId(null)
    }
  }, [editingFolderId, galleryFolders, showDefaultTab])

  useEffect(() => () => {
    if (copyLinkTimeoutRef.current) {
      window.clearTimeout(copyLinkTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    if (!folderMenuId) return undefined

    const closeOnOutsideClick = (event) => {
      if (!folderMenuRef.current?.contains(event.target)) setFolderMenuId(null)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setFolderMenuId(null)
    }
    const closeOnViewportChange = () => setFolderMenuId(null)

    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    window.addEventListener('resize', closeOnViewportChange)
    window.addEventListener('scroll', closeOnViewportChange, true)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
      window.removeEventListener('resize', closeOnViewportChange)
      window.removeEventListener('scroll', closeOnViewportChange, true)
    }
  }, [folderMenuId])

  useEffect(() => {
    setFolderMenuId(null)
  }, [activeFolderId])

  const startFolderRename = (event, folder) => {
    event?.preventDefault?.()
    event?.stopPropagation?.()
    setEditingFolderId(folder.id)
    setEditingFolderName(folder.name || '')
  }

  const cancelFolderRename = () => {
    setEditingFolderId(null)
    setEditingFolderName('')
    setRenamingFolderId(null)
  }

  const handleFolderDragStart = (event, folderId) => {
    if (!folderId || editingFolderId === folderId) return
    try {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', folderId)
    } catch (_) {
    }
    setDraggedFolderId(folderId)
    setDragOverDropIndex(null)
  }

  const handleFolderDragOver = (event, dropIndex) => {
    if (!draggedFolderId || typeof dropIndex !== 'number') return
    event.preventDefault()
    try {
      event.dataTransfer.dropEffect = 'move'
    } catch (_) {
    }
    if (dragOverDropIndex !== dropIndex) {
      setDragOverDropIndex(dropIndex)
    }
  }

  const handleFolderDragLeave = (event, dropIndex) => {
    const nextTarget = event.relatedTarget
    if (nextTarget && event.currentTarget.contains(nextTarget)) return
    if (dragOverDropIndex === dropIndex) {
      setDragOverDropIndex(null)
    }
  }

  const handleFolderDrop = async (event, dropIndex) => {
    event.preventDefault()
    if (!draggedFolderId || typeof dropIndex !== 'number') {
      setDragOverDropIndex(null)
      return
    }

    const activeDraggedFolderId = draggedFolderId
    const sourceIndex = galleryFolders.findIndex((folder) => folder.id === activeDraggedFolderId)
    if (sourceIndex === -1) {
      setDragOverDropIndex(null)
      setDraggedFolderId(null)
      return
    }

    const remainingFolders = galleryFolders.filter((folder) => folder.id !== activeDraggedFolderId)
    const adjustedDropIndex = sourceIndex < dropIndex ? dropIndex - 1 : dropIndex
    const clampedDropIndex = Math.max(0, Math.min(adjustedDropIndex, remainingFolders.length))

    let targetFolderId = ''
    let insertPosition = 'before'
    if (clampedDropIndex <= 0) {
      targetFolderId = remainingFolders[0]?.id || ''
      insertPosition = 'before'
    } else if (clampedDropIndex >= remainingFolders.length) {
      targetFolderId = remainingFolders[remainingFolders.length - 1]?.id || ''
      insertPosition = 'after'
    } else {
      targetFolderId = remainingFolders[clampedDropIndex]?.id || ''
      insertPosition = 'before'
    }

    setDragOverDropIndex(null)
    setDraggedFolderId(null)
    if (!targetFolderId) return
    try {
      await onReorderFolders?.(activeDraggedFolderId, targetFolderId, insertPosition)
    } catch (_) {
    }
  }

  const handleFolderDragEnd = () => {
    setDraggedFolderId(null)
    setDragOverDropIndex(null)
  }

  const renderFolderDropZone = (dropIndex) => {
    const isActive = !!draggedFolderId && dragOverDropIndex === dropIndex

    return (
      <div
        key={`folder-drop-zone-${dropIndex}`}
        onDragOver={(event) => handleFolderDragOver(event, dropIndex)}
        onDragLeave={(event) => handleFolderDragLeave(event, dropIndex)}
        onDrop={(event) => handleFolderDrop(event, dropIndex)}
        aria-hidden="true"
        style={{
          flex: '0 0 auto',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: isActive ? 24 : 8,
          height: isActive ? 24 : 8,
          transition: 'width 0.15s ease, height 0.15s ease',
        }}
      >
        <span
          style={{
            width: 2,
            height: isActive ? 24 : 8,
            borderRadius: 999,
            background: isActive ? '#2b2a28' : 'transparent',
            transition: 'height 0.15s ease, background 0.15s ease',
            pointerEvents: 'none',
          }}
        />
      </div>
    )
  }

  const closeSendLinkModal = () => {
    if (sendingLink) return
    setSendLinkOpen(false)
    setSendLinkTab('link')
    setSendLinkEmail('')
    setSendLinkName('')
    setSendLinkPassword('')
    setCopyLinkSuccess(false)
    if (copyLinkTimeoutRef.current) {
      window.clearTimeout(copyLinkTimeoutRef.current)
      copyLinkTimeoutRef.current = null
    }
  }

  const openSendLinkModal = () => {
    setSendLinkOpen(true)
    setSendLinkTab('link')
    setSendLinkEmail('')
    setSendLinkName('')
    setSendLinkPassword('')
    setCopyLinkSuccess(false)
  }

  const ensureGalleryShareUrl = () => {
    if (!galleryShareUrl) {
      alert(tt('gallery.linkul_galeriei_nu_este_disponibil'))
      return ''
    }
    return galleryShareUrl
  }

  const ensureProtectedSharePassword = () => {
    const password = String(sendLinkPassword || '').trim()
    if (isPasswordProtected && !password) {
      setSendLinkTab('email')
      alert(tt('gallery.introdu_parola_galeriei_in_tabul'))
      return ''
    }
    return password
  }

  const handleCopyGalleryLink = async () => {
    const shareUrl = ensureGalleryShareUrl()
    if (!shareUrl) return

    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl)
      } else {
        throw new Error('Clipboard API unavailable')
      }
      setCopyLinkSuccess(true)
      trackEvent('share', { method: 'copy_link', content_type: 'gallery' })
      void markFirstStep('send')
      if (copyLinkTimeoutRef.current) {
        window.clearTimeout(copyLinkTimeoutRef.current)
      }
      copyLinkTimeoutRef.current = window.setTimeout(() => {
        setCopyLinkSuccess(false)
        copyLinkTimeoutRef.current = null
      }, 2000)
    } catch (_) {
      window.prompt(tt('gallery.copiaza_linkul_galeriei'), shareUrl)
    }
  }

  const handleShareWhatsApp = () => {
    const shareUrl = ensureGalleryShareUrl()
    if (!shareUrl) return

    const password = ensureProtectedSharePassword()
    if (isPasswordProtected && !password) return

    const message = isPasswordProtected
      ? tt('gallery.buna_gasesti_galeria_ta_foto', { v0: shareUrl, v1: password })
      : tt('gallery.buna_gasesti_galeria_ta_foto_2', { v0: shareUrl })

    window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer')
    trackEvent('share', { method: 'whatsapp', content_type: 'gallery' })
    void markFirstStep('send')
  }

  const handleShareMessenger = () => {
    const shareUrl = ensureGalleryShareUrl()
    if (!shareUrl) return
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`, '_blank', 'noopener,noreferrer')
    trackEvent('share', { method: 'messenger', content_type: 'gallery' })
    void markFirstStep('send')
  }

  const handleSendGalleryLink = async () => {
    const clientEmail = String(sendLinkEmail || '').trim()
    const clientName = String(sendLinkName || '').trim()
    const galleryPassword = String(sendLinkPassword || '').trim()

    if (!clientEmail) {
      alert(tt('gallery.introdu_adresa_de_email_a'))
      return
    }
    if (!clientName) {
      alert(tt('gallery.enter_client_name'))
      return
    }
    if (isPasswordProtected && !galleryPassword) {
      alert(tt('gallery.introdu_parola_galeriei_pentru_email'))
      return
    }

    setSendingLink(true)
    try {
      await sendGalleryLinkCallable({
        galleryId: galerie?.id,
        clientEmail,
        clientName,
        galleryPassword: isPasswordProtected ? galleryPassword : '',
      })
      trackEvent('share', { method: 'email', content_type: 'gallery' })
    void markFirstStep('send')
      setSendLinkOpen(false)
      setSendLinkEmail('')
      setSendLinkName('')
      setSendLinkPassword('')
      alert(tt('gallery.link_emailed'))
    } catch (error) {
      console.error('Error sending gallery link:', error)
      alert(error?.message || tt('gallery.nu_am_putut_trimite_emailul'))
    } finally {
      setSendingLink(false)
    }
  }

  const cancelNewFolder = () => {
    setCreatingFolder(false)
    setNewFolderName('')
  }

  const saveNewFolder = async () => {
    const name = String(newFolderName || '').trim()
    if (!name || savingNewFolder) return
    setSavingNewFolder(true)
    try {
      const created = await onCreateFolder?.(name)
      if (created) cancelNewFolder()
    } finally {
      setSavingNewFolder(false)
    }
  }

  const saveFolderRename = async (folder) => {
    const nextName = String(editingFolderName || '').trim()
    if (!folder?.id) return
    if (!nextName) {
      cancelFolderRename()
      return
    }
    if (nextName === String(folder.name || '').trim()) {
      cancelFolderRename()
      return
    }

    setRenamingFolderId(folder.id)
    try {
      await onRenameFolder?.(folder.id, nextName)
      cancelFolderRename()
    } catch (_) {
    } finally {
      setRenamingFolderId(null)
    }
  }

  const renderFolderTab = (folder, count, isActive, folderIndex = -1) => {
    const isEditing = editingFolderId === folder.id
    const isSaving = renamingFolderId === folder.id
    const isDefaultFolder = folder.id === DEFAULT_FOLDER_ID
    const canMoveLeft = !isDefaultFolder && folderIndex > 0
    const canMoveRight = !isDefaultFolder && folderIndex >= 0 && folderIndex < galleryFolders.length - 1

    const closeFolderMenu = () => setFolderMenuId(null)
    const openUploadForFolder = () => {
      onSelectFolder?.(folder.id)
      closeFolderMenu()
      fileInputRef.current?.click()
    }

    return (
      <div className={`dashboard-folder-tab${isActive ? ' is-active' : ''}${isEditing ? ' is-editing' : ''}`}>
        {isEditing ? (
          <div
            className="dashboard-folder-rename"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) cancelFolderRename()
            }}
          >
            <input
              type="text"
              value={editingFolderName}
              autoFocus
              disabled={isSaving}
              onChange={(event) => setEditingFolderName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  saveFolderRename(folder)
                }
                if (event.key === 'Escape') {
                  event.preventDefault()
                  cancelFolderRename()
                }
              }}
              className="dashboard-folder-rename-input"
              aria-label={`Nume folder ${folder.name}`}
            />
            <button
              type="button"
              className="dashboard-folder-rename-action is-save"
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                saveFolderRename(folder)
              }}
              disabled={isSaving}
              aria-label={tt('gallery.salveaza_numele_folderului')}
            >
              <Check size={13} />
            </button>
            <button
              type="button"
              className="dashboard-folder-rename-action"
              onClick={(event) => {
                event.preventDefault()
                event.stopPropagation()
                cancelFolderRename()
              }}
              disabled={isSaving}
              aria-label={tt('gallery.anuleaza_redenumirea')}
            >
              <X size={13} />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              className={`dashboard-folder-chip${isActive ? ' is-active' : ''}`}
              onClick={() => onSelectFolder?.(folder.id)}
              onDoubleClick={(event) => startFolderRename(event, folder)}
              title={folder.name}
            >
              <span>{folder.name}</span>
              <span className="dashboard-folder-chip-count">{count}</span>
            </button>
            <div
              className="dashboard-folder-menu-wrap"
              ref={folderMenuId === folder.id ? folderMenuRef : null}
            >
              <button
                type="button"
                className="dashboard-folder-menu-trigger"
                onClick={(event) => {
                  event.preventDefault()
                  event.stopPropagation()
                  if (folderMenuId === folder.id) {
                    closeFolderMenu()
                    return
                  }
                  const rect = event.currentTarget.getBoundingClientRect()
                  const menuWidth = 198
                  setFolderMenuPosition({
                    top: rect.bottom + 6,
                    left: Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)),
                  })
                  setFolderMenuId(folder.id)
                }}
                aria-label={tt('gallery.mai_multe_actiuni_pentru_folder', { v0: folder.name })}
                aria-expanded={folderMenuId === folder.id}
                title={tt('gallery.mai_multe_actiuni')}
              >
                <MoreHorizontal size={15} />
              </button>
              {folderMenuId === folder.id && (
                <div
                  className="dashboard-folder-menu"
                  role="menu"
                  style={folderMenuPosition || undefined}
                >
                  <button type="button" role="menuitem" onClick={openUploadForFolder}>
                    <ImagePlus size={14} />
                    <span>{tt('gallery.adauga_fotografii')}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={(event) => {
                      closeFolderMenu()
                      startFolderRename(event, folder)
                    }}
                  >
                    <Pencil size={14} />
                    <span>{tt('gallery.redenumeste')}</span>
                  </button>
                  {(canMoveLeft || canMoveRight) && <div className="dashboard-folder-menu-separator" />}
                  {canMoveLeft && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeFolderMenu()
                        onReorderFolders?.(folder.id, galleryFolders[folderIndex - 1].id, 'before')
                      }}
                    >
                      <ChevronLeft size={14} />
                      <span>{tt('gallery.muta_la_stanga')}</span>
                    </button>
                  )}
                  {canMoveRight && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeFolderMenu()
                        onReorderFolders?.(folder.id, galleryFolders[folderIndex + 1].id, 'after')
                      }}
                    >
                      <ChevronRight size={14} />
                      <span>{tt('gallery.muta_la_dreapta')}</span>
                    </button>
                  )}
                  {!isDefaultFolder && (
                    <>
                      <div className="dashboard-folder-menu-separator" />
                      <button
                        type="button"
                        role="menuitem"
                        className="is-danger"
                        onClick={(event) => {
                          event.preventDefault()
                          event.stopPropagation()
                          closeFolderMenu()
                          onDeleteFolder?.(folder.id)
                        }}
                      >
                        <Trash2 size={14} />
                        <span>{tt('gallery.sterge_folderul')}</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    )
  }

  return (
    <div className="dashboard-root">
      <GalleryDropOverlay visible={fileDragActive} folderName={dropFolderName} busy={false} />
      <div className="dashboard-gallery-header dashboard-gallery-header--fine">
        <button onClick={onBack} className="dashboard-back-btn">
          {tt('gallery.inapoi')}
        </button>
        <div className="dashboard-gallery-hero">
        <div className="dashboard-gallery-heading">
          <h2 className="dashboard-gallery-title">{galerie.nume}</h2>
          <p className="dashboard-gallery-subtitle" title={subtitle}>
            {formatGalleryMeta(galerie, totalPhotosCount).map((part, index) => (
              <span key={index}>{part}</span>
            ))}
          </p>
        </div>
        <div className="dashboard-header-actions">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*"
            onChange={onUploadPoze}
            className="dashboard-file-input-hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="btn-primary dashboard-add-poze-btn"
          >
            {tt('gallery.adauga_poze')}
          </button>
          <AdminSelections galerie={galerie} userId={user?.uid} />
          <GalleryReviews galerie={galerie} />
          <button
            type="button"
            onClick={openSendLinkModal}
            className="dashboard-preview-btn"
            title={tt('gallery.trimite_galeria')}
          >
            <Send size={15} />
            <span className="dashboard-btn-label">{tt('gallery.trimite_galeria')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (onPreview) onPreview(galerie)
              else {
                const previewPath = getGalleryPublicPath(galerie)
                if (previewPath) window.open(previewPath, '_blank')
              }
            }}
            className="dashboard-preview-btn dashboard-preview-btn--client"
            title={tt('gallery.deschide_galeria_asa_cum_o')}
          >
            <Eye size={15} />
            <span className="dashboard-btn-label">{tt('gallery.preview_client')}</span>
          </button>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="dashboard-settings-btn"
            title={tt('gallery.setari_galerie')}
            aria-label={tt('gallery.setari_galerie')}
          >
            <Settings size={16} />
          </button>
        </div>
        </div>
      </div>

      <div className="dashboard-folders-section">
        <div className="dashboard-folders-list">
          {showDefaultTab && (
            renderFolderTab(defaultFolder, defaultPhotosCount, activeFolderId === DEFAULT_FOLDER_ID)
          )}

          {hasExplicitFolders && (
            <>
              {renderFolderDropZone(0)}
              {galleryFolders.map((folder, index) => (
                <Fragment key={folder.id}>
                  <div
                    draggable={editingFolderId !== folder.id}
                    onDragStart={(event) => handleFolderDragStart(event, folder.id)}
                    onDragEnd={handleFolderDragEnd}
                    className="dashboard-folder-draggable"
                    style={{ opacity: draggedFolderId === folder.id ? 0.55 : 1 }}
                  >
                    {renderFolderTab(folder, Number(folder.photoCount || 0), activeFolderId === folder.id, index)}
                  </div>
                  {renderFolderDropZone(index + 1)}
                </Fragment>
              ))}
            </>
          )}

          {creatingFolder ? (
            <div
              className="dashboard-folder-tab is-editing"
              ref={(node) => {
                // On narrow screens the folder bar scrolls sideways: bring the field and its buttons into view.
                if (node) node.scrollIntoView({ block: 'nearest', inline: 'end' })
              }}
            >
              <div
                className="dashboard-folder-rename"
                onBlur={(event) => {
                  if (savingNewFolder) return
                  if (!event.currentTarget.contains(event.relatedTarget) && !newFolderName.trim()) cancelNewFolder()
                }}
              >
                <input
                  type="text"
                  value={newFolderName}
                  autoFocus
                  maxLength={80}
                  disabled={savingNewFolder}
                  placeholder={tt('gallery.folder_nou_placeholder')}
                  onChange={(event) => setNewFolderName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      saveNewFolder()
                    }
                    if (event.key === 'Escape') {
                      event.preventDefault()
                      cancelNewFolder()
                    }
                  }}
                  className="dashboard-folder-rename-input"
                  aria-label={tt('gallery.folder_nou')}
                />
                <button
                  type="button"
                  className="dashboard-folder-rename-action is-save"
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    saveNewFolder()
                  }}
                  disabled={savingNewFolder || !newFolderName.trim()}
                  aria-label={tt('gallery.creeaza_folderul')}
                >
                  <Check size={13} />
                </button>
                <button
                  type="button"
                  className="dashboard-folder-rename-action"
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    cancelNewFolder()
                  }}
                  disabled={savingNewFolder}
                  aria-label={tt('gallery.anuleaza_folderul_nou')}
                >
                  <X size={13} />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="dashboard-folder-add-btn"
              onClick={() => {
                setNewFolderName('')
                setCreatingFolder(true)
              }}
            >
              <FolderPlus size={15} />
              <span>{tt('gallery.folder_nou')}</span>
            </button>
          )}

          {loadingFolders && (
            <span className="dashboard-folder-loading">{tt('gallery.se_incarca_foldere')}</span>
          )}
        </div>
        {pozeGalerie.length > 1 && (
          <label className="dashboard-photo-sort">
            <span>{tt('gallery.sort_label')}</span>
            <select value={photoSort} onChange={(e) => setPhotoSort(e.target.value)}>
              <option value="upload">{tt('gallery.sort_upload')}</option>
              <option value="name">{tt('gallery.sort_name')}</option>
              <option value="downloads">{tt('gallery.sort_downloads')}</option>
              {pickCounts.size > 0 && <option value="picks">{tt('gallery.sort_picks')}</option>}
            </select>
          </label>
        )}
      </div>

      <div className="dashboard-gallery-content">
        {loadingPoze ? (
          <div className="dashboard-loading-state">
            <p>{tt('gallery.se_incarca_pozele')}</p>
          </div>
        ) : pozeGalerie.length === 0 ? (
          <div className="dashboard-empty-state">
            <ImagePlus className="gallery-empty-photos-icon" size={34} strokeWidth={1.1} aria-hidden="true" />
            <p className="dashboard-empty-text">
              {activeFolderId === DEFAULT_FOLDER_ID ? tt('gallery.defaultfoldername_nu_are_poze_inca', { v0: defaultFolderName }) : tt('gallery.acest_folder_nu_are_poze')}
            </p>
            <button type="button" onClick={() => fileInputRef.current?.click()} className="gallery-empty-photos-btn">
              {tt('gallery.adauga_prima_poza')}
            </button>
          </div>
        ) : (
          <>
            <Masonry
              breakpointCols={masonryBreakpoints}
              className="masonry-grid"
              columnClassName="masonry-grid_column"
            >
              {sortedPozeGalerie.map((poza) => (
                <GalleryPhotoTile
                  key={poza.key}
                  photo={poza}
                  onDeletePoza={onDeletePoza}
                  isSelected={selectedKeys.has(poza.key)}
                  onToggleSelect={toggleSelect}
                  selectionMode={selectionMode}
                  picks={pickCounts.get(poza.key) || 0}
                />
              ))}
            </Masonry>

            {selectionMode && (
              <div className="gallery-selection-toolbar">
                <span className="gallery-selection-toolbar__count">
                  {selectedKeys.size} {selectedKeys.size === 1 ? tt('gallery.fotografie_selectata') : tt('gallery.fotografii_selectate')}
                </span>
                <button className="gallery-selection-toolbar__btn" onClick={selectAll}>
                  {tt('gallery.selecteaza_tot')}
                </button>
                <button className="gallery-selection-toolbar__btn" onClick={clearSelection}>
                  {tt('gallery.anuleaza_selectia')}
                </button>
                <button
                  className="gallery-selection-toolbar__btn gallery-selection-toolbar__btn--delete"
                  onClick={handleBatchDelete}
                  disabled={batchDeleting}
                >
                  {batchDeleting ? tt('gallery.se_sterge') : tt('gallery.delete_n', { n: selectedKeys.size, what: selectedKeys.size === 1 ? tt('common.photo') : tt('common.photos') })}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <GallerySettingsModal
        user={user}
        galerie={galerie}
        pozeGalerie={allPozeGalerie}
        mode="edit"
        open={settingsOpen}
        onDeleted={async (galleryId) => {
          await onDeleteGallery?.(galleryId)
          setSettingsOpen(false)
          onBack?.()
        }}
        onClose={() => setSettingsOpen(false)}
      />

      {sendLinkOpen && (
        <div className="gallery-config-overlay" onClick={closeSendLinkModal}>
          <div className="gallery-config-modal gallery-share-modal" onClick={(event) => event.stopPropagation()}>
            <style>{shareOptionsModalCss}</style>
            <div className="gallery-config-header">
              <h3>{tt('gallery.trimite_galeria')}</h3>
              <button type="button" className="gallery-config-close" onClick={closeSendLinkModal}>
                ×
              </button>
            </div>

            <div className="gallery-config-body">
              <section className="gallery-config-card">
                <div className="gallery-share-tabs" role="tablist" aria-label={tt('gallery.optiuni_trimitere_galerie')}>
                  <button
                    type="button"
                    className={`gallery-share-tab ${sendLinkTab === 'link' ? 'is-active' : ''}`}
                    onClick={() => setSendLinkTab('link')}
                    role="tab"
                    aria-selected={sendLinkTab === 'link'}
                  >
                    Link & Social
                  </button>
                  <button
                    type="button"
                    className={`gallery-share-tab ${sendLinkTab === 'email' ? 'is-active' : ''}`}
                    onClick={() => setSendLinkTab('email')}
                    role="tab"
                    aria-selected={sendLinkTab === 'email'}
                  >
                    Email
                  </button>
                </div>

                {sendLinkTab === 'link' ? (
                  <div className="gallery-share-link-panel">
                    <div className="gallery-share-url-row">
                      <input
                        type="text"
                        readOnly
                        value={galleryShareUrl}
                        className="gallery-share-url-input"
                      />
                      <button
                        type="button"
                        onClick={handleCopyGalleryLink}
                        className="gallery-share-copy-btn"
                        disabled={sendingLink}
                      >
                        {copyLinkSuccess ? tt('gallery.copiat') : tt('gallery.copiaza')}
                      </button>
                    </div>

                    <div className="gallery-share-social-grid">
                      <button
                        type="button"
                        onClick={handleShareWhatsApp}
                        className="gallery-share-social-btn"
                        disabled={sendingLink}
                      >
                        <span className="gallery-share-social-btn__icon">
                          <MessageCircle size={20} />
                        </span>
                        <span className="gallery-share-social-btn__label">WhatsApp</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleShareMessenger}
                        className="gallery-share-social-btn"
                        disabled={sendingLink}
                      >
                        <span className="gallery-share-social-btn__icon gallery-share-social-btn__icon--messenger">
                          f
                        </span>
                        <span className="gallery-share-social-btn__label">Messenger</span>
                      </button>
                    </div>

                    <div className="gallery-share-divider">
                      <span className="gallery-share-divider__text">
                        {tt('gallery.sau_trimite_prin_email')}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="gallery-share-email-panel">
                    <label className="gallery-config-label">{tt('gallery.nume_client')}</label>
                    <input
                      type="text"
                      value={sendLinkName}
                      onChange={(event) => setSendLinkName(event.target.value)}
                      className="gallery-config-input"
                      placeholder="Ex: Ana Popescu"
                      disabled={sendingLink}
                    />

                    <label className="gallery-config-label">{tt('gallery.email_client')}</label>
                    <input
                      type="email"
                      value={sendLinkEmail}
                      onChange={(event) => setSendLinkEmail(event.target.value)}
                      className="gallery-config-input"
                      placeholder="client@email.com"
                      disabled={sendingLink}
                    />

                    {isPasswordProtected && (
                      <>
                        <label className="gallery-config-label">{tt('gallery.parola_galeriei')}</label>
                        <input
                          type="text"
                          value={sendLinkPassword}
                          onChange={(event) => setSendLinkPassword(event.target.value)}
                          className="gallery-config-input"
                          placeholder={tt('gallery.introdu_parola_pe_care_vrei')}
                          disabled={sendingLink}
                        />
                        <p className="gallery-config-sub-label">
                          {tt('gallery.galeria_este_protejata_cu_parola')}
                        </p>
                      </>
                    )}

                    <button
                      type="button"
                      className="gallery-share-email-submit"
                      onClick={handleSendGalleryLink}
                      disabled={sendingLink}
                    >
                      {sendingLink ? tt('gallery.se_trimite') : tt('gallery.trimite_email')}
                    </button>
                  </div>
                )}
              </section>
            </div>

            <div className="gallery-config-actions">
              <button type="button" className="btn-secondary" onClick={closeSendLinkModal} disabled={sendingLink}>
                {tt('gallery.anuleaza')}
              </button>
            </div>
          </div>
        </div>
      )}

      {uploading && (
        <>
          <style>{uploadProgressOverlayCss}</style>
          <div className="gallery-upload-progress-overlay" role="status" aria-live="polite">
            <p className="gallery-upload-progress-overlay__label">
              {(uploadFolderLabel?.current || uploadFolderName)
                ? tt('gallery.upload_into', { name: uploadFolderLabel?.current || uploadFolderName })
                : tt('gallery.upload_uploading')}
              {uploadFolderLabel?.next?.length > 0 && (
                <> · {tt('gallery.upload_then', { names: uploadFolderLabel.next.join(', ') })}</>
              )}
            </p>
            <p className="gallery-upload-progress-overlay__count">
              {tt('gallery.upload_count', { done: uploadedCount, total: totalCount })}
            </p>
            <div className="gallery-upload-progress-overlay__track">
              <div
                className="gallery-upload-progress-overlay__fill"
                style={{ width: `${Math.min(100, Math.max(0, uploadProgress))}%` }}
              />
            </div>
            <div className="gallery-upload-progress-overlay__meta">
              <span>
                {[`${uploadProgress}%`, `${uploadSpeedMbPerSecond.toFixed(1)} MB/s`, uploadEtaText]
                  .filter(Boolean)
                  .join('  ·  ')}
              </span>
              <button
                type="button"
                className="gallery-upload-progress-overlay__stop"
                onClick={() => onCancelUpload?.()}
              >
                {tt('gallery.upload_stop')}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
