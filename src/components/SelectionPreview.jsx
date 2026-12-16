import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, Copy, X } from 'lucide-react'
import { tt } from '../i18n'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { useNearViewport } from '../hooks/useNearViewport'
import './SelectionPreview.css'

const { media: mediaService } = getAppServices()

function fileNameFromKey(key = '') {
  const base = String(key).split('/').pop() || ''
  // Stored names start with "{time}-{position}-"; the client knows the original name.
  return base.replace(/^\d+-\d+-/, '')
}

// Loads a photo copy ('thumb' or 'medium') as long as the element is mounted.
function usePhotoUrl(key, quality, enabled = true) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (!key || !enabled) return undefined
    let cancelled = false
    let created = ''
    setUrl(null)
    mediaService.getPhotoUrl(key, quality)
      .then((value) => {
        if (cancelled) {
          if (String(value).startsWith('blob:')) URL.revokeObjectURL(value)
          return
        }
        created = value
        setUrl(value)
      })
      .catch(() => {})
    return () => {
      cancelled = true
      if (created && created.startsWith('blob:')) URL.revokeObjectURL(created)
    }
  }, [key, quality, enabled])
  return url
}

function PreviewTile({ photoKey, index, onOpen }) {
  const ref = useRef(null)
  const near = useNearViewport(ref)
  const url = usePhotoUrl(photoKey, 'thumb', near)
  return (
    <button type="button" ref={ref} className="sp-tile" onClick={() => onOpen(index)}>
      <span className="sp-tile-frame">
        {url ? <img src={url} alt="" loading="lazy" /> : <span className="sp-tile-placeholder" aria-hidden="true" />}
      </span>
      <span className="sp-tile-name">{fileNameFromKey(photoKey)}</span>
    </button>
  )
}

function LargeView({ keys, index, onIndex, onClose }) {
  const key = keys[index]
  const url = usePhotoUrl(key, 'medium')
  const go = useCallback((step) => {
    onIndex((current) => (current + step + keys.length) % keys.length)
  }, [keys.length, onIndex])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'ArrowRight') go(1)
      if (event.key === 'ArrowLeft') go(-1)
      if (event.key === 'Escape') { event.stopPropagation(); onClose() }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [go, onClose])

  return (
    <div className="sp-large" onClick={onClose}>
      <div className="sp-large-bar" onClick={(event) => event.stopPropagation()}>
        <span>{fileNameFromKey(key)}</span>
        <span className="sp-large-count">{index + 1} / {keys.length}</span>
        <button type="button" className="sp-icon-btn" onClick={onClose} aria-label={tt('sel.inchide_selectiile')}>
          <X size={20} />
        </button>
      </div>
      <div className="sp-large-stage">
        {url ? <img src={url} alt="" onClick={(event) => event.stopPropagation()} /> : <span className="sp-large-loading" />}
      </div>
      {keys.length > 1 && (
        <>
          <button type="button" className="sp-nav sp-nav--prev" onClick={(event) => { event.stopPropagation(); go(-1) }} aria-label="←">
            <ChevronLeft size={30} strokeWidth={1.4} />
          </button>
          <button type="button" className="sp-nav sp-nav--next" onClick={(event) => { event.stopPropagation(); go(1) }} aria-label="→">
            <ChevronRight size={30} strokeWidth={1.4} />
          </button>
        </>
      )}
    </div>
  )
}

// Full-screen view of the photos one client chose, for the photographer.
export default function SelectionPreview({
  clientName, keys = [], statusLabel = '', onClose, onCopyLightroom, onDownload, downloading = false, downloadingLabel = '',
}) {
  const [openIndex, setOpenIndex] = useState(null)

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape' && openIndex === null) onClose()
    }
    window.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [onClose, openIndex])

  return createPortal(
    <div className="sp-root" role="dialog" aria-modal="true">
      <header className="sp-header">
        <div className="sp-title">
          <h2>{tt('sel.preview_title', { name: clientName })}</h2>
          <p>
            {keys.length === 1 ? tt('sel.preview_count_one') : tt('sel.preview_count', { n: keys.length })}
            {statusLabel ? ` · ${statusLabel}` : ''}
          </p>
        </div>
        <div className="sp-actions">
          {onCopyLightroom && (
            <button type="button" className="sp-btn" onClick={onCopyLightroom}>
              <Copy size={14} /> {tt('sel.copiaza_pentru_lightroom')}
            </button>
          )}
          {onDownload && (
            <button type="button" className="sp-btn sp-btn--dark" onClick={onDownload} disabled={downloading}>
              {/* The text already starts with "↓". */}
              {downloading ? (downloadingLabel || tt('sel.se_descarca')) : tt('sel.descarca_originalele')}
            </button>
          )}
          <button type="button" className="sp-icon-btn" onClick={onClose} aria-label={tt('sel.inchide_selectiile')}>
            <X size={22} />
          </button>
        </div>
      </header>
      <div className="sp-grid">
        {keys.map((key, index) => (
          <PreviewTile key={key} photoKey={key} index={index} onOpen={setOpenIndex} />
        ))}
      </div>
      {openIndex !== null && keys[openIndex] && (
        <LargeView keys={keys} index={openIndex} onIndex={setOpenIndex} onClose={() => setOpenIndex(null)} />
      )}
    </div>,
    document.body
  )
}
