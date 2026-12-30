import React, { useEffect, useState } from 'react'
import { tt } from '../i18n'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { hasCompleteBillingDetails } from '../modules/billing/billing-details'
import BillingSettings from './BillingSettings'
import './CheckoutBillingDetails.css'

const { billing: billingService } = getAppServices()

/**
 * Billing details right before a payment: the form while they are missing, a
 * one-line summary once saved. `onReadyChange` tells the page if it can charge.
 */
function CheckoutBillingDetails({ user, onReadyChange }) {
  const [details, setDetails] = useState(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const uid = user?.uid

  useEffect(() => {
    if (!uid) return undefined
    let cancelled = false
    billingService.getBillingDetails(uid)
      .then((saved) => { if (!cancelled) setDetails(saved) })
      .catch((err) => { console.error('Eroare încărcare billingDetails:', err) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [uid])

  const complete = hasCompleteBillingDetails(details)
  const ready = complete && !editing

  useEffect(() => {
    onReadyChange(ready)
    return () => onReadyChange(false)
  }, [ready, onReadyChange])

  if (loading) return <p className="checkout-billing-note">{tt('billset.se_incarca_datele_de_facturare')}</p>

  if (ready) {
    return (
      <div className="checkout-billing-summary">
        <p>
          <span>{tt('billset.invoice_to')}</span>
          <strong>{details.name}</strong>
          {`, ${[details.address, details.city, details.country].join(', ')}`}
        </p>
        <button type="button" onClick={() => setEditing(true)}>{tt('billset.edit')}</button>
      </div>
    )
  }

  return (
    <div className="checkout-billing-form">
      <p className="checkout-billing-note">{tt('billset.needed_before_payment')}</p>
      <BillingSettings
        user={user}
        onSaved={(saved) => { setDetails(saved); setEditing(false) }}
      />
    </div>
  )
}

export default CheckoutBillingDetails
