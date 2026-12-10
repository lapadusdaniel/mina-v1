import { useState } from 'react'
import { tt } from '../i18n'
import { useNavigate } from 'react-router-dom'
import { auth, functions } from '../firebase'
import { httpsCallable } from 'firebase/functions'
import SubscriptionSection from '../components/SubscriptionSection'
import BillingSettings from '../components/BillingSettings'
import BillingHistory from '../components/BillingHistory'
import './Settings.css'

const SETTINGS_TABS = [
  { id: 'account', labelKey: 'settings.cont' },
  { id: 'billing', labelKey: 'settings.facturare' },
  { id: 'security', labelKey: 'settings.securitate' },
]

// `section` lets the dashboard's Cont area pick the panel from its own sub-tabs;
// without it the page keeps its own tab bar (old /settings behaviour).
export default function Settings({ user, userPlan, storageLimit, checkAccess, section }) {
  const navigate = useNavigate()
  const [deletingAccount, setDeletingAccount] = useState(false)
  const [ownTab, setOwnTab] = useState('account')
  const isControlled = SETTINGS_TABS.some((tab) => tab.id === section)
  const activeTab = isControlled ? section : ownTab
  const setActiveTab = setOwnTab

  const handleDeleteAccount = async () => {
    const confirmed = window.confirm(tt('settings.esti_sigur_toate_galeriile_si'))
    if (!confirmed) return

    setDeletingAccount(true)
    try {
      if (!auth.currentUser) {
        navigate('/')
        return
      }
      // The server cancels the subscription, deletes galleries, photos and data,
      // then the login itself (see functions deleteMyAccount).
      await httpsCallable(functions, 'deleteMyAccount', { timeout: 540000 })()
      await auth.signOut().catch(() => {})
      navigate('/')
    } catch (error) {
      console.error(error)
      const needsRecentLogin = error?.code === 'auth/requires-recent-login'
        || String(error?.message || '').includes('requires-recent-login')
      if (needsRecentLogin) {
        alert(tt('settings.pentru_securitate_te_rog_sa'))
      } else {
        alert(tt('settings.nu_am_putut_sterge_contul'))
      }
    } finally {
      setDeletingAccount(false)
    }
  }

  return (
    <div className={`settings-page ${isControlled ? 'settings-page--embedded' : ''}`}>
      {!isControlled && (
      <div className="settings-header">
        <h2>{tt('settings.setari')}</h2>
        <p>{tt('settings.gestioneaza_contul_facturarea_si_setarile')}</p>
      </div>
      )}

      {!isControlled && (
      <div className="settings-tabs" role="tablist" aria-label={tt('settings.tab_uri_setari')}>
        {SETTINGS_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            className={`settings-tab ${activeTab === tab.id ? 'is-active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            {tt(tab.labelKey)}
          </button>
        ))}
      </div>
      )}

      {activeTab === 'account' && (
        <section className="settings-tab-panel" aria-label={tt('settings.cont')}>
          <div className="settings-panel-head">
            <h3 className="settings-panel-title">{tt('settings.detalii_cont')}</h3>
            <p className="settings-subtitle">{tt('settings.planul_activ_limitele_si_administrarea')}</p>
          </div>
          <div className="settings-account-subscription">
            <SubscriptionSection
              user={user}
              userPlan={userPlan}
              storageLimit={storageLimit}
              checkAccess={checkAccess}
              mode="billingOnly"
            />
          </div>
        </section>
      )}

      {activeTab === 'billing' && (
        <section className="settings-tab-panel" aria-label={tt('settings.facturare')}>
          <div className="settings-panel-head">
            <h3 className="settings-panel-title">{tt('settings.facturare')}</h3>
            <p className="settings-subtitle">{tt('settings.completeaza_datele_fiscale_si_urmareste')}</p>
          </div>
          <div className="settings-billing-stack">
            <BillingSettings user={user} />
            <BillingHistory user={user} />
          </div>
        </section>
      )}

      {activeTab === 'security' && (
        <section className="settings-danger-zone" aria-label={tt('settings.securitate')}>
          <h3 className="settings-danger-title">{tt('settings.zona_periculoasa')}</h3>
          <p className="settings-danger-text">
            {tt('settings.stergerea_contului_este_permanenta_si')}
          </p>
          <button
            type="button"
            className="settings-delete-account-btn"
            onClick={handleDeleteAccount}
            disabled={deletingAccount}
          >
            {deletingAccount ? tt('settings.se_sterge_contul') : tt('settings.sterge_contul')}
          </button>
        </section>
      )}
    </div>
  )
}
