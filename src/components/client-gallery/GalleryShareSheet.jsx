import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Check, Copy, Download, Facebook, Instagram, Link2, Loader2, Mail, MessageCircle, Share2, X } from 'lucide-react'
import {
  SHARE_IMAGE_FORMATS,
  buildShareLinks,
  buildShareText,
  getShareFormat,
  shareImageFileName,
} from '../../utils/socialShare'
import { loadImageFromBlob, renderShareImage } from '../../utils/shareImageRenderer'
import './clientGalleryEngage.css'

const FORMAT_ORDER = ['story', 'post', 'square']

function canShareFiles() {
  try {
    if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') return false
    const probe = new File([new Blob(['x'], { type: 'image/jpeg' })], 'probe.jpg', { type: 'image/jpeg' })
    return navigator.canShare({ files: [probe] })
  } catch {
    return false
  }
}

function triggerDownload(blob, fileName) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

function PhotoThumb({ photoKey, active, onSelect, getThumbUrl }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    let cancelled = false
    Promise.resolve(getThumbUrl(photoKey)).then((value) => { if (!cancelled) setUrl(value || null) }).catch(() => {})
    return () => { cancelled = true }
  }, [getThumbUrl, photoKey])
  return (
    <button
      type="button"
      className={`cge-share-thumb${active ? ' is-active' : ''}`}
      onClick={() => onSelect(photoKey)}
      aria-pressed={active}
      aria-label="Alege această fotografie"
    >
      {url ? <img src={url} alt="" loading="lazy" /> : <span className="cge-share-thumb-ph" />}
    </button>
  )
}

/**
 * Panou de distribuire: imagini generate pentru Story / Postare / Pătrat + link-uri pe rețele.
 */
