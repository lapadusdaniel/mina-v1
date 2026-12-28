import { useEffect, useState } from 'react'
import { tt } from '../i18n'
import './GalleryUnavailable.css'

// Shown instead of a gallery that is closed or could not be loaded.
// getPhotographer() gives the public brand and contacts, when they are known.
export default function GalleryUnavailable({ kind = 'closed', message = '', getPhotographer = null, onRetry = null, whatsappDigits }) {
  const [photographer, setPhotographer] = useState(null)

  useEffect(() => {
    if (kind !== 'closed' || !getPhotographer) return undefined
    let cancelled = false
    getPhotographer()
      .then((found) => { if (!cancelled) setPhotographer(found || null) })
      .catch(() => {})
    return () => { cancelled = true }
    // Asked once for each closed gallery.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind])

  const showContacts = photographer && photographer.showContactsInGalleries !== false
  const phone = showContacts ? whatsappDigits(photographer.whatsappNumber) : ''
  const email = showContacts ? String(photographer.emailContact || '').trim() : ''

  return (
    <div className="cg-unavailable">
      <p className="cg-unavailable-brand">{photographer?.brandName || 'MINA'}</p>
      <h1>{kind === 'load' ? tt('cg.load_failed_title') : tt('cg.closed_title')}</h1>
      <p>{message || (kind === 'load' ? tt('cg.load_failed_text') : tt('cg.closed_text'))}</p>
      <div className="cg-unavailable-actions">
        {kind === 'load' && onRetry && <button type="button" onClick={onRetry}>{tt('cg.try_again')}</button>}
        {phone && <a href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
        {email && <a href={`mailto:${email}`}>Email</a>}
      </div>
    </div>
  )
}
