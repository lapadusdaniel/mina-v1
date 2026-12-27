import { useState } from 'react'
import { X } from 'lucide-react'

// The whole account goes, so the admin types its email before the button works.
export default function AdminDeleteUserModal({ user, photos = 0, hasSubscription = false, onClose, onDelete }) {
  const [typed, setTyped] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const matches = typed.trim().toLowerCase() === String(user.email || '').trim().toLowerCase()
  const close = () => { if (!deleting) onClose() }

  const handleDelete = async () => {
    if (!matches || deleting) return
    setDeleting(true)
    setError('')
    try {
      await onDelete(user, typed.trim())
      onClose()
    } catch (err) {
      setError(err?.message || 'Nu am putut șterge contul. Încearcă din nou.')
      setDeleting(false)
    }
  }

  return (
    <div className="ap-modal-overlay" onClick={close}>
      <div className="ap-modal" role="dialog" aria-label="Șterge contul" onClick={(e) => e.stopPropagation()}>
        <div className="ap-modal-header">
          <h3 className="ap-modal-title">Șterge contul</h3>
          <button className="ap-modal-close" onClick={close} aria-label="Închide"><X size={18} /></button>
        </div>
        <div className="ap-modal-body" style={{ fontSize: '14px', lineHeight: 1.55, color: '#4a4641' }}>
          <div>Se șterg definitiv, fără cale de întoarcere:</div>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>contul <strong style={{ fontWeight: 500 }}>{user.email}</strong> și datele lui</li>
            <li>galerii: {user.galeriiCount || 0}, cu {photos} fotografii; linkurile trimise clienților nu mai merg</li>
            {hasSubscription && <li>abonamentul activ, care se anulează imediat, fără rambursare automată</li>}
          </ul>
          <div>Facturile rămân în Stripe și SmartBill.</div>
          <div className="ap-modal-field">
            <label htmlFor="ap-delete-email">Scrie adresa de email a contului ca să confirmi</label>
            <input
              id="ap-delete-email"
              className="ap-modal-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={deleting}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
          {error && <div role="alert" style={{ color: '#c0392b' }}>{error}</div>}
        </div>
        <div className="ap-modal-footer">
          <button className="ap-btn ap-btn--ghost" onClick={close} disabled={deleting}>Anulează</button>
          <button className="ap-btn ap-btn--danger" onClick={handleDelete} disabled={!matches || deleting}>
            {deleting ? 'Se șterge… poate dura câteva minute' : 'Șterge definitiv'}
          </button>
        </div>
      </div>
    </div>
  )
}