export default function GalleryShareSheet({
  open,
  onClose,
  shareUrl,
  galleryName,
  brandName,
  accentColor = '#a8895a',
  photoKeys = [],
  initialPhotoKey = null,
  review = null,
  watermark = '',
  getThumbUrl,
  getPhotoBlob,
  onTrack,
}) {
  const [format, setFormat] = useState('story')
  const [photoKey, setPhotoKey] = useState(initialPhotoKey || photoKeys[0] || null)
  const [includeReview, setIncludeReview] = useState(Boolean(review?.message))
  const [preview, setPreview] = useState({ url: null, cacheKey: '' })
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [notice, setNotice] = useState('')
  const imageCacheRef = useRef(new Map())
  const blobCacheRef = useRef(new Map())
  const previewUrlsRef = useRef(new Set())
  const fileShareSupported = useMemo(() => canShareFiles(), [])
  const linkShareSupported = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  const shareText = buildShareText({ galleryName, brandName })
  const links = buildShareLinks({ url: shareUrl, text: shareText })
  const reviewForImage = includeReview && review?.message ? review : null

  useEffect(() => {
    if (!open) return
    setPhotoKey(initialPhotoKey || photoKeys[0] || null)
    setIncludeReview(Boolean(review?.message))
    setNotice('')
    setError('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPhotoKey])

  useEffect(() => () => {
    for (const url of previewUrlsRef.current) URL.revokeObjectURL(url)
    previewUrlsRef.current.clear()
    blobCacheRef.current.clear()
    for (const img of imageCacheRef.current.values()) img?.close?.()
    imageCacheRef.current.clear()
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const cacheKeyFor = useCallback(
    (fmt) => `${photoKey}|${fmt}|${reviewForImage ? 'r' : '-'}|${watermark ? 'w' : '-'}`,
    [photoKey, reviewForImage, watermark]
  )

  const getBlob = useCallback(async (fmt) => {
    if (!photoKey) throw new Error('Galeria nu are încă fotografii.')
    const key = cacheKeyFor(fmt)
    const cached = blobCacheRef.current.get(key)
    if (cached) return cached
    let image = imageCacheRef.current.get(photoKey)
    if (!image) {
      const source = await getPhotoBlob(photoKey)
      image = await loadImageFromBlob(source)
      imageCacheRef.current.set(photoKey, image)
    }
    const blob = await renderShareImage({
      image,
      format: fmt,
      brandName,
      galleryName,
      review: reviewForImage,
      accentColor,
      watermark,
    })
    blobCacheRef.current.set(key, blob)
    return blob
  }, [accentColor, brandName, cacheKeyFor, galleryName, getPhotoBlob, photoKey, reviewForImage, watermark])

  // Generează previzualizarea pentru formatul curent, apoi pregătește în fundal celelalte formate.
  useEffect(() => {
    if (!open || !photoKey) return undefined
    let cancelled = false
    const key = cacheKeyFor(format)
    setGenerating(true)
    setError('')
    getBlob(format)
      .then((blob) => {
        if (cancelled) return
        const url = URL.createObjectURL(blob)
        previewUrlsRef.current.add(url)
        setPreview({ url, cacheKey: key })
        FORMAT_ORDER.filter((f) => f !== format).reduce(
          (chain, f) => chain.then(() => (cancelled ? null : getBlob(f).catch(() => null))),
          Promise.resolve()
        )
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || 'Nu am putut pregăti imaginea.')
      })
      .finally(() => { if (!cancelled) setGenerating(false) })
    return () => { cancelled = true }
  }, [cacheKeyFor, format, getBlob, open, photoKey])

  const shareImage = useCallback(async (fmt, network) => {
    const fileName = shareImageFileName({ galleryName, format: fmt })
    const cached = blobCacheRef.current.get(cacheKeyFor(fmt))
    if (!cached) {
      // Web Share cere un gest direct al utilizatorului: pregătim imaginea și cerem încă o atingere.
      setFormat(fmt)
      setNotice('Pregătim imaginea… apasă din nou când e gata.')
      return
    }
    onTrack?.('gallery_share_image', { format: fmt, network: network || 'image' })
    if (fileShareSupported) {
      const file = new File([cached], fileName, { type: 'image/jpeg' })
      try {
        await navigator.share({ files: [file], title: galleryName || 'Fotografii', text: `${shareText} ${shareUrl}` })
        setNotice('')
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
      }
    }
    triggerDownload(cached, fileName)
    setNotice(network === 'instagram'
      ? `Imaginea a fost salvată. Deschide Instagram → ${fmt === 'story' ? 'Story' : 'Postare nouă'} și alege-o din galerie.`
      : 'Imaginea a fost salvată pe dispozitiv.')
  }, [cacheKeyFor, fileShareSupported, galleryName, onTrack, shareText, shareUrl])

  const copyLink = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      onTrack?.('gallery_share_link', { network: 'copy' })
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      window.prompt('Copiază linkul galeriei:', shareUrl)
    }
  }, [onTrack, shareUrl])

  const nativeShareLink = useCallback(async () => {
    try {
      await navigator.share({ title: galleryName || 'Fotografii', text: shareText, url: shareUrl })
      onTrack?.('gallery_share_link', { network: 'native' })
    } catch {
      // anulat de utilizator
    }
  }, [galleryName, onTrack, shareText, shareUrl])

  if (!open) return null
  const spec = getShareFormat(format)
  const previewReady = preview.url && preview.cacheKey === cacheKeyFor(format)
  const visibleKeys = (initialPhotoKey && !photoKeys.includes(initialPhotoKey)
    ? [initialPhotoKey, ...photoKeys]
    : photoKeys).slice(0, 18)

  return (
    <div className="cge-overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="cge-sheet cge-share-sheet" role="dialog" aria-modal="true" aria-labelledby="cge-share-title">
        <button type="button" className="cge-close" onClick={onClose} aria-label="Închide">
          <X size={18} strokeWidth={1.6} />
        </button>
        <p className="cge-eyebrow">Distribuie</p>
        <h2 id="cge-share-title" className="cge-title">Arată-le prietenilor</h2>

        <div className="cge-share-layout">
          <div className="cge-share-preview-col">
            <div className="cge-share-preview" style={{ aspectRatio: `${spec.width} / ${spec.height}`, '--cge-ratio': spec.width / spec.height }}>
              {previewReady ? <img src={preview.url} alt={`Previzualizare ${spec.label}`} /> : null}
              {(generating || !previewReady) && !error && (
                <span className="cge-share-preview-loading"><Loader2 size={22} className="cge-spin" /> Se pregătește…</span>
              )}
              {error && <span className="cge-share-preview-loading">{error}</span>}
            </div>
            <div className="cge-share-formats" role="tablist" aria-label="Format imagine">
              {FORMAT_ORDER.map((id) => {
                const item = SHARE_IMAGE_FORMATS[id]
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={format === id}
                    className={`cge-chip${format === id ? ' is-active' : ''}`}
                    onClick={() => { setFormat(id); setNotice('') }}
                    title={item.hint}
                  >
                    {item.label}
                    <small>{item.width}×{item.height}</small>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="cge-share-actions-col">
            {review?.message && (
              <label className="cge-toggle">
                <input type="checkbox" checked={includeReview} onChange={(e) => setIncludeReview(e.target.checked)} />
                <span>Include recenzia mea pe imagine</span>
              </label>
            )}

            {visibleKeys.length > 1 && (
              <div className="cge-share-thumbs" aria-label="Alege fotografia">
                {visibleKeys.map((key) => (
                  <PhotoThumb key={key} photoKey={key} active={key === photoKey} onSelect={setPhotoKey} getThumbUrl={getThumbUrl} />
                ))}
              </div>
            )}

            <button
              type="button"
              className="cge-btn cge-btn--primary cge-btn--block"
              style={{ '--cge-accent': accentColor }}
              onClick={() => shareImage(format, 'image')}
              disabled={!previewReady}
            >
              {fileShareSupported ? <Share2 size={17} strokeWidth={1.6} /> : <Download size={17} strokeWidth={1.6} />}
              {fileShareSupported ? `Distribuie imaginea (${spec.label})` : `Descarcă imaginea (${spec.label})`}
            </button>

            <div className="cge-networks">
              <button type="button" className="cge-network" onClick={() => shareImage('story', 'instagram')}>
                <span className="cge-network-icon cge-network-icon--ig"><Instagram size={18} strokeWidth={1.6} /></span>
                Instagram Story
              </button>
              <button type="button" className="cge-network" onClick={() => shareImage('post', 'instagram')}>
                <span className="cge-network-icon cge-network-icon--ig"><Instagram size={18} strokeWidth={1.6} /></span>
                Postare Instagram
              </button>
              <a className="cge-network" href={links.facebook} target="_blank" rel="noopener noreferrer" onClick={() => onTrack?.('gallery_share_link', { network: 'facebook' })}>
                <span className="cge-network-icon cge-network-icon--fb"><Facebook size={18} strokeWidth={1.6} /></span>
                Facebook
              </a>
              <a className="cge-network" href={links.whatsapp} target="_blank" rel="noopener noreferrer" onClick={() => onTrack?.('gallery_share_link', { network: 'whatsapp' })}>
                <span className="cge-network-icon cge-network-icon--wa"><MessageCircle size={18} strokeWidth={1.6} /></span>
                WhatsApp
              </a>
              <a className="cge-network" href={links.email} onClick={() => onTrack?.('gallery_share_link', { network: 'email' })}>
                <span className="cge-network-icon"><Mail size={18} strokeWidth={1.6} /></span>
                Email
              </a>
              <button type="button" className="cge-network" onClick={copyLink}>
                <span className="cge-network-icon">{copied ? <Check size={18} strokeWidth={1.8} /> : <Copy size={18} strokeWidth={1.6} />}</span>
                {copied ? 'Link copiat' : 'Copiază linkul'}
              </button>
              {linkShareSupported && (
                <button type="button" className="cge-network" onClick={nativeShareLink}>
                  <span className="cge-network-icon"><Link2 size={18} strokeWidth={1.6} /></span>
                  Alte aplicații
                </button>
              )}
            </div>

            {notice && <p className="cge-notice" role="status">{notice}</p>}
            <p className="cge-hint cge-share-footnote">
              Instagram nu permite distribuirea directă din browser: pe telefon alegi Instagram din meniul de distribuire, pe calculator imaginea se salvează.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
