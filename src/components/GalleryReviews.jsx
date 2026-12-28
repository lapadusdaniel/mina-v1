import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { MessageSquareQuote, X } from 'lucide-react'
import { getLocale, tt } from '../i18n'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { formatReviewDate, reviewStars } from '../modules/galleries/reviews.utils'
import './GalleryReviews.css'

const { galleries: galleriesService } = getAppServices()

/**
 * Reviews left by clients in this gallery, next to the "Selecții" button.
 * Hidden while the gallery has none. Uses the look of the selections panel.
 */
export default function GalleryReviews({ galerie }) {
  const galleryId = galerie?.id
  const [loaded, setLoaded] = useState({ galleryId: null, items: [] })
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!galleryId) return undefined
    let cancelled = false
    galleriesService.listGalleryReviews(galleryId, 100)
      .then((items) => { if (!cancelled) setLoaded({ galleryId, items }) })
      .catch((error) => console.error('Could not load the gallery reviews:', error))
    return () => { cancelled = true }
  }, [galleryId])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  // Reviews of the previous gallery must never show in this one.
  const reviews = loaded.galleryId === galleryId ? loaded.items : []
  if (reviews.length === 0) return null

  const lang = getLocale().lang
  const countLabel = tt(reviews.length === 1 ? 'reviews.count_one' : 'reviews.count', { n: reviews.length })

  return (
    <>
      <button
        type="button"
        className="dashboard-selections-trigger"
        onClick={() => setOpen(true)}
        title={tt('reviews.view')}
      >
        <MessageSquareQuote size={15} />
        <span>{tt('reviews.title')}</span>
        <span className="dashboard-selections-trigger-count">{reviews.length}</span>
      </button>

      {open && createPortal((
        <div className="dashboard-selections-overlay" onClick={() => setOpen(false)}>
          <aside
            className="dashboard-selections-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={tt('reviews.title')}
            onClick={(event) => event.stopPropagation()}
          >
            <header className="dashboard-selections-drawer-header">
              <div>
                <p className="dashboard-selections-eyebrow">{tt('sel.galeria_curenta')}</p>
                <h3>{tt('reviews.title')}</h3>
                <p>{countLabel}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label={tt('reviews.close')}>
                <X size={18} />
              </button>
            </header>
            <div className="dashboard-selections-list">
              {reviews.map((review) => {
                const stars = reviewStars(review.rating)
                const date = formatReviewDate(review.createdAt, lang)
                return (
                  <article className="dashboard-selection-card" key={review.id}>
                    <div className="dashboard-selection-card-identity">
                      <span className="dashboard-selection-avatar" aria-hidden="true">
                        {review.name.trim().charAt(0).toUpperCase() || '?'}
                      </span>
                      <div>
                        <h4>{review.name}</h4>
                        {date && <p>{date}</p>}
                      </div>
                    </div>
                    {stars && <p className="gallery-review-stars">{stars}</p>}
                    <p className="gallery-review-message">{review.message}</p>
                  </article>
                )
              })}
            </div>
          </aside>
        </div>
      ), document.body)}
    </>
  )
}
