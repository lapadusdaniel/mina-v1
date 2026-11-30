import { useEffect, useState } from 'react'
import { tt } from '../i18n'
import { reload } from 'firebase/auth'
import { httpsCallable } from 'firebase/functions'
import { Link } from 'react-router-dom'
import { auth, functions } from '../firebase'
import './VerifyEmail.css'

function friendlyErrorMessage(code) {
  if (code === 'functions/deadline-exceeded') {
    return tt('verify.linkul_a_expirat_intra_in')
  }
  if (code === 'functions/permission-denied' || code === 'functions/invalid-argument') {
    return tt('verify.linkul_nu_mai_este_valid')
  }
  return tt('verify.nu_am_putut_confirma_adresa')
}

export default function VerifyEmail() {
  const [status, setStatus] = useState('checking')
  const [message, setMessage] = useState(tt('verify.verificam_adresa_ta_de_email'))

  useEffect(() => {
    document.title = tt('verify.confirmare_email_mina')
    const robotsMeta = document.createElement('meta')
    robotsMeta.name = 'robots'
    robotsMeta.content = 'noindex, nofollow'
    document.head.appendChild(robotsMeta)

    let cancelled = false
    const confirmEmail = async () => {
      const verificationToken = new URLSearchParams(window.location.search).get('token')
      if (!verificationToken) {
        if (!cancelled) {
          setStatus('error')
          setMessage(tt('verify.linkul_de_confirmare_este_incomplet'))
        }
        return
      }

      try {
        const confirmBrandedEmail = httpsCallable(functions, 'confirmBrandedEmail')
        await confirmBrandedEmail({ token: verificationToken })
        if (auth.currentUser) {
          await reload(auth.currentUser)
          await auth.currentUser.getIdToken(true)
        }
        if (!cancelled) {
          setStatus('success')
          setMessage(tt('verify.adresa_ta_de_email_a'))
        }
      } catch (error) {
        if (auth.currentUser) {
          try {
            await reload(auth.currentUser)
            if (auth.currentUser.emailVerified) {
              await auth.currentUser.getIdToken(true)
              if (!cancelled) {
                setStatus('success')
                setMessage(tt('verify.adresa_ta_de_email_este'))
              }
              return
            }
          } catch (_) {
            // The original action-code error below is more useful to the user.
          }
        }

        if (!cancelled) {
          setStatus('error')
          setMessage(friendlyErrorMessage(error?.code))
        }
      }
    }

    confirmEmail()
    return () => {
      cancelled = true
      robotsMeta.remove()
    }
  }, [])

  return (
    <main className="verify-email-page">
      <section className="verify-email-shell" aria-live="polite">
        <Link to="/" className="verify-email-logo" aria-label={tt('verify.mina_pagina_principala')}>MINA</Link>
        <div className={`verify-email-card verify-email-card--${status}`}>
          <div className="verify-email-accent" />
          <div className="verify-email-content">
            <div className="verify-email-icon" aria-hidden="true">
              {status === 'checking' ? <span className="verify-email-spinner" /> : status === 'success' ? '✓' : '!'}
            </div>
            <p className="verify-email-eyebrow">
              {status === 'checking' ? tt('verify.confirmare_in_curs') : status === 'success' ? tt('verify.totul_este_gata') : tt('verify.link_invalid')}
            </p>
            <h1>{status === 'success' ? tt('verify.email_confirmat') : status === 'error' ? tt('verify.nu_am_putut_confirma') : tt('verify.un_moment')}</h1>
            <p className="verify-email-message">{message}</p>
            {status !== 'checking' && (
              <a className="verify-email-button" href={auth.currentUser ? '/dashboard' : '/login'}>
                {auth.currentUser ? tt('verify.mergi_in_dashboard') : tt('verify.intra_in_cont')}
              </a>
            )}
          </div>
        </div>
        <p className="verify-email-help">{tt('verify.need_help')} <a href="mailto:hello@cloudbymina.com">hello@cloudbymina.com</a></p>
      </section>
    </main>
  )
}
