import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { useI18n } from '../i18n'
import GoogleSignInButton from './GoogleSignInButton'

const authService = getAppServices().auth

function Register({ onRegister, onSwitchToLogin }) {
  const { t } = useI18n()
  const [formData, setFormData] = useState({
    name: '',
    brandName: '',
    email: '',
    password: '',
    confirmPassword: '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value })
    setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (!formData.name || !formData.email || !formData.password || !formData.confirmPassword) {
      setError(t('auth.fillAll'))
      return
    }
    if (formData.password.length < 8) {
      setError(t('reg.passwordShort'))
      return
    }
    if (formData.password !== formData.confirmPassword) {
      setError(t('reg.passwordMismatch'))
      return
    }

    setLoading(true)
    try {
      const sessionUser = await authService.registerWithEmail({
        name: formData.name,
        brandName: formData.brandName,
        email: formData.email,
        password: formData.password,
      })
      onRegister(sessionUser)
    } catch (err) {
      if (err.code === 'auth/configuration-not-found') {
        setError(t('auth.notConfigured'))
      } else if (err.code === 'auth/operation-not-allowed') {
        setError(t('reg.disabled'))
      } else
      if (err.code === 'auth/email-already-in-use') {
        setError(t('reg.emailExists'))
      } else if (err.code === 'auth/invalid-email') {
        setError(t('auth.invalidEmail'))
      } else {
        setError(t('reg.error'))
      }
    } finally {
      setLoading(false)
    }
  }

  const inputStyle = {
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
  }

  const labelStyle = {
    display: 'block',
    marginBottom: '7px',
    fontSize: '11.5px',
    fontWeight: 500,
    color: 'rgba(0, 0, 0, 0.45)',
    letterSpacing: '0.06em',
    textTransform: 'uppercase',
  }

  const handleFocus = (e) => {
    e.target.style.borderColor = '#a8895a'
    e.target.style.boxShadow = '0 0 0 3px rgba(168, 137, 90, 0.1)'
    e.target.style.backgroundColor = '#fff'
  }

  const handleBlur = (e) => {
    e.target.style.borderColor = '#ece8e1'
    e.target.style.boxShadow = 'none'
    e.target.style.backgroundColor = '#fbfaf7'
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
      <div style={{ width: '100%', maxWidth: '420px' }}>

        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: '36px' }}>
          <h1 style={{ margin: '0 0 8px' }}>
            <Link to="/" style={{
  fontFamily: "'Cormorant Garamond', Georgia, serif",
  fontWeight: 300,
  fontSize: '2.2rem',
  letterSpacing: '0.15em',
  color: '#2b2a28',
  fontStyle: 'normal',
  textDecoration: 'none'
}}>MINA</Link>
          </h1>
          <p style={{
            fontSize: '15px',
            fontWeight: 300,
            color: '#857f77',
            margin: 0,
          }}>
            {t('reg.tagline')}
          </p>
        </div>

        {/* Card */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          padding: '36px 32px',
          boxShadow: '0 2px 24px rgba(0, 0, 0, 0.06)',
          border: '1px solid rgba(0, 0, 0, 0.06)',
        }}>

          {error && (
            <div style={{
              backgroundColor: '#fff0f0',
              border: '1px solid rgba(192, 57, 43, 0.2)',
              color: '#c0392b',
              padding: '12px 16px',
              borderRadius: '10px',
              marginBottom: '24px',
              fontSize: '13.5px',
              textAlign: 'center',
            }}>
              {error}
            </div>
          )}

          <GoogleSignInButton
            showTerms
            disabled={loading}
            onNewAccount={onRegister}
            onExistingAccount={onRegister}
          />

          <form onSubmit={handleSubmit}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
              <div>
                <label style={labelStyle}>{t('reg.name')}</label>
                <input
                  type="text"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder={t('reg.namePlaceholder')}
                  disabled={loading}
                  style={inputStyle}
                  onFocus={handleFocus}
                  onBlur={handleBlur}
                />
              </div>
              <div>
                <label style={labelStyle}>{t('reg.brand')}</label>
                <input
                  type="text"
                  name="brandName"
                  value={formData.brandName}
                  onChange={handleChange}
                  placeholder={t('reg.brandPlaceholder')}
                  disabled={loading}
                  style={inputStyle}
                  onFocus={handleFocus}
                  onBlur={handleBlur}
                />
              </div>
            </div>

            <div style={{ marginBottom: '16px' }}>
              <label style={labelStyle}>Email</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder={t('reg.emailPlaceholder')}
                disabled={loading}
                style={inputStyle}
                onFocus={handleFocus}
                onBlur={handleBlur}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '28px' }}>
              <div>
                <label style={labelStyle}>{t('auth.password')}</label>
                <input
                  type="password"
                  name="password"
                  value={formData.password}
                  onChange={handleChange}
                  placeholder={t('reg.passwordPlaceholder')}
                  disabled={loading}
                  style={inputStyle}
                  onFocus={handleFocus}
                  onBlur={handleBlur}
                />
              </div>
              <div>
                <label style={labelStyle}>{t('reg.confirm')}</label>
                <input
                  type="password"
                  name="confirmPassword"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  placeholder={t('reg.confirmPlaceholder')}
                  disabled={loading}
                  style={inputStyle}
                  onFocus={handleFocus}
                  onBlur={handleBlur}
                />
              </div>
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
              {loading ? t('reg.creating') : t('reg.create')}
            </button>
            <p style={{ fontSize: '13px', color: '#6f6a63', textAlign: 'center', marginTop: '12px', lineHeight: 1.6 }}>
              {t('reg.acceptPrefix')}{' '}
              <Link to="/termeni" style={{ color: '#2b2a28', textDecoration: 'underline' }}>{t('reg.terms')}</Link>
              {' '}{t('reg.and')}{' '}
              <Link to="/confidentialitate" style={{ color: '#2b2a28', textDecoration: 'underline' }}>{t('reg.privacy')}</Link>.
            </p>
          </form>

          <p style={{
            marginTop: '24px',
            textAlign: 'center',
            fontSize: '14px',
            fontWeight: 300,
            color: '#857f77',
            marginBottom: 0,
          }}>
            {t('reg.haveAccount')}{' '}
            <span
              onClick={loading ? undefined : onSwitchToLogin}
              style={{
                color: '#a8895a',
                cursor: loading ? 'not-allowed' : 'pointer',
                fontWeight: 500,
                opacity: loading ? 0.4 : 1,
              }}
            >
              {t('reg.signIn')}
            </span>
          </p>
        </div>
      </div>
    </div>
  )
}

export default Register
