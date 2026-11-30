import { useEffect, useState } from 'react'
import { tt } from '../i18n'
import { Link } from 'react-router-dom'
import {
  ANALYTICS_CONSENT_EVENT,
  OPEN_COOKIE_SETTINGS_EVENT,
  getAnalyticsConsent,
  initializeAnalytics,
  setAnalyticsConsent,
} from '../services/analytics'
import './AnalyticsConsent.css'

export default function AnalyticsConsent() {
  const [consent, setConsent] = useState(() => getAnalyticsConsent())
  const [preferencesOpen, setPreferencesOpen] = useState(() => getAnalyticsConsent() === null)

  useEffect(() => {
    if (consent === true) initializeAnalytics()
  }, [consent])

  useEffect(() => {
    const openPreferences = () => setPreferencesOpen(true)
    const syncConsent = (event) => setConsent(event.detail?.granted === true)
    window.addEventListener(OPEN_COOKIE_SETTINGS_EVENT, openPreferences)
    window.addEventListener(ANALYTICS_CONSENT_EVENT, syncConsent)
    return () => {
      window.removeEventListener(OPEN_COOKIE_SETTINGS_EVENT, openPreferences)
      window.removeEventListener(ANALYTICS_CONSENT_EVENT, syncConsent)
    }
  }, [])

  if (!preferencesOpen) return null

  const choose = async (granted) => {
    await setAnalyticsConsent(granted)
    setConsent(granted)
    setPreferencesOpen(false)
  }

  return (
    <div className="analytics-consent" role="dialog" aria-modal="true" aria-labelledby="analytics-consent-title">
      <div className="analytics-consent__copy">
        <p className="analytics-consent__eyebrow">{tt('consent.preferinte_de_confidentialitate')}</p>
        <h2 id="analytics-consent-title">{tt('consent.ne_ajuti_sa_imbunatatim_mina')}</h2>
        <p>
          {tt('consent.body')}
          {' '}<Link to="/confidentialitate">{tt('consent.detalii')}</Link>
        </p>
      </div>
      <div className="analytics-consent__actions">
        <button type="button" className="analytics-consent__secondary" onClick={() => choose(false)}>
          {tt('consent.refuz')}
        </button>
        <button type="button" className="analytics-consent__primary" onClick={() => choose(true)}>
          {tt('consent.accept_analytics')}
        </button>
      </div>
    </div>
  )
}
