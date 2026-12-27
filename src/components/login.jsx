import { useState } from 'react'
import { sendPasswordResetEmail } from 'firebase/auth'
import { Link } from 'react-router-dom'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { auth } from '../firebase'
import { useI18n } from '../i18n'
import GoogleSignInButton from './GoogleSignInButton'

const authService = getAppServices().auth

function Login({ onLogin, onSwitchToRegister }) {
  const { t } = useI18n()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const [showReset, setShowReset] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetLoading, setResetLoading] = useState(false)
  const [resetError, setResetError] = useState('')
  const [resetSuccess, setResetSuccess] = useState('')

  const openResetFlow = () => {
    setShowReset(true)
    setResetError('')
    setResetSuccess('')
    setError('')
    if (email.trim()) setResetEmail(email.trim())
  }

  const backToLogin = () => {
    setShowReset(false)
    setResetError('')
    setResetSuccess('')
    setResetLoading(false)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    if (!email || !password) {
      setError(t('auth.fillAll'))
      return
    }
    setLoading(true)
    try {
      const sessionUser = await authService.loginWithEmail({ email, password })
      onLogin(sessionUser)
    } catch (err) {
      if (err.code === 'auth/configuration-not-found') {
        setError(t('auth.notConfigured'))
      } else if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password') {
        setError(t('auth.wrongCredentials'))
      } else if (err.code === 'auth/operation-not-allowed') {
        setError(t('auth.loginDisabled'))
      } else if (err.code === 'auth/user-disabled') {
        setError(t('auth.suspended'))
      } else if (err.code === 'auth/user-not-found') {
        setError(t('auth.noAccount'))
      } else if (err.code === 'auth/invalid-email') {
        setError(t('auth.invalidEmail'))
      } else {
        setError(t('auth.loginError'))
      }
    } finally {
      setLoading(false)
    }
  }

  const handleResetPassword = async (e) => {
    e.preventDefault()
    setResetError('')

    const targetEmail = String(resetEmail || '').trim()
    if (!targetEmail) {
      setResetError(t('auth.resetFillEmail'))
      return
    }

    setResetLoading(true)
    try {
      await sendPasswordResetEmail(auth, targetEmail)
      setResetSuccess(t('auth.resetSent'))
    } catch (err) {
      if (err?.code === 'auth/user-not-found') {
        setResetError(t('auth.resetNoAccount'))
      } else {
        setResetError(t('auth.genericError'))
      }
    } finally {
      setResetLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#fcfbf9',
      padding: '40px 24px',
      fontFamily: "'Jost', -apple-system, BlinkMacSystemFont, sans-serif",
      WebkitFontSmoothing: 'antialiased',
    }}>
      <div style={{ width: '100%', maxWidth: '380px' }}>

        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <Link
            to="/"
            style={{
              display: 'inline-block',
              margin: '0 0 8px',
              lineHeight: 1,
              textDecoration: 'none',
            }}
          >
            <span style={{
  fontFamily: "'Cormorant Garamond', Georgia, serif",
  fontWeight: 300,
  fontSize: '2.2rem',
  letterSpacing: '0.15em',
  color: '#2b2a28',
  fontStyle: 'normal',
  textDecoration: 'none'
}}>MINA</span>
          </Link>
          <p style={{
            fontSize: '15px',
            fontWeight: 300,
            color: '#857f77',
            margin: 0,
          }}>
            {showReset ? t('auth.resetTitle') : t('auth.loginTitle')}
          </p>
        </div>

        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          padding: '36px 32px',
          boxShadow: '0 2px 24px rgba(0, 0, 0, 0.06)',
          border: '1px solid rgba(0, 0, 0, 0.06)',
        }}>

          {!showReset && error && (
            <div style={{
              backgroundColor: '#fff0f0',
              border: '1px solid rgba(192, 57, 43, 0.2)',
              color: '#c0392b',
              padding: '12px 16px',
              borderRadius: '10px',
              marginBottom: '24px',
              fontSize: '13.5px',
              fontWeight: 400,
              textAlign: 'center',
            }}>
              {error}
            </div>
          )}

          {showReset ? (
            resetSuccess ? (
              <div>
                <div style={{
                  backgroundColor: '#f3faf4',
                  border: '1px solid rgba(34, 197, 94, 0.25)',
                  color: '#166534',
                  padding: '12px 16px',
                  borderRadius: '10px',
                  marginBottom: '20px',
                  fontSize: '13.5px',
                  fontWeight: 400,
                  textAlign: 'center',
                }}>
                  {resetSuccess}
                </div>

                <p style={{
                  marginTop: '10px',
                  textAlign: 'center',
                  fontSize: '14px',
                  fontWeight: 300,
                  color: '#857f77',
                  marginBottom: 0,
                }}>
                  <span
                    onClick={backToLogin}
                    style={{
                      color: '#a8895a',
                      cursor: 'pointer',
                      fontWeight: 500,
                    }}
                  >
                    {t('auth.backToLogin')}
                  </span>
                </p>
              </div>
            ) : (
              <form onSubmit={handleResetPassword}>
                {resetError && (
                  <div style={{
                    backgroundColor: '#fff0f0',
                    border: '1px solid rgba(192, 57, 43, 0.2)',
                    color: '#c0392b',
                    padding: '12px 16px',
                    borderRadius: '10px',
                    marginBottom: '16px',
                    fontSize: '13.5px',
                    fontWeight: 400,
                    textAlign: 'center',
                  }}>
                    {resetError}
                  </div>
                )}

                <div style={{ marginBottom: '16px' }}>
                  <label style={{
                    display: 'block',
                    marginBottom: '7px',
                    fontSize: '11.5px',
                    fontWeight: 500,
                    color: 'rgba(0, 0, 0, 0.45)',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}>
                    Email
                  </label>
                  <input
                    type="email"
                    value={resetEmail}
                    onChange={(e) => { setResetEmail(e.target.value); setResetError('') }}
                    placeholder={t('auth.emailPlaceholder')}
                    disabled={resetLoading}
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      border: '1px solid #ece8e1',
                      borderRadius: '10px',
                      fontSize: '15px',
                      fontWeight: 300,
                      color: '#2b2a28',
                      backgroundColor: '#fbfaf7',
                      outline: 'none',
                      boxSizing: 'border-box',
                      fontFamily: 'inherit',
                      transition: 'border-color 0.15s, box-shadow 0.15s',
                      margin: 0,
                    }}
                    onFocus={(e) => {
                      e.target.style.borderColor = '#a8895a'
                      e.target.style.boxShadow = '0 0 0 3px rgba(168, 137, 90, 0.1)'
                      e.target.style.backgroundColor = '#fff'
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#ece8e1'
                      e.target.style.boxShadow = 'none'
                      e.target.style.backgroundColor = '#fbfaf7'
                    }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={resetLoading}
                  style={{
                    width: '100%',
                    padding: '14px',
                    backgroundColor: resetLoading ? '#4a4641' : '#2b2a28',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '100px',
                    fontSize: '15px',
                    fontWeight: 500,
                    cursor: resetLoading ? 'not-allowed' : 'pointer',
                    fontFamily: 'inherit',
                    letterSpacing: '0.01em',
                    transition: 'background 0.15s',
                  }}
                >
                  {resetLoading ? t('auth.sending') : t('auth.sendReset')}
                </button>

                <p style={{
                  marginTop: '18px',
                  textAlign: 'center',
                  fontSize: '14px',
                  fontWeight: 300,
                  color: '#857f77',
                  marginBottom: 0,
                }}>
                  <span
                    onClick={resetLoading ? undefined : backToLogin}
                    style={{
                      color: '#a8895a',
                      cursor: resetLoading ? 'not-allowed' : 'pointer',
                      fontWeight: 500,
                      opacity: resetLoading ? 0.5 : 1,
                    }}
                  >
                    {t('auth.backToLogin')}
                  </span>
                </p>
              </form>
            )
          ) : (
            <>
              <GoogleSignInButton
                disabled={loading}
                onNewAccount={onLogin}
                onExistingAccount={onLogin}
              />

              <form onSubmit={handleSubmit}>
                <div style={{ marginBottom: '16px' }}>
                  <label style={{
                    display: 'block',
                    marginBottom: '7px',
                    fontSize: '11.5px',
                    fontWeight: 500,
                    color: 'rgba(0, 0, 0, 0.45)',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}>
                    Email
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setError('') }}
                    placeholder={t('auth.emailPlaceholder')}
                    disabled={loading}
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      border: '1px solid #ece8e1',
                      borderRadius: '10px',
                      fontSize: '15px',
                      fontWeight: 300,
                      color: '#2b2a28',
                      backgroundColor: '#fbfaf7',
                      outline: 'none',
                      boxSizing: 'border-box',
                      fontFamily: 'inherit',
                      transition: 'border-color 0.15s, box-shadow 0.15s',
                      margin: 0,
                    }}
                    onFocus={(e) => {
                      e.target.style.borderColor = '#a8895a'
                      e.target.style.boxShadow = '0 0 0 3px rgba(168, 137, 90, 0.1)'
                      e.target.style.backgroundColor = '#fff'
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#ece8e1'
                      e.target.style.boxShadow = 'none'
                      e.target.style.backgroundColor = '#fbfaf7'
                    }}
                  />
                </div>

                <div style={{ marginBottom: '16px' }}>
                  <label style={{
                    display: 'block',
                    marginBottom: '7px',
                    fontSize: '11.5px',
                    fontWeight: 500,
                    color: 'rgba(0, 0, 0, 0.45)',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                  }}>
                    {t('auth.password')}
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError('') }}
                    placeholder="••••••••"
                    disabled={loading}
                    style={{
                      width: '100%',
                      padding: '12px 14px',
                      border: '1px solid #ece8e1',
                      borderRadius: '10px',
                      fontSize: '15px',
                      fontWeight: 300,
                      color: '#2b2a28',
                      backgroundColor: '#fbfaf7',
                      outline: 'none',
                      boxSizing: 'border-box',
                      fontFamily: 'inherit',
                      transition: 'border-color 0.15s, box-shadow 0.15s',
                      margin: 0,
                    }}
                    onFocus={(e) => {
                      e.target.style.borderColor = '#a8895a'
                      e.target.style.boxShadow = '0 0 0 3px rgba(168, 137, 90, 0.1)'
                      e.target.style.backgroundColor = '#fff'
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#ece8e1'
                      e.target.style.boxShadow = 'none'
                      e.target.style.backgroundColor = '#fbfaf7'
                    }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  style={{
                    width: '100%',
                    padding: '14px',
                    backgroundColor: loading ? '#4a4641' : '#2b2a28',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '100px',
                    fontSize: '15px',
                    fontWeight: 500,
                    cursor: loading ? 'not-allowed' : 'pointer',
                    fontFamily: 'inherit',
                    letterSpacing: '0.01em',
                    transition: 'background 0.15s',
                  }}
                >
                  {loading ? t('auth.signingIn') : t('auth.signIn')}
                </button>
              </form>

              <p style={{
                marginTop: '14px',
                textAlign: 'center',
                fontSize: '13px',
                fontWeight: 400,
                color: '#857f77',
                marginBottom: 0,
              }}>
                <span
                  onClick={loading ? undefined : openResetFlow}
                  style={{
                    color: '#a8895a',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    fontWeight: 500,
                    opacity: loading ? 0.5 : 1,
                  }}
                >
                  {t('auth.forgot')}
                </span>
              </p>

              <p style={{
                marginTop: '18px',
                textAlign: 'center',
                fontSize: '14px',
                fontWeight: 300,
                color: '#857f77',
                marginBottom: 0,
              }}>
                {t('auth.noAccountQ')}{' '}
                <span
                  onClick={loading ? undefined : onSwitchToRegister}
                  style={{
                    color: '#a8895a',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    fontWeight: 500,
                    opacity: loading ? 0.5 : 1,
                  }}
                >
                  {t('auth.signUpLink')}
                </span>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default Login
