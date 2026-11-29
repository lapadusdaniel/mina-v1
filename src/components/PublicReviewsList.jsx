import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { summarizeReviews } from '../modules/galleries/reviews.utils'
import './PublicReviewsList.css'

const { galleries: galleriesService } = getAppServices()

/**
 * Recenziile publicate de fotograf (din dashboard → Recenzii → „Publică pe profil”).
 * Reutilizabil pe profilul public și, ulterior, pe site-ul de prezentare.
 */
export default function PublicReviewsList({ userId, accentColor = '#a8895a', limit = 12, title = 'Ce spun clienții' }) {
  const [reviews, setReviews] = useState([])

  useEffect(() => {
    let cancelled = false
    if (!userId) return undefined
    galleriesService.listPublishedReviews(userId, limit)
      .then((items) => { if (!cancelled) setReviews(items) })
      .catch(() => { if (!cancelled) setReviews([]) })
    return () => { cancelled = true }
  }, [limit, userId])

  if (!reviews.length) return null
  const summary = summarizeReviews(reviews)

  return (
    <section className="prv" style={{ '--prv-accent': accentColor }} aria-label={title}>
      <div className="prv-head">
        <h2 className="prv-title">{title}</h2>
        {summary.average && (
          <span className="prv-score">
            <Star size={14} fill="currentColor" strokeWidth={1.2} /> {summary.average} · {summary.total} {summary.total === 1 ? 'recenzie' : 'recenzii'}
          </span>
        )}
      </div>
      <ul className="prv-list">
        {reviews.map((review) => (
          <li key={review.id} className="prv-item">
            {Number(review.rating) > 0 && (
              <span className="prv-stars" aria-label={`${review.rating} din 5 stele`}>
                {'★'.repeat(Math.round(review.rating))}
              </span>
            )}
            <blockquote className="prv-quote">„{review.message}”</blockquote>
            <p className="prv-author">
              {review.name}
              {review.galleryName ? <span> · {review.galleryName}</span> : null}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
