import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getAppServices } from '../core/bootstrap/appBootstrap';
import {
  FOUNDER_OFFER,
  PRICING_PLANS,
  getPlanPrice,
  isFounderOfferActive,
  isFounderPriceId,
  localizePlan,
} from '../modules/billing/pricing.config';
import { useI18n, tt } from '../i18n';
import BillingSettings from './BillingSettings';
import CheckoutBillingDetails from './CheckoutBillingDetails';
import BillingHistory from './BillingHistory';
import './SubscriptionSection.css';
import { trackEvent } from '../services/analytics'

const {
  billing: billingService,
} = getAppServices()

function formatDate(value) {
  if (!(value instanceof Date)) return '—'
  return new Intl.DateTimeFormat('ro-RO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(value)
}

function formatAmount(amountMinor, currency = 'ron') {
  if (amountMinor === null || amountMinor === undefined || Number.isNaN(Number(amountMinor))) return '—'
  const amount = Number(amountMinor) / 100
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: String(currency || 'ron').toUpperCase(),
    maximumFractionDigits: 2,
  }).format(amount)
}

function mapStatusLabel(status) {
  const normalized = String(status || '').toLowerCase()
  if (['paid', 'complete', 'succeeded', 'active', 'trialing'].includes(normalized)) return tt('sub.activ')
  if (normalized === 'no_payment_required') return tt('sub.cupon_100_0_lei')
  if (['canceled', 'cancelled'].includes(normalized)) return tt('sub.anulat')
  if (['failed', 'error'].includes(normalized)) return tt('sub.eroare')
  if (['open', 'pending', 'unpaid'].includes(normalized)) return tt('sub.in_asteptare')
  return normalized ? normalized : '—'
}

function statusClass(status) {
  const normalized = String(status || '').toLowerCase()
  if (['paid', 'complete', 'succeeded', 'active', 'trialing', 'no_payment_required'].includes(normalized)) return 'is-success'
  if (['failed', 'error', 'canceled', 'cancelled'].includes(normalized)) return 'is-danger'
  return 'is-muted'
}

