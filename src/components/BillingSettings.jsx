import React, { useEffect, useState } from 'react'
import { getLocale, tt } from '../i18n'
import { Building2, ShieldCheck, UserRound } from 'lucide-react'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { BILLING_TYPES, DEFAULT_BILLING_DETAILS } from '../modules/billing/billing.service'
import { isRomania } from '../modules/billing/billing-details'
import './BillingSettings.css'

const { billing: billingService } = getAppServices()

function BillingSettings({ user, onSaved }) {
  const [form, setForm] = useState({ ...DEFAULT_BILLING_DETAILS })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (!user?.uid) return
    let cancelled = false

    const load = async () => {
      setLoading(true)
      setError('')
      try {
        const details = await billingService.getBillingDetails(user.uid)
        if (cancelled) return
        // Nothing saved yet: do not assume Romania for someone using Mina in English.
        const firstTime = !details.name && getLocale().lang === 'en'
        setForm({ ...DEFAULT_BILLING_DETAILS, ...details, ...(firstTime ? { country: '' } : {}) })
      } catch (err) {
        if (cancelled) return
        console.error('Eroare încărcare billingDetails:', err)
        setError(tt('billset.nu_pot_incarca_datele_de'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [user?.uid])

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }))
    if (error) setError('')
    if (success) setSuccess('')
  }

  const handleTypeChange = (type) => {
    if (type === BILLING_TYPES.BUSINESS) {
      setForm((prev) => ({ ...prev, type }))
    } else {
      setForm((prev) => ({ ...prev, type, cui: '', regCom: '' }))
    }
    if (error) setError('')
    if (success) setSuccess('')
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (!user?.uid || saving) return

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const saved = await billingService.saveBillingDetails(user.uid, form)
      setSuccess(tt('billset.datele_de_facturare_au_fost'))
      onSaved?.(saved)
    } catch (err) {
      console.error('Eroare salvare billingDetails:', err)
      setError(String(err?.message || tt('billset.nu_am_putut_salva_datele')))
    } finally {
      setSaving(false)
    }
  }

  const regComRequired = isRomania(form.country)
  const isBusiness = form.type === BILLING_TYPES.BUSINESS

  return (
    <section className="bill-settings-card">
      <div className="bill-settings-head">
        <div>
          <h3>{tt('billset.date_de_facturare')}</h3>
          <p>{tt('billset.seteaza_profilul_pentru_facturi_stripe')}</p>
        </div>
      </div>

      {loading ? (
        <p className="bill-settings-muted">{tt('billset.se_incarca_datele_de_facturare')}</p>
      ) : (
        <form onSubmit={handleSubmit} className="bill-settings-form">
          <div className="bill-settings-type-switch" role="radiogroup" aria-label={tt('billset.tip_client_facturare')}>
            <button
              type="button"
              role="radio"
              aria-checked={form.type === BILLING_TYPES.INDIVIDUAL}
              className={`bill-type-btn ${form.type === BILLING_TYPES.INDIVIDUAL ? 'is-active' : ''}`}
              onClick={() => handleTypeChange(BILLING_TYPES.INDIVIDUAL)}
            >
              <UserRound size={15} />
              {tt('billset.persoana_fizica')}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={form.type === BILLING_TYPES.BUSINESS}
              className={`bill-type-btn ${form.type === BILLING_TYPES.BUSINESS ? 'is-active' : ''}`}
              onClick={() => handleTypeChange(BILLING_TYPES.BUSINESS)}
            >
              <Building2 size={15} />
              {tt('billset.persoana_juridica')}
            </button>
          </div>

          <div className="bill-settings-grid">
            <label className="bill-field bill-field-full">
              <span>{isBusiness ? tt('billset.name_company') : tt('billset.name_person')}</span>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setField('name', e.target.value)}
                placeholder={isBusiness ? tt('billset.ex_mina_studio_srl') : tt('billset.ex_ion_popescu')}
                required
              />
            </label>

            <label className="bill-field bill-field-full">
              <span>{tt('billset.adresa')}</span>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setField('address', e.target.value)}
                placeholder={tt('billset.strada_numar_bloc_apartament')}
                required
              />
            </label>

            <label className="bill-field">
              <span>{tt('billset.oras')}</span>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setField('city', e.target.value)}
                placeholder={tt('billset.ex_bucuresti')}
                required
              />
            </label>

            <label className="bill-field">
              <span>{tt('billset.judet')}</span>
              <input
                type="text"
                value={form.county}
                onChange={(e) => setField('county', e.target.value)}
                placeholder={tt('billset.ex_ilfov')}
                required
              />
            </label>

            <label className="bill-field bill-field-full">
              <span>{tt('billset.tara')}</span>
              <input
                type="text"
                value={form.country}
                onChange={(e) => setField('country', e.target.value)}
                placeholder={tt('billset.country_ph')}
                required
              />
            </label>

            {isBusiness && (
              <>
                <label className="bill-field">
                  <span>{tt('billset.cui')}</span>
                  <input
                    type="text"
                    value={form.cui}
                    onChange={(e) => setField('cui', e.target.value.toUpperCase())}
                    placeholder={tt('billset.ex_ro12345678')}
                    required
                  />
                </label>

                <label className="bill-field">
                  <span>{tt('billset.reg_com')}{regComRequired ? '' : ` ${tt('billset.optional')}`}</span>
                  <input
                    type="text"
                    value={form.regCom}
                    onChange={(e) => setField('regCom', e.target.value.toUpperCase())}
                    placeholder={tt('billset.ex_j40_1234_2026')}
                    required={regComRequired}
                  />
                </label>
              </>
            )}
          </div>

          {error && <p className="bill-settings-error">{error}</p>}
          {success && <p className="bill-settings-success">{success}</p>}

          <div className="bill-settings-actions">
            <button type="submit" className="bill-save-btn" disabled={saving}>
              {saving ? tt('billset.se_salveaza') : tt('billset.salveaza_datele')}
            </button>
          </div>

          <div className="bill-settings-gdpr">
            <ShieldCheck size={15} />
            <p>
              {tt('billset.gdpr_note')}
            </p>
          </div>
        </form>
      )}
    </section>
  )
}

export default BillingSettings
