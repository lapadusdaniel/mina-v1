import { useState, useEffect, useRef, useMemo } from 'react'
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
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { formatBytes, formatDateRO, CATEGORII_FILTRU } from '../utils/galleryUtils'
import { getGalleryPublicUrl } from '../utils/publicLinks'

import './Dashboard.css'

const { auth: authService, galleries: galleriesService, media: mediaService } = getAppServices()

const PINNED_STORAGE_KEY = 'mina-pinned-galleries'
const LEGACY_PINNED_STORAGE_KEY = 'fotolio-pinned-galleries'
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

  try {
    const rawLegacy = localStorage.getItem(LEGACY_PINNED_STORAGE_KEY)
    if (rawLegacy) {
      const parsedLegacy = JSON.parse(rawLegacy)
      if (Array.isArray(parsedLegacy)) return parsedLegacy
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
      const secureUrl = await buildSecureShareUrl()
      navigator.clipboard.writeText(secureUrl)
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
  const downloadCount = Number(galerie?.descarcari || 0)
  const selectionClientsCount = Number(galerie?.selectionClientsCount ?? Object.keys(galerie?.selectii || {}).length ?? 0)
  const selectionTotalCount = Number(galerie?.selectionTotalCount ?? galerie?.favorite?.length ?? 0)
  const metaBits = [`${fileCount} fișiere`, formatBytes(totalSize)]
  if (viewCount > 0) metaBits.push(`${viewCount} vizualizări`)
  if (downloadCount > 0) metaBits.push(`${downloadCount} descărcări`)
  const metaText = metaBits.join(' · ')
  const dataEvenimentFormatted = galerie?.dataEveniment ? formatDateRO(galerie.dataEveniment) : null
  const dataExpirareRaw = galerie?.dataExpirare ?? galerie?.expiresAt ?? galerie?.dataExpirarii
  const dataExpirareFormatted = dataExpirareRaw ? formatDateRO(dataExpirareRaw) : null
  const expiryMillis = timestampToMillis(dataExpirareRaw)
  const isExpired = expiryMillis > 0 && expiryMillis < Date.now()
  const daysUntilAutoDelete = isTrashView ? getDaysUntilAutoDelete(galerie?.deletedAt) : null

  const activityText = selectionTotalCount > 0
    ? `${selectionClientsCount || 1} ${selectionClientsCount === 1 ? 'client' : 'clienți'} · ${selectionTotalCount} selectate`
    : 'Nicio selecție încă'
  const statusLabel = isExpired
    ? 'Expirat'
    : fileCount === 0
      ? 'În pregătire'
      : selectionTotalCount > 0
        ? 'Selecții primite'
        : 'Activ'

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
        <span className={`gallery-activity-summary ${selectionTotalCount > 0 ? 'has-activity' : ''}`}>
          <Heart size={13} className="gallery-activity-icon" />
          {activityText}
        </span>
      </div>
      <div className="gallery-row-col gallery-row-col-stat gallery-row-col-date" data-label="Data Eveniment">
        <span className="gallery-stat-label">{dataEvenimentFormatted ? `📅 ${dataEvenimentFormatted}` : '—'}</span>
      </div>
      <div className="gallery-row-col gallery-row-col-stat gallery-row-col-date gallery-row-col-status" data-label={isTrashView ? 'Ștergere' : 'Status'}>
        {isTrashView && daysUntilAutoDelete != null ? (
          <span className="gallery-stat-label gallery-trash-days" title="Zile rămase până la ștergere automată recomandată">
            {daysUntilAutoDelete > 0
              ? `${daysUntilAutoDelete} zile până la ștergere`
              : 'Expirat pentru ștergere'}
          </span>
        ) : (
          <>
            <span className={`gallery-stat-status ${isExpired ? 'gallery-stat-status-expirat' : fileCount === 0 ? 'gallery-stat-status-pregatire' : 'gallery-stat-status-activ'}`}>
              {statusLabel}
            </span>
            {dataExpirareFormatted && (
              <span className="gallery-stat-label" style={{ display: 'block', fontSize: '11px', color: '#857f77', marginTop: 2 }}>
                {isExpired ? `Expirat: ${dataExpirareFormatted}` : `Expiră: ${dataExpirareFormatted}`}
              </span>
            )}
          </>
        )}
      </div>
      <div className="gallery-row-col gallery-row-col-actions">
        {!isTrashView && (
          <div className="gallery-row-quick-actions">
            <button type="button" className="gallery-row-quick-btn" onClick={handleCopy} title="Copiază link">
              <Link2 size={16} />
              {copyTooltip && <span className="gallery-row-copy-tooltip">Copiat!</span>}
            </button>
          </div>
        )}
        {isTrashView && (
          <button
            type="button"
            className="gallery-row-restore-btn"
            onClick={(e) => { e.stopPropagation(); onRestore?.(galerie?.id); }}
          >
            Restaurare
          </button>
        )}
        <div style={{ position: 'relative', display: 'inline-block' }} ref={menuRef}>
          <button
            onClick={(e) => { e.stopPropagation(); onToggleMenu?.(); }}
            className="gallery-row-kebab-btn"
            title="Meniu acțiuni"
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
                <span>Setări Galerie</span>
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
                <span>Fixează galerie</span>
              </button>
              {showArchiveInMenu && (
                <button
                  type="button"
                  className="gallery-row-menu-item"
                  onClick={() => { onCloseMenu?.(); onArchive?.(galerie?.id); }}
                >
                  <Archive size={16} />
                  <span>Arhivează</span>
                </button>
              )}
              {showUnarchiveInMenu && (
                <button
                  type="button"
                  className="gallery-row-menu-item"
                  onClick={() => { onCloseMenu?.(); onUnarchive(galerie?.id); }}
                >
                  <ArchiveRestore size={16} />
                  <span>Reactivează</span>
                </button>
              )}
              <button
                type="button"
                className="gallery-row-menu-item gallery-row-menu-item-danger"
                onClick={() => {
                  onCloseMenu?.()
                  if (isTrashView) {
                    if (window.confirm('Sigur vrei să ștergi definitiv această galerie? Nu poate fi recuperată.')) {
                      onDeletePermanently?.(galerie?.id)
                    }
                  } else {
                    if (window.confirm('Sigur vrei să ștergi această galerie?')) {
                      onMoveToTrash?.(galerie?.id)
                    }
                  }
                }}
              >
                <Trash2 size={16} />
                <span>{isTrashView ? 'Șterge definitiv' : 'Șterge galerie'}</span>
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
}) {
  const [searchTerm, setSearchTerm] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('Toate categoriile')
  const [statusFilter, setStatusFilter] = useState('active')
  const [sortOrder, setSortOrder] = useState('recent')
  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [createModalFiles, setCreateModalFiles] = useState([])
  const [selectedGaleriiIds, setSelectedGaleriiIds] = useState([])
  const [dragOverlayVisible, setDragOverlayVisible] = useState(false)
  const dragCounterRef = useRef(0)
  const [pinnedGaleriiIds, setPinnedGaleriiIds] = useState(() => readPinnedIdsFromStorage())
  const [settingsGalerie, setSettingsGalerie] = useState(null)
  const [openMenuId, setOpenMenuId] = useState(null)

  useEffect(() => {
    // One-time migration from old key name to the Mina key name.
    const migrated = readPinnedIdsFromStorage()
    localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(migrated))
  }, [])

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
      alert('Eroare la arhivare!')
    }
  }

  const handleUnarchive = async (id) => {
    try {
      await galleriesService.setGalleryStatus(id, 'active')
      onGalleryUnarchived?.(id)
    } catch (error) {
      console.error('Error:', error)
      alert('Eroare la restaurare din arhivă!')
    }
  }

  const handleToggleSelect = (id, checked) => {
    setSelectedGaleriiIds((prev) =>
      checked ? [...prev, id] : prev.filter((x) => x !== id)
    )
  }

  const handleBulkPin = () => {
    setPinnedGaleriiIds((prev) => {
      const next = [...new Set([...prev, ...selectedGaleriiIds])]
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
    if (!selectedGaleriiIds.length || !window.confirm(`Ștergi ${selectedGaleriiIds.length} galerii?`)) return
    for (const id of selectedGaleriiIds) {
      await handleMoveToTrashWithCleanup(id)
    }
    setSelectedGaleriiIds([])
  }

  const handleEmptyTrash = async () => {
    const trashGalerii = galerii.filter((gallery) => gallery?.status === 'trash')
    if (!trashGalerii.length) return
    if (!window.confirm('Ștergi definitiv toate galeriile din coș?')) return
    for (const gallery of trashGalerii) {
      await onDeletePermanently?.(gallery.id, { skipConfirm: true })
    }
  }

  const openCreateModal = (files = []) => {
    setCreateModalFiles(Array.isArray(files) ? files : [])
    setCreateModalOpen(true)
  }

  const closeCreateModal = () => {
    setCreateModalOpen(false)
    setCreateModalFiles([])
  }

  const filteredGalerii = useMemo(() => {
    let list = galerii
    if (activeTab === 'trash') {
      list = list.filter(g => g?.status === 'trash')
    } else if (activeTab === 'galerii') {
      if (statusFilter === 'archived') {
        list = list.filter(g => g?.status === 'archived')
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
    if (activeTab === 'galerii' && statusFilter === 'active' && categoryFilter && categoryFilter !== 'Toate categoriile') {
      list = list.filter(g => g?.categoria === categoryFilter)
    }
    const sorted = [...list]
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
      const files = Array.from(e.dataTransfer.files || []).filter((f) => f.type.startsWith('image/'))
      if (files.length > 0) {
        openCreateModal(files)
      }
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

  const trashGalerii = galerii.filter((g) => g?.status === 'trash')

  const isArchivedView = activeTab === 'galerii' && statusFilter === 'archived'
  // Active, Archived and Trash are one set of filters under "Galerii".
  const showStatusToggle = activeTab === 'galerii' || activeTab === 'trash'
  const archivedCount = galerii.filter((g) => g?.status === 'archived').length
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
                Active
              </button>
              <button
                type="button"
                className={`gallery-status-btn ${activeTab !== 'trash' && statusFilter === 'archived' ? 'active' : ''}`}
                onClick={() => selectStatus('archived')}
              >
                Arhivate{archivedCount > 0 ? ` (${archivedCount})` : ''}
              </button>
              {onSelectTrash && (
                <button
                  type="button"
                  className={`gallery-status-btn ${activeTab === 'trash' ? 'active' : ''}`}
                  onClick={() => onSelectTrash()}
                >
                  Coș{trashGalerii.length > 0 ? ` (${trashGalerii.length})` : ''}
                </button>
              )}
            </div>
          )}
          <div className="dashboard-search-wrap">
            <IconSearch />
            <input
              type="search"
              placeholder="Caută galerii..."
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
              {CATEGORII_FILTRU.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          )}
          {activeTab === 'galerii' && (
            <select
              value={sortOrder}
              onChange={(event) => setSortOrder(event.target.value)}
              className="dashboard-category-select dashboard-sort-select"
              aria-label="Sortează galeriile"
            >
              <option value="recent">Activitate recentă</option>
              <option value="event">Data evenimentului</option>
              <option value="expiry">Expiră cel mai curând</option>
              <option value="name">Nume A–Z</option>
            </select>
          )}
        </div>
      </div>

      <div className="dashboard-content">
        <div className="dashboard-section">
          <div className="dashboard-section-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <h2 className="dashboard-section-title">
                {activeTab === 'trash' ? 'Coș de gunoi' : statusFilter === 'archived' ? 'Galerii arhivate' : 'Galeriile mele'}
              </h2>
              {activeTab === 'trash' && trashGalerii.length > 0 && (
                <button
                  type="button"
                  onClick={handleEmptyTrash}
                  style={{ color: '#c0392b', background: 'transparent', border: '1px solid #c0392b', borderRadius: 8, padding: '4px 12px', fontSize: 13, cursor: 'pointer' }}
                >
                  Golește coșul
                </button>
              )}
            </div>
            {showAddButton && (
              <button
                onClick={() => openCreateModal()}
                className="btn-primary dashboard-add-galerie-btn"
              >
                + Adaugă galerie
              </button>
            )}
          </div>

          {loading ? (
            <div className="gallery-list-loading"><p>Se încarcă galeriile...</p></div>
          ) : filteredGalerii.length === 0 ? (
            activeTab === 'galerii' && statusFilter === 'active' && !searchTerm.trim() && categoryFilter === 'Toate categoriile' ? (
              <div className="gallery-empty-state">
                <ImagePlus size={48} className="gallery-empty-icon" />
                <p className="gallery-empty-text">
                  {archivedCount > 0 ? 'Nicio galerie activă acum' : 'Începe prin a crea prima ta galerie'}
                </p>
                {archivedCount > 0 && (
                  <button
                    type="button"
                    className="gallery-empty-link"
                    onClick={() => selectStatus('archived')}
                  >
                    Ai {archivedCount === 1 ? 'o galerie arhivată' : `${archivedCount} galerii arhivate`} — vezi-le
                  </button>
                )}
                <button
                  type="button"
                  className="btn-primary gallery-empty-btn"
                  onClick={() => openCreateModal()}
                >
                  Adaugă Galerie
                </button>
              </div>
            ) : (
              <div className="gallery-list-empty">
                <p>
                  {activeTab === 'trash'
                    ? (searchTerm ? `Nicio galerie în coș pentru „${searchTerm}"` : 'Coșul de gunoi este gol.')
                    : statusFilter === 'archived'
                      ? 'Nicio galerie arhivată.'
                      : `Nicio galerie găsită pentru filtrele selectate`}
                </p>
              </div>
            )
          ) : (
            <div className="gallery-list-wrapper">
              {activeTab === 'galerii' && pinnedGalerii.length > 0 && (
                <div className="gallery-list-section">
                  <h3 className="gallery-section-title">Importante</h3>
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
                  {activeTab === 'galerii' && restGalerii.length > 0 && <h3 className="gallery-section-title">Toate galeriile</h3>}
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
            initialFiles={createModalFiles}
            onCreated={onGalleryCreated}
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
            const files = Array.from(e.dataTransfer.files || []).filter((f) => f.type.startsWith('image/'))
            if (files.length > 0) {
              openCreateModal(files)
            }
            dragCounterRef.current = 0
            setDragOverlayVisible(false)
          }}
          onDragLeave={() => { dragCounterRef.current = 0; setDragOverlayVisible(false); }}
        >
          <p className="gallery-drag-overlay-text">Trage pozele aici pentru a crea o galerie nouă</p>
        </div>
      )}

      {activeTab === 'galerii' && statusFilter === 'active' && selectedGaleriiIds.length > 0 && (
        <div className="gallery-bulk-bar">
          <span className="gallery-bulk-count">{selectedGaleriiIds.length} selectate</span>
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
            <Trash2 size={18} /> Șterge
          </button>
          <button type="button" className="gallery-bulk-btn gallery-bulk-btn-cancel" onClick={() => setSelectedGaleriiIds([])}>
            Anulează selecția
          </button>
        </div>
      )}
    </>
  )
}
