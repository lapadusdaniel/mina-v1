import { useState } from 'react'
import { X } from 'lucide-react'

// An admin reaches every account and gallery, so the email is typed first.
export default function AdminPromoteModal({ user, onClose, onPromote }) {
  const [typed, setTyped] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const matches = typed.trim().toLowerCase() === String(user.email || '').trim().toLowerCase()
  const close = () => { if (!saving) onClose() }

  const handlePromote = async () => {
    if (!matches || saving) return
    setSaving(true)
    setError('')
    try {
      await onPromote(user, true, typed.trim())
      onClose()
    } catch (err) {
      setError(err?.message || 'Nu am putut schimba rolul. Încearcă din nou.')
      setSaving(false)
    }
  }

  return (
    <div className="ap-modal-overlay" onClick={close}>
      <div className="ap-modal" role="dialog" aria-label="Promovează la admin" onClick={(e) => e.stopPropagation()}>
        <div className="ap-modal-header">
          <h3 className="ap-modal-title">Promovează la admin</h3>
          <button className="ap-modal-close" onClick={close} aria-label="Închide"><X size={18} /></button>
        </div>
        <div className="ap-modal-body" style={{ fontSize: '14px', lineHeight: 1.55, color: '#4a4641' }}>
          <div>
            <strong style={{ fontWeight: 500 }}>{user.email}</strong> va vedea toate conturile, galeriile și mesajele și va putea
            schimba planuri, suspenda și șterge conturi.
          </div>
          <div className="ap-modal-field">
            <label htmlFor="ap-promote-email">Scrie adresa de email a contului ca să confirmi</label>
            <input
              id="ap-promote-email"
              className="ap-modal-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              disabled={saving}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>
          {error && <div role="alert" style={{ color: '#c0392b' }}>{error}</div>}
        </div>
        <div className="ap-modal-footer">
          <button className="ap-btn ap-btn--ghost" onClick={close} disabled={saving}>Anulează</button>
          <button className="ap-btn ap-btn--primary" onClick={handlePromote} disabled={!matches || saving}>
            {saving ? 'Se salvează...' : 'Promovează'}
          </button>
        </div>
      </div>
    </div>
  )
}
