import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Copy, ExternalLink, Eye, EyeOff, MessageSquareQuote, Star, Trash2 } from 'lucide-react'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import {
  filterReviews,
  formatReviewDate,
  formatReviewForCopy,
  sortReviewsNewestFirst,
  summarizeReviews,
} from '../modules/galleries/reviews.utils'
import './ReviewsSection.css'

const { galleries: galleriesService } = getAppServices()
const LOAD_CONCURRENCY = 6

function Stars({ value, size = 14 }) {
  const rating = Math.round(Number(value) || 0)
  return (
    <span className="rv-stars" aria-label={rating ? `${rating} din 5 stele` : 'Fără notă'}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={size} strokeWidth={1.4} fill={n <= rating ? 'currentColor' : 'none'} className={n <= rating ? 'is-on' : ''} />
      ))}
    </span>
  )
}

async function loadAllReviews(galleries) {
  const results = []
  for (let i = 0; i < galleries.length; i += LOAD_CONCURRENCY) {
    const chunk = galleries.slice(i, i + LOAD_CONCURRENCY)
    const batch = await Promise.all(chunk.map(async (gallery) => {
      try {
        const items = await galleriesService.listGalleryReviews(gallery.id, 100)
        return items.map((item) => ({ ...item, galleryId: gallery.id, galleryName: gallery.nume || 'Galerie' }))
      } catch (error) {
        console.warn('Nu am putut încărca recenziile pentru', gallery.id, error?.message)
        return []
      }
    }))
    results.push(...batch.flat())
  }
  return sortReviewsNewestFirst(results)
}

