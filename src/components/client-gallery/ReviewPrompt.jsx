import { useEffect, useRef, useState } from 'react'
import { Share2, Star, X } from 'lucide-react'
import { REVIEW_MIN_MESSAGE_LENGTH, reviewPromptCopy, validateReviewDraft } from '../../utils/reviewPrompt'
import './clientGalleryEngage.css'

export function StarRatingInput({ value, onChange, accentColor, size = 30 }) {
  const [hover, setHover] = useState(0)
  const shown = hover || value
  const labels = ['Slab', 'Acceptabil', 'Bine', 'Foarte bine', 'Excepțional']
  return (
    <div className="cge-stars" role="radiogroup" aria-label="Notă" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} ${n === 1 ? 'stea' : 'stele'} — ${labels[n - 1]}`}
          className="cge-star-btn"
          onMouseEnter={() => setHover(n)}
          onFocus={() => setHover(n)}
          onBlur={() => setHover(0)}
          onClick={() => onChange(n)}
        >
          <Star
            size={size}
            strokeWidth={1.3}
            fill={n <= shown ? accentColor : 'none'}
            color={n <= shown ? accentColor : '#c9c3b9'}
          />
        </button>
      ))}
      <span className="cge-stars-label" aria-hidden="true">{shown ? labels[shown - 1] : ''}</span>
    </div>
  )
}

/**
 * Formularul de recenzie, folosit atât în fereastra modală cât și în secțiunea de la finalul galeriei.
 */
export function ReviewForm({
  initialName = '',
  name: controlledName,
  onNameChange,
  message: controlledMessage,
  onMessageChange,
  accentColor = '#a8895a',
  onSubmit,
  submitting = false,
  autoFocus = false,
  compact = false,
}) {
  // Numele și mesajul pot fi controlate din exterior (ciorna rămâne la închiderea ferestrei).
  const [localName, setLocalName] = useState(initialName)
  const [localMessage, setLocalMessage] = useState('')
  const name = controlledName ?? localName
  const setName = onNameChange || setLocalName
  const message = controlledMessage ?? localMessage
  const setMessage = onMessageChange || setLocalMessage
  const [rating, setRating] = useState(5)
  const [error, setError] = useState(null)
  const [honeypot, setHoneypot] = useState('')
  const messageRef = useRef(null)

  useEffect(() => {
    if (autoFocus) messageRef.current?.focus({ preventScroll: true })
  }, [autoFocus])

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitting) return
    const result = validateReviewDraft({ name, message, rating })
    if (!result.ok) {
      setError(result)
      return
    }
    setError(null)
    try {
      await onSubmit({ ...result.value, websiteConfirm: honeypot })
    } catch (err) {
      setError({ field: 'form', error: err?.message || 'Nu am putut trimite recenzia. Încearcă din nou.' })
    }
  }

  return (
    <form className={`cge-review-form${compact ? ' is-compact' : ''}`} onSubmit={handleSubmit} noValidate>
      <StarRatingInput value={rating} onChange={setRating} accentColor={accentColor} />
      <label className="cge-field">
        <span className="cge-field-label">Recenzia ta</span>
        <textarea
          ref={messageRef}
          rows={compact ? 3 : 4}
          value={message}
          maxLength={2000}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Ce ți-a plăcut cel mai mult?"
          aria-invalid={error?.field === 'message'}
        />
      </label>
      <label className="cge-field">
        <span className="cge-field-label">Numele tău</span>
        <input
          type="text"
          value={name}
          maxLength={120}
          onChange={(e) => setName(e.target.value)}
          placeholder="ex. Ana și Mihai"
          autoComplete="name"
          aria-invalid={error?.field === 'name'}
        />
      </label>
      <input
        type="text"
        tabIndex={-1}
        autoComplete="off"
        className="cge-honeypot"
        aria-hidden="true"
        value={honeypot}
        onChange={(e) => setHoneypot(e.target.value)}
      />
      {error && <p className="cge-error" role="alert">{error.error}</p>}
      <div className="cge-form-footer">
        <span className="cge-hint">
          {message.trim().length < REVIEW_MIN_MESSAGE_LENGTH
            ? `Minim ${REVIEW_MIN_MESSAGE_LENGTH} caractere`
            : 'Fotograful poate publica recenzia pe site-ul său.'}
        </span>
        <button
          type="submit"
          className="cge-btn cge-btn--primary"
          style={{ '--cge-accent': accentColor }}
          disabled={submitting}
        >
          {submitting ? 'Se trimite…' : 'Trimite recenzia'}
        </button>
      </div>
    </form>
  )
}

export function ReviewThankYou({ onShare, brandName }) {
  return (
    <div className="cge-thanks">
      <p className="cge-thanks-title">Mulțumim din suflet!</p>
      <p className="cge-thanks-text">
        {brandName ? `${brandName} a primit recenzia ta.` : 'Recenzia ta a fost trimisă.'}
        {onShare ? ' Vrei să le arăți și prietenilor fotografiile?' : ''}
      </p>
      {onShare && (
        <button type="button" className="cge-btn cge-btn--ghost" onClick={onShare}>
          <Share2 size={16} strokeWidth={1.6} />
          Distribuie pe Instagram / Facebook
        </button>
      )}
    </div>
  )
}

/**
 * Fereastra modală care cere recenzia la momentul potrivit.
 */
export function ReviewPromptModal({
  trigger,
  open,
  brandName,
  reviewMessage,
  accentColor,
  initialName,
  submitting,
  submitted,
  onSubmit,
  onDismiss,
  onShare,
  formProps = {},
}) {
  const closeRef = useRef(null)
  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => { if (event.key === 'Escape') onDismiss() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onDismiss])

  if (!open) return null
  const copy = reviewPromptCopy(trigger, { brandName })

  return (
    <div
      className="cge-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) onDismiss() }}
    >
      <div className="cge-sheet" role="dialog" aria-modal="true" aria-labelledby="cge-review-title">
        <button ref={closeRef} type="button" className="cge-close" onClick={onDismiss} aria-label="Închide">
          <X size={18} strokeWidth={1.6} />
        </button>
        {submitted ? (
          <ReviewThankYou onShare={onShare} brandName={brandName} />
        ) : (
          <>
            <p className="cge-eyebrow">Recenzie</p>
            <h2 id="cge-review-title" className="cge-title">{copy.title}</h2>
            <p className="cge-lead">{copy.lead}</p>
            {reviewMessage && <p className="cge-photographer-note">{reviewMessage}</p>}
            <ReviewForm
              initialName={initialName}
              {...formProps}
              accentColor={accentColor}
              onSubmit={onSubmit}
              submitting={submitting}
              autoFocus
            />
            <button type="button" className="cge-later" onClick={onDismiss}>Poate mai târziu</button>
          </>
        )}
      </div>
    </div>
  )
}

/**
 * Invitație discretă (după un timp de vizualizare). Nu blochează galeria.
 */
export function ReviewPromptToast({ open, trigger = 'viewing-time', brandName, accentColor, onAccept, onDismiss }) {
  if (!open) return null
  const copy = reviewPromptCopy(trigger, { brandName })
  return (
    <div className="cge-toast" role="status" aria-live="polite">
      <div className="cge-toast-stars" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={14} fill={accentColor} color={accentColor} strokeWidth={1.2} />)}
      </div>
      <div className="cge-toast-copy">
        <strong>{copy.title}</strong>
        <span>{copy.lead}</span>
      </div>
      <div className="cge-toast-actions">
        <button type="button" className="cge-btn cge-btn--primary cge-btn--sm" style={{ '--cge-accent': accentColor }} onClick={onAccept}>
          Scrie recenzia
        </button>
        <button type="button" className="cge-toast-close" onClick={onDismiss} aria-label="Mai târziu">
          <X size={16} strokeWidth={1.6} />
        </button>
      </div>
    </div>
  )
}
