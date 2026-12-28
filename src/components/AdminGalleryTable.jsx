import { useState, useEffect, useRef, useMemo } from 'react'
import { tt, getLocale } from '../i18n'
import {
  MoreVertical,
  Settings,
  Eye,
  Pin,
  Trash2,
  Link2,
  Archive,
  ArchiveRestore,
  ImagePlus,
  Heart,
} from 'lucide-react'
import GallerySettingsModal from './GallerySettingsModal'
import { useGalleryCategories } from '../hooks/useGalleryCategories'
import {
  CATEGORY_FILTER_ALL,
  CATEGORY_FILTER_NONE,
  categoryLabel,
  categoryOptions,
  matchesCategoryFilter,
} from '../modules/galleries/gallery-categories'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { formatBytes, formatDateRO, CATEGORII_FILTRU } from '../utils/galleryUtils'
import { getGalleryPublicUrl } from '../utils/publicLinks'

import './Dashboard.css'
import './GalleryList.css'
import { imageFilesFrom, readDroppedFolders } from '../hooks/useFileDrop'
import { takeDroppedEntries } from '../modules/media/dropped-folders'
import { activationErrorKey } from '../modules/galleries/activation-error'
import { FirstStepsWelcome } from './FirstSteps'
import { galleryExpiryMillis, isExpiringSoon } from '../modules/galleries/expiring-galleries'
import { markFirstStep } from '../hooks/useFirstSteps'
import { lastViewInfo } from '../modules/galleries/gallery-insights'

const { auth: authService, galleries: galleriesService, media: mediaService } = getAppServices()

const PINNED_STORAGE_KEY = 'mina-pinned-galleries'
const TRASH_AUTO_DELETE_DAYS = 30

function readPinnedIdsFromStorage() {
  try {
    const rawCurrent = localStorage.getItem(PINNED_STORAGE_KEY)
    if (rawCurrent) {
      const parsedCurrent = JSON.parse(rawCurrent)
      if (Array.isArray(parsedCurrent)) return parsedCurrent
    }
  } catch (_) {
  }

  return []
}

function getDaysUntilAutoDelete(deletedAt) {
  if (!deletedAt) return null
  const d = deletedAt?.toDate ? deletedAt.toDate() : new Date(deletedAt)
  if (isNaN(d.getTime())) return null
  const now = new Date()
  const daysSince = Math.floor((now - d) / 86400000)
  return Math.max(0, TRASH_AUTO_DELETE_DAYS - daysSince)
}

function timestampToMillis(value) {
  if (!value) return 0
  const date = value?.toDate ? value.toDate() : new Date(value)
  return Number.isNaN(date.getTime()) ? 0 : date.getTime()
}

function computeShareTtlHours(dataExpirareRaw) {
  if (!dataExpirareRaw) return 24 * 30
  const expiresAt = new Date(dataExpirareRaw)
  if (Number.isNaN(expiresAt.getTime())) return 24 * 30
  const hours = Math.ceil((expiresAt.getTime() - Date.now()) / 3600000)
  return Math.max(1, Math.min(24 * 365, hours))
}

const IconSearch = () => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="11" cy="11" r="8" />
    <path d="M21 21l-4.35-4.35" />
  </svg>
)