export default function ReviewsSection({ user, galerii = [], onOpenGallery }) {
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [galleryFilter, setGalleryFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [busyId, setBusyId] = useState(null)
  const [copiedId, setCopiedId] = useState(null)

  const activeGalleries = useMemo(
    () => galerii.filter((g) => g?.id && g.status !== 'trash'),
    [galerii]
  )
  const galleriesKey = activeGalleries.map((g) => g.id).join('|')
  const galleriesWithoutReviews = activeGalleries.filter((g) => g.settings?.reviews?.allowReviews !== true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    loadAllReviews(activeGalleries)
      .then((items) => { if (!cancelled) setReviews(items) })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Nu am putut încărca recenziile.') })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [galleriesKey])

  const summary = useMemo(() => summarizeReviews(reviews), [reviews])
  const visible = useMemo(
    () => filterReviews(reviews, { galleryId: galleryFilter, status: statusFilter }),
    [galleryFilter, reviews, statusFilter]
  )
  const galleriesWithReviews = useMemo(() => {
    const ids = new Set(reviews.map((r) => r.galleryId))
    return activeGalleries.filter((g) => ids.has(g.id))
  }, [activeGalleries, reviews])

  const togglePublished = useCallback(async (review) => {
    if (!user?.uid || busyId) return
    setBusyId(review.id)
    try {
      const next = !review.published
      await galleriesService.setGalleryReviewPublished({
        galleryId: review.galleryId,
        reviewId: review.id,
        userId: user.uid,
        galleryName: review.galleryName,
        review,
        published: next,
      })
      setReviews((prev) => prev.map((r) => (r.id === review.id && r.galleryId === review.galleryId ? { ...r, published: next } : r)))
    } catch (err) {
      console.error(err)
      window.alert('Nu am putut actualiza recenzia. Încearcă din nou.')
    } finally {
      setBusyId(null)
    }
  }, [busyId, user?.uid])

  const removeReview = useCallback(async (review) => {
    if (busyId) return
    const ok = window.confirm(`Ștergi definitiv recenzia lui ${review.name || 'client'}? Acțiunea nu poate fi anulată.`)
    if (!ok) return
    setBusyId(review.id)
    try {
      await galleriesService.deleteGalleryReview({ galleryId: review.galleryId, reviewId: review.id, userId: user?.uid })
      setReviews((prev) => prev.filter((r) => !(r.id === review.id && r.galleryId === review.galleryId)))
    } catch (err) {
      console.error(err)
      window.alert('Nu am putut șterge recenzia.')
    } finally {
      setBusyId(null)
    }
  }, [busyId, user?.uid])

  const copyReview = useCallback(async (review) => {
    try {
      await navigator.clipboard.writeText(formatReviewForCopy(review))
      setCopiedId(review.id)
      window.setTimeout(() => setCopiedId(null), 1600)
    } catch {
      window.prompt('Copiază recenzia:', formatReviewForCopy(review))
    }
  }, [])

  const maxBar = Math.max(1, ...summary.distribution)
  const publicProfileUrl = user?.uid ? `/card/${user.uid}` : null

  return (
    <div className="rv-wrap">
      <header className="rv-header">
        <div>
          <h2 className="rv-title">Recenzii</h2>
          <p className="rv-subtitle">
            Ce spun clienții despre galeriile tale. Publică cele mai bune recenzii pe profilul tău public.
          </p>
        </div>
        {publicProfileUrl && (
          <a className="rv-link-btn" href={publicProfileUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={15} /> Vezi profilul public
          </a>
        )}
      </header>

      <section className="rv-summary">
        <div className="rv-summary-score">
          <span className="rv-summary-average">{summary.average ?? '—'}</span>
          <Stars value={summary.average} size={16} />
          <span className="rv-summary-meta">
            {summary.total} {summary.total === 1 ? 'recenzie' : 'recenzii'} · {summary.published} publicate
          </span>
        </div>
        <div className="rv-summary-bars" aria-label="Distribuția notelor">
          {[5, 4, 3, 2, 1].map((n) => (
            <div key={n} className="rv-bar-row">
              <span>{n}★</span>
              <span className="rv-bar"><span style={{ width: `${(summary.distribution[n - 1] / maxBar) * 100}%` }} /></span>
              <span className="rv-bar-count">{summary.distribution[n - 1]}</span>
            </div>
          ))}
        </div>
      </section>

      {galleriesWithoutReviews.length > 0 && (
        <p className="rv-tip">
          {galleriesWithoutReviews.length === 1 ? '1 galerie nu cere' : `${galleriesWithoutReviews.length} galerii nu cer`} recenzii.
          Le poți activa din galerie → <strong>Setări</strong> → <strong>Recenzii</strong>, inclusiv cererea automată după descărcare.
        </p>
      )}

      <div className="rv-filters">
        <select value={galleryFilter} onChange={(e) => setGalleryFilter(e.target.value)} aria-label="Filtrează după galerie">
          <option value="all">Toate galeriile</option>
          {galleriesWithReviews.map((g) => <option key={g.id} value={g.id}>{g.nume || 'Galerie'}</option>)}
        </select>
        <div className="rv-chips" role="tablist">
          {[['all', 'Toate'], ['unpublished', 'Nepublicate'], ['published', 'Publicate']].map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={statusFilter === key}
              className={`rv-chip${statusFilter === key ? ' is-active' : ''}`}
              onClick={() => setStatusFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading && <p className="rv-empty">Se încarcă recenziile…</p>}
      {!loading && error && <p className="rv-empty rv-empty--error">{error}</p>}
      {!loading && !error && visible.length === 0 && (
        <div className="rv-empty">
          <MessageSquareQuote size={28} strokeWidth={1.3} />
          <p>{reviews.length === 0 ? 'Încă nu ai recenzii. Clienții le pot lăsa direct din galerie.' : 'Nicio recenzie pentru filtrul ales.'}</p>
        </div>
      )}

      <ul className="rv-list">
        {visible.map((review) => (
          <li key={`${review.galleryId}:${review.id}`} className={`rv-card${review.published ? ' is-published' : ''}`}>
            <div className="rv-card-top">
              <Stars value={review.rating} />
              {review.published && <span className="rv-badge">Publicată</span>}
            </div>
            <blockquote className="rv-message">„{review.message}”</blockquote>
            <div className="rv-meta">
              <strong>{review.name || 'Client'}</strong>
              <span>·</span>
              {onOpenGallery ? (
                <button type="button" className="rv-gallery-link" onClick={() => onOpenGallery(review.galleryId)}>{review.galleryName}</button>
              ) : <span>{review.galleryName}</span>}
              {formatReviewDate(review.createdAt) && <><span>·</span><span>{formatReviewDate(review.createdAt)}</span></>}
            </div>
            <div className="rv-actions">
              <button type="button" className={`rv-action${review.published ? ' is-active' : ''}`} disabled={busyId === review.id} onClick={() => togglePublished(review)}>
                {review.published ? <EyeOff size={15} /> : <Eye size={15} />}
                {review.published ? 'Retrage de pe profil' : 'Publică pe profil'}
              </button>
              <button type="button" className="rv-action" onClick={() => copyReview(review)}>
                {copiedId === review.id ? <Check size={15} /> : <Copy size={15} />}
                {copiedId === review.id ? 'Copiată' : 'Copiază'}
              </button>
              <button type="button" className="rv-action rv-action--danger" disabled={busyId === review.id} onClick={() => removeReview(review)}>
                <Trash2 size={15} /> Șterge
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
