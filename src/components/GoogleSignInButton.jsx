import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { useI18n } from '../i18n'

const authService = getAppServices().auth

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

/**
 * "Continue with Google" for the sign-up and sign-in pages.
 * onNewAccount(user) for a first sign-in, onExistingAccount(user) otherwise.
 */
export default function GoogleSignInButton({ onNewAccount, onExistingAccount, disabled = false, showTerms = false }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const handleClick = async () => {
    if (busy || disabled) return
    setError('')
    setBusy(true)
    try {
      const result = await authService.signInWithGoogle()
      if (result?.redirecting) return
      if (result?.isNew) onNewAccount?.(result.user)
      else onExistingAccount?.(result.user)
    } catch (err) {
      const code = err?.code || ''
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        // The person closed the Google window: nothing to say.
      } else if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setError(t('google.notEnabled'))
      } else if (code === 'auth/user-disabled') {
        setError(t('auth.suspended'))
      } else if (code === 'auth/account-exists-with-different-credential') {
        setError(t('google.otherMethod'))
      } else if (code === 'auth/unauthorized-domain') {
        setError(t('google.domain'))
      } else {
        setError(t('google.error'))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div style={{ marginBottom: '22px' }}>
      <button
        type="button"
        onClick={handleClick}
        disabled={busy || disabled}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '10px',
          padding: '12px 16px',
          border: '1px solid #d9d3c9',
          borderRadius: '10px',
          background: '#ffffff',
          color: '#2b2a28',
          fontSize: '15px',
          fontFamily: 'inherit',
          cursor: busy || disabled ? 'default' : 'pointer',
          opacity: busy || disabled ? 0.7 : 1,
        }}
      >
        <GoogleLogo />
        {busy ? t('google.busy') : t('google.continue')}
      </button>
      {showTerms && (
        <p style={{ margin: '8px 0 0', fontSize: '12px', color: '#7d776f', textAlign: 'center', lineHeight: 1.5 }}>
          {t('google.termsBefore')}{' '}
          <Link to="/termeni" style={{ color: '#2b2a28', textDecoration: 'underline' }}>{t('google.terms')}</Link>
          {' '}{t('google.and')}{' '}
          <Link to="/confidentialitate" style={{ color: '#2b2a28', textDecoration: 'underline' }}>{t('google.privacy')}</Link>.
        </p>
      )}
      {error && (
        <p role="alert" style={{ margin: '8px 0 0', fontSize: '13px', color: '#b4532a', textAlign: 'center' }}>{error}</p>
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', margin: '20px 0 0', color: '#9a948b', fontSize: '12px' }}>
        <span style={{ flex: 1, height: '1px', background: '#ece8e1' }} />
        {t('google.or')}
        <span style={{ flex: 1, height: '1px', background: '#ece8e1' }} />
      </div>
    </div>
  )
}