function GalleryRow({
  galerie, user, onDeschide, onMoveToTrash, onDeletePermanently, onRestore, onPreview,
  isPinned, onTogglePin, isTrashView, isArchivedView, isSelected, onToggleSelect,
  onArchive, onUnarchive, onOpenSettings,
  isMenuOpen, onToggleMenu, onCloseMenu
}) {
  const [coverUrl, setCoverUrl] = useState(null)
  const [totalSize, setTotalSize] = useState(0)
  const [coverLoading, setCoverLoading] = useState(true)
  const [shouldLoadCover, setShouldLoadCover] = useState(false)
  const [copyTooltip, setCopyTooltip] = useState(false)
  const urlRef = useRef(null)
  const menuRef = useRef(null)
  const rowRef = useRef(null)

  const galleryUrl = getGalleryPublicUrl(galerie)

  // Not used for now (see handleCopy).
  // eslint-disable-next-line no-unused-vars
  const buildSecureShareUrl = async () => {
    if (!galerie?.id) return galleryUrl
    try {
      const idToken = await authService.getCurrentIdToken()
      if (!idToken) return galleryUrl

      const ttlHours = computeShareTtlHours(galerie?.dataExpirare ?? galerie?.expiresAt ?? galerie?.dataExpirarii)
      const shareData = await mediaService.createSecureShareToken(galerie.id, idToken, ttlHours)
      if (!shareData?.token) return galleryUrl

      const secureUrl = new URL(galleryUrl)
      secureUrl.searchParams.set('st', shareData.token)
      return secureUrl.toString()
    } catch (_) {
      return galleryUrl
    }
  }

  const handleCopy = async (e) => {
    e.stopPropagation()
    if (galleryUrl && navigator.clipboard?.writeText) {
      // The plain link, the same one "Send gallery" (WhatsApp, email) gives.
      // A secure link here locked the gallery: from then on the plain link
      // showed no photos and no saved selections. buildSecureShareUrl is kept,
      // unused, until secure links are offered on purpose.
      navigator.clipboard.writeText(galleryUrl)
      void markFirstStep('send')
      setCopyTooltip(true)
      setTimeout(() => setCopyTooltip(false), 1500)
    }
  }

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) onCloseMenu?.()
    }
    if (isMenuOpen) document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [isMenuOpen, onCloseMenu])

  useEffect(() => {
    setShouldLoadCover(false)
    setCoverLoading(true)
  }, [galerie?.id])

  useEffect(() => {
    const rowNode = rowRef.current
    if (!rowNode || typeof IntersectionObserver === 'undefined') {
      setShouldLoadCover(true)
      return () => {}
    }

    let observer = null
    observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting)
        if (isVisible) {
          setShouldLoadCover(true)
          observer?.disconnect()
        }
      },
      {
        root: null,
        rootMargin: '320px 0px',
        threshold: 0.01,
      }
    )

    observer.observe(rowNode)
    return () => {
      observer?.disconnect()
    }
  }, [galerie?.id])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        if (!cancelled) setTotalSize(Number(galerie?.storageBytes || 0))
        if (!shouldLoadCover) return

        const preferredCoverKey = galerie?.coverKey
        if (!preferredCoverKey) {
          if (!cancelled) setCoverUrl(null)
          return
        }

        const url = await mediaService.getPhotoUrl(preferredCoverKey, 'thumb')
        if (cancelled) {
          URL.revokeObjectURL(url)
        } else {
          urlRef.current = url
          setCoverUrl(url)
        }
      } catch (_) {
      } finally {
        if (!cancelled) setCoverLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current)
        urlRef.current = null
      }
    }
  }, [galerie.id, galerie.coverKey, galerie.storageBytes, shouldLoadCover, user.uid])

  const fileCount = galerie?.poze ?? 0
  const viewCount = Number(galerie?.vizualizari || 0)
  const galleryDownloadCount = Number(galerie?.descarcariGalerie || 0)
  const singleDownloadCount = Number(galerie?.descarcariIndividuale || 0)
  const selectionClientsCount = Number(galerie?.selectionClientsCount ?? Object.keys(galerie?.selectii || {}).length ?? 0)
  const selectionTotalCount = Number(galerie?.selectionTotalCount ?? galerie?.favorite?.length ?? 0)
  const metaBits = [tt('galleries.filecount_fisiere', { v0: fileCount }), formatBytes(totalSize)]
  if (viewCount > 0) metaBits.push(tt('galleries.viewcount_vizualizari', { v0: viewCount }))
  // Romanian: "20 de poze", "3 poze".
  const de = (n) => (getLocale().lang === 'ro' && n >= 20 && (n % 100 === 0 || n % 100 >= 20) ? 'de ' : '')
  // Total photo downloads before 8 dec 2026 can't be split, so only the
  // separate counts are shown.
  if (galleryDownloadCount > 0) {
    metaBits.push(tt(galleryDownloadCount === 1 ? 'galleries.gallery_downloads_one' : 'galleries.gallery_downloads', { n: galleryDownloadCount, de: de(galleryDownloadCount) }))
  }
  if (singleDownloadCount > 0) {
    metaBits.push(tt(singleDownloadCount === 1 ? 'galleries.single_downloads_one' : 'galleries.single_downloads', { n: singleDownloadCount, de: de(singleDownloadCount) }))
  }
  const metaText = metaBits.join(' · ')
  const dataEvenimentFormatted = galerie?.dataEveniment ? formatDateRO(galerie.dataEveniment) : null
  const dataExpirareRaw = galerie?.dataExpirare ?? galerie?.expiresAt ?? galerie?.dataExpirarii
  const dataExpirareFormatted = dataExpirareRaw ? formatDateRO(dataExpirareRaw) : null
  const expiryMillis = timestampToMillis(dataExpirareRaw)
  const isExpired = expiryMillis > 0 && expiryMillis < Date.now()
  const daysUntilAutoDelete = isTrashView ? getDaysUntilAutoDelete(galerie?.deletedAt) : null

  // Selections not sent yet by the client show too ("in progress").
  const selectionDraftCount = Number(galerie?.selectionDraftCount || 0)
  const activityText = selectionTotalCount > 0
    ? tt(selectionClientsCount === 1 || !selectionClientsCount ? 'galleries.activity_one' : 'galleries.activity_many', { clients: selectionClientsCount || 1, picks: selectionTotalCount })
      + (selectionDraftCount > 0 ? ' · ' + tt(selectionDraftCount === 1 ? 'galleries.activity_drafts_one' : 'galleries.activity_drafts', { n: selectionDraftCount }) : '')
    : tt('galleries.nicio_selectie_inca')
  const lastView = isTrashView ? null : lastViewInfo(galerie, getLocale().lang)
  const lastViewText = !lastView
    ? ''
    : lastView.kind === 'never'
      ? tt('galleries.last_view_never')
      : lastView.kind === 'recent'
        ? tt('galleries.last_view_recent')
        : tt('galleries.last_view_ago', { when: lastView.when })
  const statusLabel = isExpired
    ? tt('galleries.expirat')
    : fileCount === 0
      ? tt('galleries.in_pregatire')
      : selectionTotalCount > 0
        ? tt('galleries.selectii_primite')
        : tt('galleries.activ')

  const showArchiveInMenu = !isTrashView && !isArchivedView && onArchive
  const showUnarchiveInMenu = isArchivedView && onUnarchive

  return (
    <div
      ref={rowRef}
      className={`gallery-row ${isTrashView ? 'gallery-row-trash' : ''} ${isSelected ? 'is-selected' : ''}`}
      style={{
        position: 'relative',
        zIndex: isMenuOpen ? 200 : 1,
        background: isSelected ? 'rgba(0,0,0,0.03)' : undefined,
        boxShadow: isSelected ? 'inset 0 0 0 1.5px #2b2a28' : undefined,
      }}
    >
      <div
        className="gallery-row-col gallery-row-col-branding"
        onClick={() => onDeschide(galerie)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onDeschide(galerie); } }}
      >
        {!isTrashView && onToggleSelect && (
          <div className="gallery-row-checkbox-wrap" onClick={(e) => e.stopPropagation()}>
            <input
              type="checkbox"
              checked={!!isSelected}
              onChange={(e) => { e.stopPropagation(); onToggleSelect(galerie?.id, e.target.checked); }}
              className="gallery-row-checkbox"
            />
          </div>
        )}
        <div className="gallery-row-cover">
          {coverLoading ? (
            <div className="gallery-row-cover-placeholder" />
          ) : coverUrl ? (
            <img src={coverUrl} alt="" className="gallery-row-cover-img" />
          ) : (
            <div className="gallery-row-cover-placeholder" />
          )}
        </div>
        <div className="gallery-row-main">
          <h3 className="gallery-row-name">
            {isPinned && <Pin size={12} className="gallery-row-pin-icon" />}
            <span className="gallery-row-name-inner">{galerie?.nume}</span>
          </h3>
          <p className="gallery-row-meta">{metaText}</p>
        </div>
      </div>
      <div className="gallery-row-col gallery-row-col-stat gallery-row-col-activitate" data-label="Activitate">
        {selectionTotalCount > 0 && !isTrashView ? (
          // Straight to the clients' selections of this gallery.
          <button
            type="button"
            className="gallery-activity-summary has-activity gallery-activity-link"
            title={tt('galleries.open_selections')}
            onClick={(e) => {
              e.stopPropagation()
              try { sessionStorage.setItem('mina_open_selections', galerie.id) } catch (_) {}
              onDeschide(galerie)
            }}
          >
            <Heart size={13} className="gallery-activity-icon" />
            {activityText}
          </button>
        ) : (
          <span className={`gallery-activity-summary ${selectionTotalCount > 0 ? 'has-activity' : ''}`}>
            <Heart size={13} className="gallery-activity-icon" />
            {activityText}
          </span>
        )}
        {lastViewText && (
          <span className={`gallery-last-view${lastView.kind === 'never' ? ' is-never' : ''}`}>
            {lastViewText}
          </span>
        )}
      </div>
      <div className={`gallery-row-col gallery-row-col-stat gallery-row-col-date${dataEvenimentFormatted ? ' has-date' : ''}`} data-label="Data Eveniment">
        <span className="gallery-stat-label">{dataEvenimentFormatted ? `📅 ${dataEvenimentFormatted}` : '—'}</span>
      </div>
      <div className="gallery-row-col gallery-row-col-stat gallery-row-col-date gallery-row-col-status" data-label={isTrashView ? tt('galleries.stergere') : 'Status'}>
        {isTrashView && daysUntilAutoDelete != null ? (
          <span className="gallery-stat-label gallery-trash-days" title={tt('galleries.zile_ramase_pana_la_stergere')}>
            {daysUntilAutoDelete > 0
              ? tt('galleries.daysuntilautodelete_zile_pana_la_stergere', { v0: daysUntilAutoDelete })
              : tt('galleries.expirat_pentru_stergere')}
          </span>
        ) : (
          <>
            <span className={`gallery-stat-status ${isExpired ? 'gallery-stat-status-expirat' : fileCount === 0 ? 'gallery-stat-status-pregatire' : 'gallery-stat-status-activ'}`}>
              {statusLabel}
            </span>
            {dataExpirareFormatted && (
              <span className="gallery-stat-label" style={{ display: 'block', fontSize: '11px', color: '#857f77', marginTop: 2 }}>
                {isExpired ? tt('galleries.expirat_dataexpirareformatted', { v0: dataExpirareFormatted }) : tt('galleries.expira_dataexpirareformatted', { v0: dataExpirareFormatted })}
              </span>
            )}
          </>
        )}
      </div>
      <div className="gallery-row-col gallery-row-col-actions">
        {!isTrashView && (
          <div className="gallery-row-quick-actions">
            <button type="button" className="gallery-row-quick-btn" onClick={handleCopy} title={tt('galleries.copiaza_link')}>
              <Link2 size={16} />
              {copyTooltip && <span className="gallery-row-copy-tooltip">{tt('gallery.copiat')}</span>}
            </button>
          </div>
        )}
        {isTrashView && (
          <button
            type="button"
            className="gallery-row-restore-btn"
            onClick={(e) => { e.stopPropagation(); onRestore?.(galerie?.id); }}
          >
            {tt('galleries.restore')}
          </button>
        )}
        <div style={{ position: 'relative', display: 'inline-block' }} ref={menuRef}>
          <button
            onClick={(e) => { e.stopPropagation(); onToggleMenu?.(); }}
            className="gallery-row-kebab-btn"
            title={tt('galleries.meniu_actiuni')}
            aria-haspopup="true"
            aria-expanded={isMenuOpen}
          >
            <MoreVertical size={20} />
          </button>
          {isMenuOpen && (
            <div className="gallery-row-menu" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="gallery-row-menu-item"
                onClick={() => { onCloseMenu?.(); onOpenSettings?.(galerie); }}
              >
                <Settings size={16} />
                <span>{tt('galleries.setari_galerie')}</span>
              </button>
              <button
                type="button"
                className="gallery-row-menu-item"
                onClick={() => { onCloseMenu?.(); onPreview?.(galerie); }}
              >
                <Eye size={16} />
                <span>Preview</span>
              </button>
              <button
                type="button"
                className="gallery-row-menu-item"
                onClick={() => { onCloseMenu?.(); onTogglePin?.(galerie?.id); }}
              >
                <Pin size={16} />
                <span>{isPinned ? tt('galleries.unpin') : tt('galleries.fixeaza_galerie')}</span>
              </button>
              {showArchiveInMenu && (
                <button
                  type="button"
                  className="gallery-row-menu-item"
                  onClick={() => { onCloseMenu?.(); onArchive?.(galerie?.id); }}
                >
                  <Archive size={16} />
                  <span>{tt('galleries.arhiveaza')}</span>
                </button>
              )}
              {showUnarchiveInMenu && (
                <button
                  type="button"
                  className="gallery-row-menu-item"
                  onClick={() => { onCloseMenu?.(); onUnarchive(galerie?.id); }}
                >
                  <ArchiveRestore size={16} />
                  <span>{tt('galleries.reactiveaza')}</span>
                </button>
              )}
              <button
                type="button"
                className="gallery-row-menu-item gallery-row-menu-item-danger"
                onClick={() => {
                  onCloseMenu?.()
                  if (isTrashView) {
                    if (window.confirm(tt('galleries.sigur_vrei_sa_stergi_definitiv'))) {
                      onDeletePermanently?.(galerie?.id)
                    }
                  } else {
                    if (window.confirm(tt('galleries.sigur_vrei_sa_stergi_aceasta'))) {
                      onMoveToTrash?.(galerie?.id)
                    }
                  }
                }}
              >
                <Trash2 size={16} />
                <span>{isTrashView ? tt('galleries.sterge_definitiv') : tt('galleries.sterge_galerie')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function AdminGalleryTable({
  user,
  galerii,
  loading,
  activeTab,
  onDeschideGalerie,
  onGalleryCreated,
  onMoveToTrash,
  onDeletePermanently,
  onRestore,
  onPreview,
  onGalleryArchived,
  onGalleryUnarchived,
  onSelectTrash,
  onSelectGalleries,
  firstSteps = null,
}) {
  const [searchTerm, setSearchTerm] = useState('')
  const [categoryFilter, setCategoryFilter] = useState(CATEGORY_FILTER_ALL)
  const { categories: galleryCategories } = useGalleryCategories(user?.uid)
  const [statusFilter, setStatusFilter] = useState('active')
  const [sortOrder, setSortOrder] = useState('recent')
  const [createModalOpen, setCreateModalOpen] = useState(false)
  // Photos dropped on the list, as groups (see dropped-folders.js).
  const [createModalGroups, setCreateModalGroups] = useState([])
  const [selectedGaleriiIds, setSelectedGaleriiIds] = useState([])
  const [dragOverlayVisible, setDragOverlayVisible] = useState(false)
  const dragCounterRef = useRef(0)
  const [pinnedGaleriiIds, setPinnedGaleriiIds] = useState(() => readPinnedIdsFromStorage())
  const [settingsGalerie, setSettingsGalerie] = useState(null)
  const [openMenuId, setOpenMenuId] = useState(null)

  const handleTogglePin = (galerieId) => {
    setPinnedGaleriiIds((prev) => {
      const next = prev.includes(galerieId)
        ? prev.filter((id) => id !== galerieId)
        : [...prev, galerieId]
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }

  const handleArchive = async (id) => {
    try {
      await galleriesService.setGalleryStatus(id, 'archived')
      onGalleryArchived?.(id)
    } catch (error) {
      console.error('Error:', error)
      alert(tt('galleries.eroare_la_arhivare'))
    }
  }

  const handleUnarchive = async (id) => {
    try {
      await galleriesService.setGalleryStatus(id, 'active')
      onGalleryUnarchived?.(id)
    } catch (error) {
      console.error('Error:', error)
      alert(tt(activationErrorKey(error, 'galleries.eroare_la_restaurare_din_arhiva')))
    }
  }

  const handleToggleSelect = (id, checked) => {
    setSelectedGaleriiIds((prev) =>
      checked ? [...prev, id] : prev.filter((x) => x !== id)
    )
  }

  const handleBulkPin = () => {
    setPinnedGaleriiIds((prev) => {
      const next = [...new Set([...prev, ...visibleSelectedIds])]
      localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next))
      return next
    })
    setSelectedGaleriiIds([])
  }

  const handleMoveToTrashWithCleanup = async (id) => {
    await onMoveToTrash?.(id)
    setPinnedGaleriiIds((prev) => {
      const next = prev.filter((x) => x !== id)
      if (next.length !== prev.length) localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(next))
      return next
    })
  }

  const handleBulkMoveToTrash = async () => {
    if (!visibleSelectedIds.length || !window.confirm(tt('galleries.stergi_selectedgaleriiids_length_galerii', { v0: visibleSelectedIds.length }))) return
    for (const id of visibleSelectedIds) {
      await handleMoveToTrashWithCleanup(id)
    }
    setSelectedGaleriiIds([])
  }

  const handleEmptyTrash = async () => {
    const trashGalerii = galerii.filter((gallery) => gallery?.status === 'trash')
    if (!trashGalerii.length) return
    if (!window.confirm(tt('galleries.stergi_definitiv_toate_galeriile_din'))) return
    for (const gallery of trashGalerii) {
      await onDeletePermanently?.(gallery.id, { skipConfirm: true })
    }
  }

  const openCreateModal = (groups = []) => {
    setCreateModalGroups(Array.isArray(groups) ? groups : [])
    setCreateModalOpen(true)
  }

  const closeCreateModal = () => {
    setCreateModalOpen(false)
    setCreateModalGroups([])
  }

  // Must read the drop right away: the browser empties it after the event.
  const handleListDrop = (dataTransfer) => {
    const entries = takeDroppedEntries(dataTransfer)
    if (entries) {
      readDroppedFolders(entries)
        .then((groups) => (groups.length > 0 ? openCreateModal(groups) : alert(tt('dash.drop_no_photos'))))
        .catch((error) => {
          console.error('Error reading dropped folders:', error)
          alert(tt('dash.drop_no_photos'))
        })
      return
    }
    const files = imageFilesFrom(dataTransfer?.files)
    if (files.length > 0) openCreateModal([{ folderName: null, files, exactOnly: false }])
  }

  // The photographer's list, plus any category still used by a gallery but no longer in the list.
  const categoryFilterOptions = useMemo(
    () => (galerii || []).reduce((options, g) => categoryOptions(options, g?.categoria), galleryCategories),
    [galerii, galleryCategories],
  )

  useEffect(() => {
    if (categoryFilter === CATEGORY_FILTER_ALL || categoryFilter === CATEGORY_FILTER_NONE) return
    if (!categoryFilterOptions.includes(categoryFilter)) setCategoryFilter(CATEGORY_FILTER_ALL)
  }, [categoryFilter, categoryFilterOptions])

  const filteredGalerii = useMemo(() => {
    let list = galerii
    if (activeTab === 'trash') {
      list = list.filter(g => g?.status === 'trash')
    } else if (activeTab === 'galerii') {
      if (statusFilter === 'archived') {
        list = list.filter(g => g?.status === 'archived')
      } else if (statusFilter === 'expiring') {
        list = list.filter(g => isExpiringSoon(g))
      } else {
        list = list.filter(g => g?.status !== 'trash' && g?.status !== 'archived')
      }
    } else {
      return []
    }
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase().trim()
      list = list.filter(g => (g?.nume || '').toLowerCase().includes(term))
    }
    if (activeTab === 'galerii' && statusFilter === 'active' && categoryFilter !== CATEGORY_FILTER_ALL) {
      list = list.filter(g => matchesCategoryFilter(g, categoryFilter))
    }
    const sorted = [...list]
    // Expiring soon: the one that ends first comes first.
    if (activeTab === 'galerii' && statusFilter === 'expiring') {
      return sorted.sort((a, b) => galleryExpiryMillis(a) - galleryExpiryMillis(b))
    }
    sorted.sort((a, b) => {
      if (sortOrder === 'name') return String(a?.nume || '').localeCompare(String(b?.nume || ''), 'ro')
      if (sortOrder === 'event') return timestampToMillis(b?.dataEveniment) - timestampToMillis(a?.dataEveniment)
      if (sortOrder === 'expiry') {
        const aExpiry = timestampToMillis(a?.dataExpirare ?? a?.expiresAt) || Number.MAX_SAFE_INTEGER
        const bExpiry = timestampToMillis(b?.dataExpirare ?? b?.expiresAt) || Number.MAX_SAFE_INTEGER
        return aExpiry - bExpiry
      }
      return timestampToMillis(b?.updatedAt ?? b?.createdAt) - timestampToMillis(a?.updatedAt ?? a?.createdAt)
    })
    return sorted
  }, [galerii, searchTerm, activeTab, categoryFilter, statusFilter, sortOrder])

  const { pinnedGalerii, restGalerii } = useMemo(() => {
    if (activeTab !== 'galerii') return { pinnedGalerii: [], restGalerii: filteredGalerii }
    const pinned = filteredGalerii.filter(g => pinnedGaleriiIds.includes(g?.id))
    const rest = filteredGalerii.filter(g => !pinnedGaleriiIds.includes(g?.id))
    return { pinnedGalerii: pinned, restGalerii: rest }
  }, [filteredGalerii, activeTab, pinnedGaleriiIds])

  useEffect(() => {
    if (activeTab !== 'galerii') {
      setSelectedGaleriiIds([])
      return
    }
    const hasFiles = (e) => e.dataTransfer?.types?.includes('Files')
    const onDragEnter = (e) => {
      if (!hasFiles(e)) return
      dragCounterRef.current++
      const files = e.dataTransfer?.items
      if (files && Array.from(files).some((i) => i.kind === 'file')) {
        setDragOverlayVisible(true)
      }
    }
    const onDragLeave = (e) => {
      if (!hasFiles(e)) return
      dragCounterRef.current--
      if (dragCounterRef.current <= 0) {
        dragCounterRef.current = 0
        setDragOverlayVisible(false)
      }
    }
    const onDrop = (e) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      dragCounterRef.current = 0
      setDragOverlayVisible(false)
      handleListDrop(e.dataTransfer)
    }
    const onDragOver = (e) => { if (hasFiles(e)) e.preventDefault() }
    document.addEventListener('dragenter', onDragEnter)
    document.addEventListener('dragleave', onDragLeave)
    document.addEventListener('drop', onDrop)
    document.addEventListener('dragover', onDragOver)
    return () => {
      document.removeEventListener('dragenter', onDragEnter)
      document.removeEventListener('dragleave', onDragLeave)
      document.removeEventListener('drop', onDrop)
      document.removeEventListener('dragover', onDragOver)
    }
  }, [activeTab])

  // Only the ticked galleries that are on screen: one hidden by a filter or a
  // search must not be deleted with the others.
  const visibleSelectedIds = selectedGaleriiIds.filter((id) => filteredGalerii.some((g) => g?.id === id))

  const trashGalerii = galerii.filter((g) => g?.status === 'trash')

  const isArchivedView = activeTab === 'galerii' && statusFilter === 'archived'
  // Active, Archived and Trash are one set of filters under "Galerii".
  const showStatusToggle = activeTab === 'galerii' || activeTab === 'trash'
  const archivedCount = galerii.filter((g) => g?.status === 'archived').length
  const expiringCount = galerii.filter((g) => isExpiringSoon(g)).length
  const selectStatus = (status) => {
    setStatusFilter(status)
    if (activeTab === 'trash' && onSelectGalleries) onSelectGalleries()
  }
  const showAddButton = activeTab === 'galerii' && statusFilter === 'active'

  return (
    <>
      <div className="dashboard-controlbar">
        <div className="dashboard-controlbar-left">
          {showStatusToggle && (
            <div className="gallery-status-toggle">
              <button
                type="button"
                className={`gallery-status-btn ${activeTab !== 'trash' && statusFilter === 'active' ? 'active' : ''}`}
                onClick={() => selectStatus('active')}
              >
                {tt('galleries.active')}
              </button>
              <button
                type="button"
                className={`gallery-status-btn ${activeTab !== 'trash' && statusFilter === 'expiring' ? 'active' : ''}`}
                onClick={() => selectStatus('expiring')}
              >
                {tt('galleries.filter_expiring')}{expiringCount > 0 ? ` (${expiringCount})` : ''}
              </button>
              <button
                type="button"
                className={`gallery-status-btn ${activeTab !== 'trash' && statusFilter === 'archived' ? 'active' : ''}`}
                onClick={() => selectStatus('archived')}
              >
                {tt('galleries.filter_archived')}{archivedCount > 0 ? ` (${archivedCount})` : ''}
              </button>
              {onSelectTrash && (
                <button
                  type="button"
                  className={`gallery-status-btn ${activeTab === 'trash' ? 'active' : ''}`}
                  onClick={() => onSelectTrash()}
                >
                  {tt('galleries.filter_trash')}{trashGalerii.length > 0 ? ` (${trashGalerii.length})` : ''}
                </button>
              )}
            </div>
          )}
          <div className="dashboard-search-wrap">
            <IconSearch />
            <input
              type="search"
              placeholder={tt('galleries.cauta_galerii')}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="dashboard-search-input"
            />
          </div>
          {activeTab === 'galerii' && statusFilter === 'active' && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="dashboard-category-select"
            >
              <option value={CATEGORY_FILTER_ALL}>{tt('category.Toate categoriile')}</option>
              {categoryFilterOptions.map((cat) => (
                <option key={cat} value={cat}>{categoryLabel(cat, tt)}</option>
              ))}
              <option value={CATEGORY_FILTER_NONE}>{tt('gcategories.none')}</option>
            </select>
          )}
          {activeTab === 'galerii' && (
            <select
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
              className="dashboard-category-select dashboard-sort-select"
              aria-label={tt('galleries.sorteaza_galeriile')}
            >
              <option value="recent">{tt('galleries.activitate_recenta')}</option>
              <option value="event">{tt('galleries.data_evenimentului')}</option>
              <option value="expiry">{tt('galleries.expira_cel_mai_curand')}</option>
              <option value="name">{tt('galleries.nume_a_z')}</option>
            </select>
          )}
        </div>
      </div>

      <div className="dashboard-content">
        <div className="dashboard-section">
          <div className="dashboard-section-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <h2 className="dashboard-section-title">
                {activeTab === 'trash' ? tt('galleries.cos_de_gunoi') : statusFilter === 'archived' ? tt('galleries.galerii_arhivate') : statusFilter === 'expiring' ? tt('galleries.filter_expiring') : tt('galleries.galeriile_mele')}
              </h2>
              {activeTab === 'trash' && trashGalerii.length > 0 && (
                <button
                  type="button"
                  onClick={handleEmptyTrash}
                  style={{ color: '#c0392b', background: 'transparent', border: '1px solid #c0392b', borderRadius: 8, padding: '4px 12px', fontSize: 13, cursor: 'pointer' }}
                >
                  {tt('galleries.goleste_cosul')}
                </button>
              )}
            </div>
            {showAddButton && (
              <button
                onClick={() => openCreateModal()}
                className="btn-primary dashboard-add-galerie-btn"
              >
                {tt('galleries.adauga_galerie')}
              </button>
            )}
          </div>

          {loading ? (
            <div className="gallery-list-loading"><p>{tt('galleries.se_incarca_galeriile')}</p></div>
          ) : filteredGalerii.length === 0 ? (
            activeTab === 'galerii' && statusFilter === 'active' && !searchTerm.trim() && categoryFilter === CATEGORY_FILTER_ALL && firstSteps && galerii.length === 0 ? (
              <FirstStepsWelcome
                steps={firstSteps.steps}
                nextId={firstSteps.nextId}
                actions={{ ...firstSteps.actions, gallery: () => openCreateModal() }}
                onCreateGallery={() => openCreateModal()}
              />
            ) : activeTab === 'galerii' && statusFilter === 'active' && !searchTerm.trim() && categoryFilter === CATEGORY_FILTER_ALL ? (
              <div className="gallery-empty-state">
                <ImagePlus size={48} className="gallery-empty-icon" />
                <p className="gallery-empty-text">
                  {archivedCount > 0 ? tt('galleries.nicio_galerie_activa_acum') : tt('galleries.incepe_prin_a_crea_prima')}
                </p>
                {archivedCount > 0 && (
                  <button
                    type="button"
                    className="gallery-empty-link"
                    onClick={() => selectStatus('archived')}
                  >
                    {archivedCount === 1 ? tt('galleries.archived_hint_one') : tt('galleries.archived_hint_many', { n: archivedCount })}
                  </button>
                )}
                <button
                  type="button"
                  className="btn-primary gallery-empty-btn"
                  onClick={() => openCreateModal()}
                >
                  {tt('galleries.adauga_galerie_2')}
                </button>
              </div>
            ) : (
              <div className="gallery-list-empty">
                <p>
                  {activeTab === 'trash'
                    ? (searchTerm ? tt('galleries.nicio_galerie_in_cos_pentru', { v0: searchTerm }) : tt('galleries.cosul_de_gunoi_este_gol'))
                    : statusFilter === 'archived'
                      ? tt('galleries.nicio_galerie_arhivata')
                      : statusFilter === 'expiring'
                        ? tt('galleries.none_expiring')
                        : tt('galleries.no_match')}
                </p>
              </div>
            )
          ) : (
            <div className="gallery-list-wrapper">
              {activeTab === 'galerii' && pinnedGalerii.length > 0 && (
                <div className="gallery-list-section">
                  <h3 className="gallery-section-title">{tt('galleries.important')}</h3>
                  <div className="gallery-list-premium">
                    {pinnedGalerii.map((galerie) => (
                      <GalleryRow
                        key={galerie.id}
                        galerie={galerie}
                        user={user}
                        onDeschide={onDeschideGalerie}
                        onMoveToTrash={handleMoveToTrashWithCleanup}
                        onDeletePermanently={onDeletePermanently}
                        onRestore={onRestore}
                        onPreview={onPreview}
                        isPinned={true}
                        onTogglePin={handleTogglePin}
                        isTrashView={false}
                        isArchivedView={isArchivedView}
                        isSelected={selectedGaleriiIds.includes(galerie.id)}
                        onToggleSelect={handleToggleSelect}
                        onArchive={handleArchive}
                        onUnarchive={handleUnarchive}
                        onOpenSettings={setSettingsGalerie}
                        isMenuOpen={openMenuId === galerie.id}
                        onToggleMenu={() => setOpenMenuId((prev) => prev === galerie.id ? null : galerie.id)}
                        onCloseMenu={() => setOpenMenuId(null)}
                      />
                    ))}
                  </div>
                </div>
              )}
              {(activeTab === 'trash' ? filteredGalerii.length > 0 : restGalerii.length > 0) && (
                <div className="gallery-list-section">
                  {activeTab === 'galerii' && restGalerii.length > 0 && <h3 className="gallery-section-title">{tt('galleries.toate_galeriile')}</h3>}
                  <div className="gallery-list-premium">
                    {(activeTab === 'trash' ? filteredGalerii : restGalerii).map((galerie) => (
                      <GalleryRow
                        key={galerie.id}
                        galerie={galerie}
                        user={user}
                        onDeschide={onDeschideGalerie}
                        onMoveToTrash={handleMoveToTrashWithCleanup}
                        onDeletePermanently={onDeletePermanently}
                        onRestore={onRestore}
                        onPreview={onPreview}
                        isPinned={pinnedGaleriiIds.includes(galerie.id)}
                        onTogglePin={handleTogglePin}
                        isTrashView={activeTab === 'trash'}
                        isArchivedView={isArchivedView}
                        isSelected={selectedGaleriiIds.includes(galerie.id)}
                        onToggleSelect={activeTab === 'galerii' ? handleToggleSelect : undefined}
                        onArchive={handleArchive}
                        onUnarchive={handleUnarchive}
                        onOpenSettings={setSettingsGalerie}
                        isMenuOpen={openMenuId === galerie.id}
                        onToggleMenu={() => setOpenMenuId((prev) => prev === galerie.id ? null : galerie.id)}
                        onCloseMenu={() => setOpenMenuId(null)}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <GallerySettingsModal
            user={user}
            galerie={settingsGalerie}
            mode="edit"
            open={!!settingsGalerie}
            onDeleted={handleMoveToTrashWithCleanup}
            onSaved={() => setSettingsGalerie(null)}
            onClose={() => setSettingsGalerie(null)}
          />

          <GallerySettingsModal
            user={user}
            mode="create"
            open={createModalOpen}
            photosToUpload={createModalGroups.reduce((sum, group) => sum + group.files.length, 0)}
            onCreated={(gallery, folders) => onGalleryCreated?.(gallery, { folders, groups: createModalGroups })}
            onClose={closeCreateModal}
          />
        </div>
      </div>

      {activeTab === 'galerii' && statusFilter === 'active' && dragOverlayVisible && !createModalOpen && (
        <div
          className="gallery-drag-overlay"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            e.stopPropagation()
            handleListDrop(e.dataTransfer)
            dragCounterRef.current = 0
            setDragOverlayVisible(false)
          }}
          onDragLeave={() => { dragCounterRef.current = 0; setDragOverlayVisible(false); }}
        >
          <p className="gallery-drag-overlay-text">{tt('galleries.trage_pozele_aici_pentru_a')}</p>
        </div>
      )}

      {activeTab === 'galerii' && statusFilter === 'active' && visibleSelectedIds.length > 0 && (
        <div className="gallery-bulk-bar">
          <span className="gallery-bulk-count">{tt('galleries.selected_count', { n: visibleSelectedIds.length })}</span>
          <button
            type="button"
            className="gallery-bulk-btn gallery-bulk-btn-pin"
            onClick={handleBulkPin}
            style={{ color: '#2b2a28', background: 'transparent', border: '1px solid #ddd7cd' }}
          >
            <Pin size={18} /> Pin
          </button>
          <button
            type="button"
            className="gallery-bulk-btn gallery-bulk-btn-delete"
            onClick={handleBulkMoveToTrash}
            style={{ color: '#c0392b', background: 'transparent', border: '1px solid #c0392b' }}
          >
            <Trash2 size={18} /> {tt('galleries.sterge')}
          </button>
          <button type="button" className="gallery-bulk-btn gallery-bulk-btn-cancel" onClick={() => setSelectedGaleriiIds([])}>
            {tt('galleries.anuleaza_selectia')}
          </button>
        </div>
      )}
    </>
  )
}
