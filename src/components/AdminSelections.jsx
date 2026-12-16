import { useEffect, useMemo, useState } from 'react'
import { tt } from '../i18n'
import { createPortal } from 'react-dom'
import { CheckCircle2, Copy, Eye, ListChecks, RotateCcw, X } from 'lucide-react'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import SelectionPreview from './SelectionPreview'
import { createZipSession, ZIP_PART_LIMIT_DESKTOP } from '../modules/galleries/zip-download'
import { clientFileName } from '../modules/galleries/photo-save'

const { media: mediaService, galleries: galleriesService } = getAppServices()

/**
 * AdminSelections – Client selections table for the Dashboard gallery detail view.
 * Handles: Preview thumbnails, Copy Lightroom search string, Download original selection.
 */
export default function AdminSelections({ galerie, userId }) {
  const [selectionPreviewClient, setSelectionPreviewClient] = useState(null)
  const [selectionPreviewUrls, setSelectionPreviewUrls] = useState([])
  const [selectionDownloading, setSelectionDownloading] = useState(null)
  // "3 / 40" while the archive is being put together.
  const [selectionDownloadProgress, setSelectionDownloadProgress] = useState('')
  const [selectionReopening, setSelectionReopening] = useState(null)
  const [selectionItems, setSelectionItems] = useState([])
  const [selectionsOpen, setSelectionsOpen] = useState(false)

  useEffect(() => {
    if (!galerie?.id) {
      setSelectionItems([])
      return
    }
    let cancelled = false

    const loadSelections = async () => {
      try {
        const selections = await galleriesService.listGallerySelections(galerie.id)
        if (cancelled) return

        if (Array.isArray(selections) && selections.length > 0) {
          setSelectionItems(
            selections
              .filter((item) => Array.isArray(item?.keys) && item.keys.length > 0)
              .map((item) => ({
                clientId: item.id,
                clientName: item.clientName,
                clientEmail: item.clientEmail || '',
                clientPhone: item.clientPhone || '',
                clientAdditionalInfo: item.clientAdditionalInfo || '',
                clientComment: item.clientComment || '',
                keys: item.keys,
                selectionTitle: item.selectionTitle || galerie?.numeSelectieClient || 'Selecție',
                status: item.status === 'finalized' ? 'finalized' : 'draft',
                finalizedAt: item.finalizedAt || null,
              }))
          )
          return
        }

        setSelectionItems([])
      } catch (err) {
        console.error(err)
        if (!cancelled) {
          // Emergency fallback if Firestore read fails.
          const legacyMap = galerie?.selectii || {}
          const legacyItems = Object.entries(legacyMap)
            .filter(([, keys]) => Array.isArray(keys) && keys.length > 0)
            .map(([clientName, keys]) => ({
              clientId: clientName,
              clientName,
              clientEmail: '',
              clientPhone: '',
              clientAdditionalInfo: '',
              clientComment: '',
              keys,
              selectionTitle: galerie?.numeSelectieClient || 'Selecție',
              status: 'draft',
              finalizedAt: null,
            }))
          setSelectionItems(legacyItems)
        }
      }
    }

    loadSelections()
    return () => { cancelled = true }
  }, [galerie?.id, galerie?.selectii, galerie?.numeSelectieClient])

  const selectionsByClient = useMemo(
    () => new Map(selectionItems.map((item) => [item.clientName, item.keys])),
    [selectionItems]
  )
  const totalSelectedPhotos = useMemo(
    () => selectionItems.reduce((total, item) => total + (item.keys?.length || 0), 0),
    [selectionItems]
  )

  // The gallery list can ask for the selections to open right away.
  useEffect(() => {
    if (!galerie?.id || selectionItems.length === 0) return
    try {
      if (sessionStorage.getItem('mina_open_selections') === galerie.id) {
        sessionStorage.removeItem('mina_open_selections')
        setSelectionsOpen(true)
      }
    } catch (_) {}
  }, [galerie?.id, selectionItems.length])

  useEffect(() => {
    if (!selectionsOpen) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setSelectionsOpen(false)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [selectionsOpen])

  const extractFilenamesForLightroom = (keys) => {
    if (!keys || !Array.isArray(keys)) return ''
    return keys
      .map(k => {
        const base = (k || '').split('/').pop() || ''
        return base.replace(/\.[^.]+$/, '')
      })
      .filter(Boolean)
      .join(' ')
  }

  const handleCopyLightroomString = (clientName) => {
    const keys = selectionsByClient.get(clientName) || []
    const str = extractFilenamesForLightroom(keys)
    if (str && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(str)
      alert(tt('sel.sirul_pentru_lightroom_a_fost'))
    } else if (!str) {
      alert(tt('sel.nicio_poza_in_selectie'))
    }
  }

  const handleDownloadOriginalSelection = async (clientName) => {
    const keys = selectionsByClient.get(clientName) || []
    if (!keys.length || !galerie || !userId) return
    if (!window.confirm(tt('sel.descarci_keys_length_imagini_in', { v0: keys.length }))) return

    // One ZIP archive (split only above 1.5 GB), not one save per photo.
    setSelectionDownloading(clientName)
    setSelectionDownloadProgress(`0 / ${keys.length}`)
    try {
      const zip = createZipSession({
        baseName: `${galerie?.nume || 'galerie'} - ${clientName}`,
        partLimitBytes: ZIP_PART_LIMIT_DESKTOP,
      })
      let failed = 0
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i]
        try {
          const blob = await mediaService.getPhotoBlob(key, 'original')
          await zip.addFile(clientFileName(key), blob)
        } catch (photoError) {
          console.error(photoError)
          failed += 1
        }
        setSelectionDownloadProgress(`${i + 1} / ${keys.length}`)
      }
      zip.finish()
      if (failed > 0) alert(tt('sel.zip_some_failed', { n: failed }))
    } catch (err) {
      console.error(err)
      alert(tt('sel.eroare_la_descarcare'))
    } finally {
      setSelectionDownloading(null)
      setSelectionDownloadProgress('')
    }
  }

  const handleReopenSelection = async (clientId, clientName) => {
    if (!galerie?.id || !clientId) return
    if (!window.confirm(tt('sel.redeschizi_selectia_pentru_clientname_clientul', { v0: clientName }))) return

    setSelectionReopening(clientId)
    try {
      await galleriesService.reopenClientSelection(galerie.id, clientId)
      setSelectionItems((current) => current.map((item) => (
        item.clientId === clientId
          ? { ...item, status: 'draft', finalizedAt: null }
          : item
      )))
    } catch (err) {
      console.error(err)
      alert(err?.message || tt('sel.selectia_nu_a_putut_fi'))
    } finally {
      setSelectionReopening(null)
    }
  }

  const closeSelectionPreview = () => {
    selectionPreviewUrls.forEach(({ url }) => { try { URL.revokeObjectURL(url); } catch (_) {} })
    setSelectionPreviewClient(null)
    setSelectionPreviewUrls([])
  }

  const handlePreviewSelection = async (clientName) => {
    const keys = selectionsByClient.get(clientName) || []
    if (!keys.length || !galerie || !userId) return
    // The full-screen view (SelectionPreview) loads every photo itself, as it
    // comes on screen.
    setSelectionPreviewClient(clientName)
    setSelectionPreviewUrls([])
  }

  if (selectionItems.length === 0) return null

  return (
    <>
      <button
        type="button"
        className="dashboard-selections-trigger"
        onClick={() => setSelectionsOpen(true)}
        title={tt('sel.vezi_selectiile_clientilor')}
      >
        <ListChecks size={15} />
        <span>{tt('sel.selectii')}</span>
        <span className="dashboard-selections-trigger-count">{selectionItems.length}</span>
      </button>

      {selectionsOpen && createPortal((
        <div className="dashboard-selections-overlay" onClick={() => setSelectionsOpen(false)}>
          <aside
            className="dashboard-selections-drawer"
            aria-label={tt('sel.selectii_clienti')}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="dashboard-selections-drawer-header">
              <div>
                <p className="dashboard-selections-eyebrow">{tt('sel.galeria_curenta')}</p>
                <h3>{tt('sel.selectii_clienti')}</h3>
                <p>
                  {tt(selectionItems.length === 1 ? 'sel.n_clients_one' : 'sel.n_clients', { n: selectionItems.length })} · {tt(totalSelectedPhotos === 1 ? 'sel.n_selected_one' : 'sel.n_selected', { n: totalSelectedPhotos })}
                </p>
              </div>
              <button type="button" onClick={() => setSelectionsOpen(false)} aria-label={tt('sel.inchide_selectiile')}>
                <X size={18} />
              </button>
            </header>

            <div className="dashboard-selections-list">
              {selectionItems.map(({ clientId, clientName, clientEmail, clientPhone, clientAdditionalInfo, clientComment, keys, selectionTitle, status }, index) => (
                <article className="dashboard-selection-card" key={`${clientName}-${index}`}>
                  <div className="dashboard-selection-card-main">
                    <div className="dashboard-selection-card-identity">
                      <span className="dashboard-selection-avatar" aria-hidden="true">
                        {String(clientName || '?').trim().charAt(0).toUpperCase() || '?'}
                      </span>
                      <div>
                        <h4>{clientName}</h4>
                        <p>{selectionTitle || tt('sel.selectie_fotografii')}</p>
                        <span className={`dashboard-selection-status dashboard-selection-status--${status}`}>
                          {status === 'finalized' ? <><CheckCircle2 size={12} /> {tt('sel.finalized')}</> : tt('sel.in_lucru')}
                        </span>
                      </div>
                    </div>
                    <span className="dashboard-selection-photo-count">{keys?.length ?? 0} poze</span>
                  </div>

                  {(clientEmail || clientPhone || clientAdditionalInfo || clientComment) && (
                    <div className="dashboard-selection-card-details">
                      {clientEmail && <span><strong>Email</strong>{clientEmail}</span>}
                      {clientPhone && <span><strong>{tt('sel.telefon')}</strong>{clientPhone}</span>}
                      {clientAdditionalInfo && <span><strong>{tt('sel.detalii')}</strong>{clientAdditionalInfo}</span>}
                      {clientComment && <span><strong>{tt('sel.comentariu')}</strong>{clientComment}</span>}
                    </div>
                  )}

                  <div className="dashboard-selections-actions">
                    <button
                      type="button"
                      className="dashboard-selections-btn dashboard-selections-btn-preview"
                      onClick={() => handlePreviewSelection(clientName)}
                    >
                      <Eye size={14} /> {tt('sel.vezi_fotografiile')}
                    </button>
                    <button
                      type="button"
                      className="dashboard-selections-btn"
                      onClick={() => handleCopyLightroomString(clientName)}
                      title={tt('sel.copiaza_sir_pentru_lightroom')}
                    >
                      <Copy size={13} /> {tt('sel.copiaza_pentru_lightroom')}
                    </button>
                    <button
                      type="button"
                      className="dashboard-selections-btn dashboard-selections-btn-download"
                      onClick={() => handleDownloadOriginalSelection(clientName)}
                      disabled={selectionDownloading === clientName}
                    >
                      {selectionDownloading === clientName ? tt('sel.zip_progress', { progress: selectionDownloadProgress }) : tt('sel.descarca_originalele')}
                    </button>
                    {status === 'finalized' && (
                      <button
                        type="button"
                        className="dashboard-selections-btn dashboard-selections-btn-reopen"
                        onClick={() => handleReopenSelection(clientId, clientName)}
                        disabled={selectionReopening === clientId}
                      >
                        <RotateCcw size={13} />
                        {selectionReopening === clientId ? 'Se redeschide…' : tt('sel.redeschide_selectia')}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </aside>
        </div>
      ), document.body)}

      {selectionPreviewClient && (() => {
        const previewItem = selectionItems.find((item) => item.clientName === selectionPreviewClient)
        return (
          <SelectionPreview
            clientName={selectionPreviewClient}
            keys={selectionsByClient.get(selectionPreviewClient) || []}
            statusLabel={previewItem?.status === 'finalized' ? tt('sel.finalized') : tt('sel.in_lucru')}
            onClose={closeSelectionPreview}
            onCopyLightroom={() => handleCopyLightroomString(selectionPreviewClient)}
            onDownload={() => handleDownloadOriginalSelection(selectionPreviewClient)}
            downloading={selectionDownloading === selectionPreviewClient}
            downloadingLabel={tt('sel.zip_progress', { progress: selectionDownloadProgress })}
          />
        )
      })()}
    </>
  )
}