// The name shown to photographers ("Start"), not the internal one ("Esential").
function planName(internalName, lang) {
  const wanted = String(internalName || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const plan = PRICING_PLANS.find((item) => String(item.internalPlan || item.key).toLowerCase() === wanted)
  return plan ? localizePlan(plan, lang).name : internalName
}

const DASH_PLANS = PRICING_PLANS.map((plan) => ({
  ...plan,
  id: plan.key,
  highlight: plan.featured,
}))

const SubscriptionSection = ({ user, userPlan: userPlanProp, storageLimit, mode = 'full', initialBillingCycle = 'monthly', initialPlanKey = '' }) => {
  const [loadingPlan, setLoadingPlan] = useState(null);
  const [openingPortal, setOpeningPortal] = useState(false)
  const [activatingAddon, setActivatingAddon] = useState(false)
  const [deactivatingAddon, setDeactivatingAddon] = useState(false)
  const [billingData, setBillingData] = useState(null)
  const [billingLoading, setBillingLoading] = useState(false)
  const [billingError, setBillingError] = useState('')
  const [billingCycle, setBillingCycle] = useState(initialBillingCycle === 'yearly' ? 'yearly' : 'monthly')
  const [termsAccepted, setTermsAccepted] = useState(false)
  // No payment without the billing details the invoice needs.
  const [billingReady, setBillingReady] = useState(false)
  // Plan change on an active Start / Pro / Studio subscription:
  // { planId, preview, loading, applying, error, done }
  const [planChange, setPlanChange] = useState(null)
  // Step 1: pick a plan. Step 2: accept the terms and continue to payment.
  const { t, lang, currency } = useI18n()
  const [selectedCheckoutId, setSelectedCheckoutId] = useState(() => {
    const requestedKey = String(initialPlanKey || '').trim().toLowerCase()
    // Links from before January 2027 may still ask for the old Unlimited plan.
    const planKey = requestedKey === 'nelimitat' ? 'pro' : requestedKey
    if (!DASH_PLANS.some((plan) => plan.id === planKey && plan.id !== 'free')) return null
    return `${planKey}_${initialBillingCycle === 'yearly' ? 'yearly' : 'monthly'}`
  })

  // Switching Lunar/Anual after picking a plan must also switch what gets paid.
  useEffect(() => {
    setSelectedCheckoutId((prev) => (prev ? prev.replace(/_(monthly|yearly)$/, `_${billingCycle}`) : prev))
  }, [billingCycle])

  // Coming from a "choose plan" button elsewhere: bring the confirm step into view.
  useEffect(() => {
    if (!selectedCheckoutId) return undefined
    const timer = setTimeout(() => {
      document.getElementById('sub-confirm-step')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 400)
    return () => clearTimeout(timer)
    // Only on first render, for the plan passed in the link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const founderOfferActive = isFounderOfferActive()
  const normalizedRawPlan = String(userPlanProp ?? user?.plan ?? 'Free')
  const userPlan = normalizedRawPlan === 'Unlimited' ? 'Studio' : normalizedRawPlan
  const showPlans = mode === 'full' || mode === 'plansOnly'
  const showBilling = mode === 'full' || mode === 'billingOnly'

  const loadBillingOverview = useCallback(async () => {
    if (!user?.uid) return
    setBillingLoading(true)
    setBillingError('')
    try {
      const overview = await billingService.getBillingOverview(user.uid)
      setBillingData(overview)
    } catch (err) {
      console.error('Eroare billing overview:', err)
      setBillingError(tt('sub.nu_pot_incarca_istoricul_de'))
    } finally {
      setBillingLoading(false)
    }
  }, [user?.uid])

  useEffect(() => {
    loadBillingOverview()
  }, [loadBillingOverview, userPlan])

  const handleCheckout = async (planId) => {
    if (planId === 'free') return;
    setLoadingPlan(planId);
    const uiFallbackTimeout = setTimeout(() => {
      setLoadingPlan(null)
      alert(t('plans.checkoutSlow'))
    }, 22000)

    try {
      const url = await billingService.startCheckout({
        uid: user.uid,
        planId,
        successUrl: window.location.origin + '/dashboard?payment=success',
        cancelUrl: window.location.origin + '/dashboard?payment=cancel',
        termsAccepted,
        currency,
      });

      if (url) {
        trackEvent('begin_checkout', {
          currency,
          plan_id: String(planId).replace(/_(monthly|yearly)$/, ''),
          billing_cycle: String(planId).endsWith('_yearly') ? 'yearly' : 'monthly',
        })
        window.location.assign(url);
      } else {
        setLoadingPlan(null);
      }
    } catch (err) {
      console.error("Eroare checkout:", err);
      setLoadingPlan(null);
      const raw = String(err?.message || '').trim()
      const details = raw ? `\n${t('plans.details')}: ${raw}` : ''
      alert(`${t('plans.checkoutFailed')}${details}`)
    } finally {
      clearTimeout(uiFallbackTimeout)
    }
  };

  const payments = billingData?.payments || []
  const activeSubscription = billingData?.activeSubscription || null
  const activeAddonSubscription = billingData?.activeAddonSubscription || null
  const addonSubscriptionId = activeAddonSubscription?.id || billingData?.addonSubscriptionId || null
  const addonActive = Boolean(billingData?.addonActive)
  const effectiveStorageLimit = Number.isFinite(Number(billingData?.effectiveStorageLimit))
    ? Number(billingData.effectiveStorageLimit)
    : Number(storageLimit || 0)
  const overridePlan = billingData?.overridePlan || null
  const hasManualOverride = Boolean(overridePlan)
  const canCancelAtPeriodEnd = Boolean(
    activeSubscription &&
      ['active', 'trialing'].includes(String(activeSubscription.status || '').toLowerCase()) &&
      !activeSubscription.cancelAtPeriodEnd
  )
  const hasActiveSubscription = Boolean(activeSubscription)
  const activeSubscriptionHasFounderPrice = isFounderPriceId(activeSubscription?.priceId)
  const portalConfiguration = activeSubscriptionHasFounderPrice
    ? String(import.meta.env.VITE_STRIPE_PORTAL_CONFIGURATION_FOUNDER || '').trim()
    : String(import.meta.env.VITE_STRIPE_PORTAL_CONFIGURATION_STANDARD || '').trim()

  // Start / Pro / Studio subscriptions change plan right here; older ones use the Stripe portal.
  const canChangePlanInMina = Boolean(activeSubscription?.catalog && activeSubscription?.planId)
  const currentPlanId = canChangePlanInMina ? activeSubscription.planId : ''
  const pendingPlanChange = billingData?.pendingPlanChange || null

  const planChangeLabel = (planId) => {
    const [key, cycle] = String(planId || '').split('_')
    const base = DASH_PLANS.find((plan) => plan.id === key)
    const name = base ? localizePlan(base, lang).name : key
    return `${name} (${cycle === 'yearly' ? t('pricing.yearly') : t('pricing.monthly')})`
  }
  const formatPlanDate = (seconds) => (seconds
    ? new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(seconds * 1000))
    : '—')

  const openPlanChange = async (planId) => {
    setPlanChange({ planId, loading: true })
    requestAnimationFrame(() => {
      document.getElementById('sub-change-step')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    try {
      const preview = await billingService.changePlan({ planId, preview: true })
      setPlanChange({ planId, preview })
    } catch (err) {
      setPlanChange({ planId, error: String(err?.message || t('plans.change_failed')) })
    }
  }

  const confirmPlanChange = async (planId = planChange?.planId) => {
    if (!planId) return
    setPlanChange((prev) => ({ ...(prev || { planId }), applying: true, error: '' }))
    try {
      const result = await billingService.changePlan({ planId })
      setPlanChange({ planId, preview: result, done: true })
      await loadBillingOverview()
    } catch (err) {
      setPlanChange((prev) => ({ ...(prev || { planId }), applying: false, error: String(err?.message || t('plans.change_failed')) }))
    }
  }

  const handleOpenPortal = async () => {
    setOpeningPortal(true)
    try {
      const portalUrl = await billingService.createPortalLink({
        returnUrl: `${window.location.origin}/dashboard?tab=abonament&billing=updated`,
        configuration: portalConfiguration,
      })
      window.location.assign(portalUrl)
    } catch (err) {
      console.error('Eroare portal Stripe:', err)
      alert(tt('sub.nu_pot_deschide_portalul_stripe_2', { v0: String(err?.message || 'necunoscut') }))
      setOpeningPortal(false)
    }
  }

  const handleCancelAtPeriodEnd = async () => {
    if (!activeSubscription) return
    if (activeSubscription.cancelAtPeriodEnd) {
      alert(tt('sub.abonamentul_este_deja_programat_pentru'))
      return
    }

    const returnUrl = `${window.location.origin}/dashboard?tab=abonament&billing=updated`
    const flowData = activeSubscription?.id
      ? {
          type: 'subscription_cancel',
          subscription_cancel: {
            subscription: activeSubscription.id,
          },
          after_completion: {
            type: 'redirect',
            redirect: {
              return_url: returnUrl,
            },
          },
        }
      : null

    setOpeningPortal(true)
    try {
      let portalUrl = ''
      try {
        portalUrl = await billingService.createPortalLink({
          returnUrl,
          flowData,
          configuration: portalConfiguration,
        })
      } catch {
        portalUrl = await billingService.createPortalLink({ returnUrl, configuration: portalConfiguration })
      }
      window.location.assign(portalUrl)
    } catch (err) {
      console.error('Eroare portal Stripe:', err)
      alert(tt('sub.nu_pot_deschide_portalul_stripe_2', { v0: String(err?.message || 'necunoscut') }))
      setOpeningPortal(false)
    }
  }

  const handleActivateAddon = async () => {
    if (!user?.uid || userPlan !== 'Studio' || addonActive) return

    setActivatingAddon(true)
    try {
      const url = await billingService.startAddonCheckout({
        uid: user.uid,
        successUrl: window.location.origin + '/dashboard?tab=abonament&addon=success',
        cancelUrl: window.location.origin + '/dashboard?tab=abonament&addon=cancel',
      })

      if (url) {
        window.location.assign(url)
      } else {
        setActivatingAddon(false)
      }
    } catch (err) {
      console.error('Eroare activare add-on:', err)
      alert(tt('sub.nu_s_a_putut_initia') + String(err?.message || 'necunoscut'))
      setActivatingAddon(false)
    }
  }

  const handleDeactivateAddon = async () => {
    if (!addonActive) return

    const returnUrl = window.location.origin + '/dashboard?tab=abonament&addon=updated'
    const flowData = addonSubscriptionId
      ? {
          type: 'subscription_cancel',
          subscription_cancel: {
            subscription: addonSubscriptionId,
          },
          after_completion: {
            type: 'redirect',
            redirect: {
              return_url: returnUrl,
            },
          },
        }
      : null

    setDeactivatingAddon(true)
    try {
      let portalUrl = ''
      try {
        portalUrl = await billingService.createPortalLink({
          returnUrl,
          flowData,
          configuration: portalConfiguration,
        })
      } catch {
        portalUrl = await billingService.createPortalLink({ returnUrl, configuration: portalConfiguration })
      }

      window.location.assign(portalUrl)
    } catch (err) {
      console.error('Eroare dezactivare add-on:', err)
      alert(tt('sub.nu_pot_deschide_portalul_stripe') + String(err?.message || 'necunoscut'))
      setDeactivatingAddon(false)
    }
  }

  return (
    <div className="sub-wrapper">
      {showPlans && (
        <>
          <div className="sub-header">
            <h2 className="sub-display-title">
              {t('plans.title1')}<span className="sub-display-title-accent">{t('plans.title2')}</span>.
            </h2>
            <p className="sub-display-sub">{t('plans.sub')}</p>

            {activeSubscriptionHasFounderPrice ? (
              <div className="sub-founder-offer is-active">
                <strong>{tt('sub.pret_fondator_activ')}</strong>
                <span>{tt('sub.il_pastrezi_cat_timp_abonamentul')}</span>
              </div>
            ) : founderOfferActive && !hasActiveSubscription ? (
              <div className="sub-founder-offer">
                <strong>Activează până la {FOUNDER_OFFER.endsAtLabel}</strong>
                <span>{tt('sub.alege_un_plan_platit_si')}</span>
              </div>
            ) : null}

            <div className="sub-billing-toggle">
              <button
                className={`sub-billing-opt${billingCycle === 'monthly' ? ' sub-billing-opt-active' : ''}`}
                onClick={() => setBillingCycle('monthly')}
              >
                {t('pricing.monthly')}
              </button>
              <button
                className={`sub-billing-opt${billingCycle === 'yearly' ? ' sub-billing-opt-active' : ''}`}
                onClick={() => setBillingCycle('yearly')}
              >
                {t('pricing.yearly')}
                <span className="sub-billing-save">{t('pricing.save')}</span>
              </button>
            </div>
          </div>

          <div className="sub-pricing-grid sub-pricing-grid-5 sub-pricing-grid-4">
            {DASH_PLANS.map((basePlan) => {
              const plan = { ...localizePlan(basePlan, lang), id: basePlan.id, highlight: basePlan.highlight }
              const isCurrent = canChangePlanInMina
                ? currentPlanId === `${plan.id}_${billingCycle}`
                : userPlan.toLowerCase() === String(plan.internalPlan || plan.id).toLowerCase()
              const price = getPlanPrice(plan, billingCycle, {
                founderEligible: hasActiveSubscription ? activeSubscriptionHasFounderPrice : undefined,
                currency,
              })
              const isFreePlan = plan.id === 'free'
              const checkoutId = price.planId
              const isDisabled = isCurrent || Boolean(loadingPlan) || isFreePlan || openingPortal
              const isSelected = Boolean(checkoutId) && selectedCheckoutId === checkoutId

              return (
                <div
                  key={plan.id}
                  className={[
                    'sub-plan-card',
                    `sub-plan-card--${plan.id}`,
                    plan.highlight ? 'pro-featured' : '',
                    isCurrent ? 'is-current-plan' : '',
                    isSelected ? 'is-selected-plan' : '',
                  ].filter(Boolean).join(' ')}
                >
                  {plan.highlight && !isCurrent && (
                    <div className="sub-plan-badge">{t('pricing.recommended')}</div>
                  )}
                  {isCurrent && (
                    <div className="sub-plan-badge sub-plan-badge-current">{t('plans.active')}</div>
                  )}

                  <h3 className="sub-plan-name">{plan.name}</h3>
                  <p className="sub-plan-storage-tag">{plan.storageLabel || t('pricing.storageSuffix', { storage: plan.storage })}</p>

                  {price.founderActive && <p className="sub-plan-founder-label">{tt('sub.pret_fondator')}</p>}
                  <div className="sub-plan-price">
                    {price.display}
                    {!isFreePlan && billingCycle === 'monthly' && (
                      <span className="sub-period">{t('pricing.perMonth')}</span>
                    )}
                    {!isFreePlan && billingCycle === 'yearly' && (
                      <span className="sub-period">{t('pricing.perYear')}</span>
                    )}
                  </div>
                  {billingCycle === 'yearly' && price.equiv && (
                    <p className="sub-plan-equiv">{price.equiv}</p>
                  )}
                  {price.standardDisplay && (
                    <p className="sub-plan-standard-price">
                      {tt('sub.standard_price')}: {price.standardDisplay}{billingCycle === 'yearly' ? tt('pricing.perYear') : tt('pricing.perMonth')}
                    </p>
                  )}

                  <ul className="sub-plan-features">
                    {plan.features.map((f) => <li key={f}>{f}</li>)}
                    {plan.lockedFeatures.map((f) => (
                      <li key={f} className="sub-feature-muted">{f}</li>
                    ))}
                  </ul>

                  {isFreePlan ? (
                    isCurrent && <p className="sub-free-label">{tt('sub.plan_activ')}</p>
                  ) : (
                    <button
                      className={`sub-plan-btn ${plan.highlight ? 'btn-gold-filled' : 'btn-outline'}`}
                      onClick={() => {
                        if (!checkoutId) return
                        if (canChangePlanInMina) { openPlanChange(checkoutId); return }
                        if (hasActiveSubscription) { handleOpenPortal(); return }
                        setSelectedCheckoutId(checkoutId)
                        requestAnimationFrame(() => {
                          document.getElementById('sub-confirm-step')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                        })
                      }}
                      disabled={isDisabled}
                    >
                      {loadingPlan === checkoutId
                        ? t('plans.loading')
                        : openingPortal
                          ? t('plans.openingPortal')
                          : isCurrent
                            ? t('plans.yourPlan')
                            : canChangePlanInMina
                              ? t('plans.switchTo')
                              : hasActiveSubscription
                              ? t('plans.manage')
                              : isSelected
                                ? t('plans.picked')
                                : plan.cta}
                    </button>
                  )}

                  {/* The add-on is no longer sold; only an account that still has it sees it. */}
                  {plan.id === 'studio' && addonActive && (
                    <div className={`sub-addon-card ${addonActive ? 'is-active' : ''}`}>
                      <div className="sub-addon-head">
                        <h4>Storage Add-on 500 GB</h4>
                        <span>{addonActive ? tt('sub.activ') : tt('sub.addon_price')}</span>
                      </div>
                      {addonActive ? (
                        <p className="sub-addon-text">{tt('sub.add_on_activ_2_5')}</p>
                      ) : (
                        <p className="sub-addon-text">{tt('sub.extinzi_instant_planul_studio_de')}</p>
                      )}
                      {isCurrent ? (
                        addonActive ? (
                          <button
                            type="button"
                            className="sub-addon-btn sub-addon-btn-outline"
                            onClick={handleDeactivateAddon}
                            disabled={deactivatingAddon || activatingAddon || openingPortal}
                          >
                            {deactivatingAddon ? tt('sub.se_deschide_portalul_stripe') : tt('sub.dezactiveaza')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="sub-addon-btn sub-addon-btn-solid"
                            onClick={handleActivateAddon}
                            disabled={activatingAddon || deactivatingAddon || Boolean(loadingPlan)}
                          >
                            {activatingAddon ? tt('sub.se_incarca') : tt('sub.activeaza')}
                          </button>
                        )
                      ) : (
                        <p className="sub-muted">{tt('sub.disponibil_doar_pentru_conturile_cu')}</p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          {canChangePlanInMina && pendingPlanChange && !planChange && (
            <div className="sub-confirm-step sub-change-pending">
              <p className="sub-confirm-title">
                {t('plans.change_pending', {
                  plan: planChangeLabel(pendingPlanChange.planId),
                  date: formatPlanDate(Math.floor(pendingPlanChange.effectiveAt / 1000)),
                })}
              </p>
              <div className="sub-confirm-actions">
                <button type="button" className="sub-confirm-cancel" onClick={() => confirmPlanChange(currentPlanId)}>
                  {t('plans.change_keep', { plan: planChangeLabel(currentPlanId) })}
                </button>
              </div>
            </div>
          )}
          {canChangePlanInMina && planChange && (() => {
            const preview = planChange.preview
            const per = preview?.target?.cycle === 'yearly' ? t('pricing.perYear') : t('pricing.perMonth')
            const vars = preview ? {
              from: planChangeLabel(`${preview.current.planKey}_${preview.current.cycle}`),
              to: planChangeLabel(planChange.planId),
              now: formatAmount(preview.amountDue, preview.currency),
              then: `${formatAmount(preview.newAmount, preview.currency)}${per}`,
              date: formatPlanDate(preview.effectiveAt),
            } : {}
            return (
              <div className="sub-confirm-step" id="sub-change-step">
                {planChange.loading && <p className="sub-confirm-title">{t('plans.change_calculating')}</p>}
                {planChange.error && <p className="sub-confirm-title sub-change-error">{planChange.error}</p>}
                {preview && !planChange.done && preview.direction === 'upgrade' && (
                  <>
                    <p className="sub-confirm-title">{t('plans.change_upgrade_title', vars)}</p>
                    <p className="sub-change-text">{t('plans.change_upgrade_text', vars)}</p>
                    <CheckoutBillingDetails user={user} onReadyChange={setBillingReady} />
                  </>
                )}
                {preview && !planChange.done && preview.direction === 'downgrade' && (
                  <>
                    <p className="sub-confirm-title">{t('plans.change_downgrade_title', vars)}</p>
                    <p className="sub-change-text">{t('plans.change_downgrade_text', vars)}</p>
                  </>
                )}
                {preview && planChange.done && (
                  <p className="sub-confirm-title">
                    {preview.direction === 'upgrade'
                      ? t('plans.change_done_upgrade', vars)
                      : preview.direction === 'downgrade'
                        ? t('plans.change_done_downgrade', vars)
                        : t('plans.change_done_same')}
                  </p>
                )}
                <div className="sub-confirm-actions">
                  <button type="button" className="sub-confirm-cancel" onClick={() => setPlanChange(null)} disabled={planChange.applying}>
                    {planChange.done ? t('plans.change_close') : t('plans.change_cancel')}
                  </button>
                  {preview && !planChange.done && preview.direction !== 'same' && (
                    <button
                      type="button"
                      className="sub-confirm-pay"
                      disabled={planChange.applying || (preview.direction === 'upgrade' && !billingReady)}
                      onClick={() => confirmPlanChange()}
                    >
                      {planChange.applying
                        ? t('plans.change_applying')
                        : preview.direction === 'upgrade'
                          ? t('plans.change_confirm_pay', vars)
                          : t('plans.change_confirm')}
                    </button>
                  )}
                </div>
              </div>
            )
          })()}
          {!hasActiveSubscription && selectedCheckoutId && (() => {
            const selectedBase = DASH_PLANS.find((plan) => selectedCheckoutId.startsWith(`${plan.id}_`))
            const selectedPlan = selectedBase ? localizePlan(selectedBase, lang) : null
            const selectedPrice = selectedPlan ? getPlanPrice(selectedPlan, billingCycle, { currency }) : null
            return (
              <div className="sub-confirm-step" id="sub-confirm-step">
                <p className="sub-confirm-title">
                  {t('plans.youChose')} <strong>{selectedPlan?.name || t('plans.thePlan')}</strong>
                  {selectedPrice ? ` · ${selectedPrice.display}${billingCycle === 'yearly' ? t('pricing.perYear') : t('pricing.perMonth')}` : ''}
                </p>
                <CheckoutBillingDetails user={user} onReadyChange={setBillingReady} />
                <label className="sub-legal-consent">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(event) => setTermsAccepted(event.target.checked)}
                  />
                  <span>
                    {t('plans.consentPrefix')} <Link to="/termeni">{t('plans.consentTerms')}</Link> {t('plans.consentAnd')} <Link to="/refund">{t('plans.consentRefund')}</Link> {t('plans.consentSuffix')}
                  </span>
                </label>
                <div className="sub-confirm-actions">
                  <button type="button" className="sub-confirm-cancel" onClick={() => setSelectedCheckoutId(null)}>
                    {t('plans.otherPlan')}
                  </button>
                  <button
                    type="button"
                    className="sub-confirm-pay"
                    disabled={!termsAccepted || !billingReady || Boolean(loadingPlan)}
                    onClick={() => handleCheckout(selectedCheckoutId)}
                  >
                    {loadingPlan === selectedCheckoutId ? t('plans.openingPay') : t('plans.continue')}
                  </button>
                </div>
              </div>
            )
          })()}
          {founderOfferActive && !hasActiveSubscription && (
            <p className="sub-founder-terms">
              Oferta se aplică abonamentelor plătite activate până la {FOUNDER_OFFER.endsAtLabel}, inclusiv. Dacă abonamentul este anulat sau expiră, oferta se pierde. <Link to="/termeni">{tt('sub.vezi_conditiile_complete')}</Link>.
            </p>
          )}
        </>
      )}

      {showBilling && (
        <>
          <div className="sub-billing-grid">
        <div className="sub-billing-card">
          <div className="sub-billing-head">
            <h3>{tt('sub.detalii_cont')}</h3>
            <button
              type="button"
              className="sub-refresh-btn"
              onClick={loadBillingOverview}
              disabled={billingLoading}
            >
              {billingLoading ? tt('sub.se_incarca') : tt('sub.actualizeaza')}
            </button>
          </div>

          {billingError && <p className="sub-billing-error">{billingError}</p>}

          <div className="sub-kv">
            <div className="sub-kv-row">
              <span>{tt('sub.plan_curent')}</span>
              <strong>{planName(userPlan, lang)}</strong>
            </div>
            <div className="sub-kv-row">
              <span>{tt('sub.limita_stocare')}</span>
              <strong>{`${effectiveStorageLimit} GB`}</strong>
            </div>
            <div className="sub-kv-row">
              <span>{tt('sub.email_cont')}</span>
              <strong>{user?.email || '—'}</strong>
            </div>
            <div className="sub-kv-row">
              <span>{tt('sub.status_abonament')}</span>
              <strong>{activeSubscription ? mapStatusLabel(activeSubscription.status) : tt('sub.fara_abonament_activ')}</strong>
            </div>
            <div className="sub-kv-row">
              <span>{tt('sub.urmatoarea_reinnoire')}</span>
              <strong>{formatDate(activeSubscription?.currentPeriodEnd)}</strong>
            </div>
            <div className="sub-kv-row">
              <span>{tt('sub.sursa_plan')}</span>
              <strong>{hasManualOverride ? `Manual (${planName(overridePlan, lang)})` : tt('sub.stripe_automat')}</strong>
            </div>
            <div className="sub-kv-row">
              <span>{tt('sub.anulare_la_final_perioada')}</span>
              <strong>{activeSubscription?.cancelAtPeriodEnd ? tt('sub.da') : tt('sub.nu')}</strong>
            </div>
            <div className="sub-kv-row">
              <span>{tt('sub.addon_storage')}</span>
              <strong>{addonActive ? tt('sub.activ_500_gb') : tt('sub.inactive')}</strong>
            </div>
          </div>

          <div style={{ marginTop: '16px', fontSize: '13px', color: '#6f6a63' }}>
            <Link to="/termeni" style={{ color: '#6f6a63', textDecoration: 'underline' }}>{tt('sub.termeni')}</Link>
            {' · '}
            <Link to="/confidentialitate" style={{ color: '#6f6a63', textDecoration: 'underline' }}>{tt('sub.confidentialitate')}</Link>
            {' · '}
            <Link to="/refund" style={{ color: '#6f6a63', textDecoration: 'underline' }}>Refund</Link>
          </div>

          {activeSubscription && (
            <div className="sub-billing-actions">
              <button
                type="button"
                className="sub-danger-btn"
                onClick={handleCancelAtPeriodEnd}
                disabled={!canCancelAtPeriodEnd || openingPortal}
              >
                {openingPortal
                  ? tt('sub.se_deschide_portalul_stripe')
                  : activeSubscription?.cancelAtPeriodEnd
                    ? tt('sub.anulare_programata')
                    : tt('sub.anuleaza_la_finalul_perioadei')}
              </button>
              <p className="sub-muted">
                {tt('sub.anularea_este_gestionata_prin_stripe')}
              </p>
            </div>
          )}
        </div>

        <div className="sub-billing-card">
          <div className="sub-billing-head">
            <h3>{tt('sub.plati_efectuate')}</h3>
            <span className="sub-muted">{payments.length} {tt('sub.records')}</span>
          </div>

          {billingLoading && payments.length === 0 ? (
            <p className="sub-muted">{tt('sub.se_incarca_istoricul')}</p>
          ) : payments.length === 0 ? (
            <p className="sub-muted">{tt('sub.inca_nu_exista_plati_confirmate')}</p>
          ) : (
            <div className="sub-payments-list">
              {payments.map((item) => (
                <div key={item.id} className="sub-payment-row">
                  <div className="sub-payment-left">
                    <div className="sub-payment-date">{formatDate(item.createdAt)}</div>
                    <div className="sub-payment-plan">{item.plan || tt('sub.plan_necunoscut')}</div>
                  </div>
                  <div className="sub-payment-right">
                    <div className="sub-payment-amount">{formatAmount(item.amountTotal, item.currency)}</div>
                    <span className={`sub-payment-status ${statusClass(item.status)}`}>
                      {mapStatusLabel(item.status)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

          <BillingSettings user={user} />
          <BillingHistory user={user} />
        </>
      )}
    </div>
  );
};

export default SubscriptionSection;
