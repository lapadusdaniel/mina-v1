import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { openCookieSettings } from '../services/analytics'
import {
  FOUNDER_OFFER,
  PRICING_PLANS,
  getPlanPrice,
  isFounderOfferActive,
  localizePlan,
} from '../modules/billing/pricing.config'
import { useI18n, setLanguage } from '../i18n'
import './LandingPage.css'
import './LandingPageLight.css'

const sitesService = getAppServices().sites

const PRIMARY_PRICING_PLANS = PRICING_PLANS.filter(({ key }) => ['free', 'start', 'nelimitat'].includes(key))
const VOLUME_PRICING_PLANS = PRICING_PLANS.filter(({ key }) => ['pro', 'studio'].includes(key))

function LandingPage({ user }) {
  const navigate = useNavigate()
  const { t, lang, currency } = useI18n()
  // Logged-in visitors skip registration (it would bounce them to the gallery list
  // and lose the plan) and land on the plan's confirm step in the dashboard.
  const planLink = (planKey) => (user
    ? `/dashboard?tab=abonament&plan=${planKey}&cycle=${billingCycle}`
    : `/register?plan=${planKey}&cycle=${billingCycle}`)
  const [searchParams] = useSearchParams()
  const galerieSlug = searchParams.get('galerie')
  const [contactForm, setContactForm] = useState({ nume: '', email: '', mesaj: '', websiteConfirm: '' })
  const [contactSending, setContactSending] = useState(false)
  const [contactFeedback, setContactFeedback] = useState('')
  const [billingCycle, setBillingCycle] = useState('monthly')
  const founderOfferActive = isFounderOfferActive()

  useEffect(() => {
    document.title = t('meta.title')
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description'))
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', `${window.location.origin}/`)
  }, [t])

  useEffect(() => {
    if (galerieSlug) navigate(`/${galerieSlug}`, { replace: true })
  }, [galerieSlug, navigate])

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible')
          }
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    )
    document.querySelectorAll('.fl-reveal').forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])

  if (galerieSlug) return <div style={{ textAlign: 'center', padding: '100px' }}>{t('common.loading')}</div>

  const handleContactSubmit = async (e) => {
    e.preventDefault()
    if (contactSending) return

    const nume = String(contactForm.nume || '').trim()
    const email = String(contactForm.email || '').trim().toLowerCase()
    const mesaj = String(contactForm.mesaj || '').trim()

    if (!nume || !email || !mesaj) {
      setContactFeedback(t('contact.error'))
      return
    }

    setContactSending(true)
    setContactFeedback('')

    try {
      await sitesService.submitContactMessage({
        name: nume,
        email,
        message: mesaj,
        websiteConfirm: contactForm.websiteConfirm,
      })

      setContactForm({ nume: '', email: '', mesaj: '', websiteConfirm: '' })
      setContactFeedback(t('contact.sent'))
    } catch (err) {
      console.error('Landing contact submit failed', err)
      setContactFeedback(t('contact.error'))
    } finally {
      setContactSending(false)
    }
  }

  return (
    <div className="fl">

      {/* ── HEADER ── */}
      <header className="fl-header">
        <button className="fl-logo" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <span style={{
  fontFamily: "'Cormorant Garamond', Georgia, serif",
  fontWeight: 300,
  fontSize: '2.2rem',
  letterSpacing: '0.15em',
  color: '#1d1d1f',
  fontStyle: 'normal',
  textDecoration: 'none'
}}>MINA</span>
        </button>
        <nav className="fl-nav">
          <a href="#features">{t('nav.features')}</a>
          <a href="#preturi">{t('nav.pricing')}</a>
          <a href="#contact">{t('nav.contact')}</a>
        </nav>
        <div className="fl-header-actions">
          <button
            type="button"
            className="fl-btn-link fl-lang-switch"
            aria-label={t('lang.switchAria')}
            onClick={() => setLanguage(lang === 'ro' ? 'en' : 'ro')}
          >
            {lang === 'ro' ? 'EN' : 'RO'}
          </button>
          {user ? (
            <button className="fl-btn-pill" onClick={() => navigate('/dashboard')}>{t('nav.dashboard')}</button>
          ) : (
            <>
              <button className="fl-btn-link" onClick={() => navigate('/login')}>{t('nav.login')}</button>
              <button className="fl-btn-pill" onClick={() => navigate('/register')}>{t('nav.register')}</button>
            </>
          )}
        </div>
      </header>

      <main>

        {/* ── HERO ── */}
        <section className="fl-hero">
          <p className="fl-hero-eyebrow">{t('hero.eyebrow')}</p>
          <h1 className="fl-hero-title">
            {t('hero.title1')}<br />
            <em>{t('hero.title2')}</em>
          </h1>
          <p className="fl-hero-sub">
            {t('hero.sub')}
          </p>
          <div className="fl-hero-actions">
            <button className="fl-btn-cta" onClick={() => navigate('/register')}>
              {t('hero.cta')}
            </button>
            <a className="fl-btn-text" href="#features">
              {t('hero.discover')}
            </a>
          </div>
          <div className="fl-hero-trust" aria-label={t('hero.trustAria')}>
            <span>{t('hero.trust1')}</span>
            <span>{t('hero.trust2')}</span>
            <span>{t('hero.trust3')}</span>
          </div>
        </section>

        {/* ── PRODUCT SHOWCASE ── */}
        <section className="fl-product-showcase">
          <figure className="fl-product-frame">
            <img
              src={lang === 'ro' ? '/landing/mina-product-showcase.jpg' : '/landing/mina-product-showcase-en.jpg'}
              alt={t('showcase.alt')}
              width="1536"
              height="1024"
              loading="eager"
              decoding="async"
            />
            <figcaption>
              <span>{t('showcase.cap1')}</span>
              <span>{t('showcase.cap2')}</span>
              <span>{t('showcase.cap3')}</span>
            </figcaption>
          </figure>

          <div className="fl-product-showcase-copy fl-reveal">
            <p className="fl-eyebrow">{t('showcase.eyebrow')}</p>
            <h2 className="fl-section-title">
              {t('showcase.title1')}<em>{t('showcase.title2')}</em>
            </h2>
            <p>
              {t('showcase.text')}
            </p>
          </div>
        </section>

        {/* ── HOW IT WORKS ── */}
        <section className="fl-how">
          <div className="fl-how-header fl-reveal">
            <p className="fl-eyebrow">{t('how.eyebrow')}</p>
            <h2 className="fl-section-title">
              {t('how.title1')}<br />
              <em>{t('how.title2')}</em>
            </h2>
          </div>
          <div className="fl-how-grid">
            <article className="fl-how-card fl-reveal">
              <span className="fl-how-number">01</span>
              <h3>{t('how.s1.title')}</h3>
              <p>{t('how.s1.text')}</p>
            </article>
            <article className="fl-how-card fl-reveal" style={{ transitionDelay: '0.1s' }}>
              <span className="fl-how-number">02</span>
              <h3>{t('how.s2.title')}</h3>
              <p>{t('how.s2.text')}</p>
            </article>
            <article className="fl-how-card fl-reveal" style={{ transitionDelay: '0.2s' }}>
              <span className="fl-how-number">03</span>
              <h3>{t('how.s3.title')}</h3>
              <p>{t('how.s3.text')}</p>
            </article>
          </div>
        </section>

        {/* ── FEATURES ── */}
        <section id="features" className="fl-features">
          <div className="fl-features-header fl-reveal">
            <p className="fl-eyebrow">{t('features.eyebrow')}</p>
            <h2 className="fl-section-title">
              {t('features.title1')}<br />
              <em>{t('features.title2')}</em>
            </h2>
          </div>
          <div className="fl-features-grid">
            <div className="fl-feature-card fl-reveal">
              <span className="fl-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m5 18 5-5 3 3 2-2 4 4"/></svg>
              </span>
              <h3 className="fl-feature-title">{t('features.f1.title')}</h3>
              <p className="fl-feature-desc">
                {t('features.f1.text')}
              </p>
            </div>
            <div className="fl-feature-card fl-reveal" style={{ transitionDelay: '0.1s' }}>
              <span className="fl-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none"><path d="M7 18h10a4 4 0 0 0 .7-7.94A6 6 0 0 0 6.26 8.7 4.5 4.5 0 0 0 7 18Z"/></svg>
              </span>
              <h3 className="fl-feature-title">{t('features.f2.title')}</h3>
              <p className="fl-feature-desc">
                {t('features.f2.text')}
              </p>
            </div>
            <div className="fl-feature-card fl-reveal" style={{ transitionDelay: '0.2s' }}>
              <span className="fl-feature-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v2"/></svg>
              </span>
              <h3 className="fl-feature-title">{t('features.f3.title')}</h3>
              <p className="fl-feature-desc">
                {t('features.f3.text')}
              </p>
            </div>
          </div>
        </section>

        {/* ── PRICING ── */}
        <section id="preturi" className="fl-pricing">
          <div className="fl-pricing-header fl-reveal">
            <p className="fl-eyebrow">{t('pricing.eyebrow')}</p>
            <h2 className="fl-section-title">
              {t('pricing.title1')}<em>{t('pricing.title2')}</em>
            </h2>
            <p className="fl-pricing-sub">{t('pricing.sub')}</p>

            {founderOfferActive && (
              <div className="fl-founder-offer">
                <strong>Preț Fondator, disponibil până la {FOUNDER_OFFER.endsAtLabel}</strong>
                <span>Îl păstrezi cât timp abonamentul rămâne activ.</span>
              </div>
            )}

            <div className="fl-billing-toggle">
              <button
                className={`fl-billing-option${billingCycle === 'monthly' ? ' fl-billing-option-active' : ''}`}
                onClick={() => setBillingCycle('monthly')}
              >
                {t('pricing.monthly')}
              </button>
              <button
                className={`fl-billing-option${billingCycle === 'yearly' ? ' fl-billing-option-active' : ''}`}
                onClick={() => setBillingCycle('yearly')}
              >
                {t('pricing.yearly')}
                <span className="fl-billing-save">{t('pricing.save')}</span>
              </button>
            </div>
            <p className="fl-pricing-includes">
              {t('pricing.includes')}
            </p>
          </div>

          <div className="fl-pricing-grid fl-pricing-grid-primary">
            {PRIMARY_PRICING_PLANS.map((basePlan, i) => {
              const plan = localizePlan(basePlan, lang)
              const price = getPlanPrice(plan, billingCycle, { currency })
              const delay = i * 0.07
              return (
                <div
                  key={plan.key}
                  className={`fl-plan fl-reveal${plan.featured ? ' fl-plan-featured' : ''}`}
                  style={{ transitionDelay: `${delay}s` }}
                >
                  {plan.featured && <span className="fl-plan-badge">{t('pricing.recommended')}</span>}
                  <h3 className="fl-plan-name">{plan.name}</h3>
                  <p className="fl-plan-storage">{plan.storageLabel || t('pricing.storageSuffix', { storage: plan.storage })}</p>
                  <div className="fl-plan-price">
                    <span className={`fl-plan-founder-label${plan.key === 'free' || !price.founderActive ? ' fl-plan-placeholder' : ''}`}>
                      {price.founderActive ? 'Preț Fondator' : t('pricing.standardPrice')}
                    </span>
                    <span className="fl-plan-price-amount">
                      {price.display}
                      {plan.key !== 'free' && billingCycle === 'monthly' && <span>{t('pricing.perMonth')}</span>}
                      {plan.key !== 'free' && billingCycle === 'yearly' && <span>{t('pricing.perYear')}</span>}
                    </span>
                    <div className="fl-plan-price-meta">
                      <p className={`fl-plan-price-equiv${billingCycle === 'yearly' && price.equiv ? '' : ' fl-plan-placeholder'}`}>
                        {billingCycle === 'yearly' && price.equiv ? price.equiv : t('pricing.equivPlaceholder')}
                      </p>
                      <p className={`fl-plan-price-standard${price.standardDisplay ? '' : ' fl-plan-placeholder'}`}>
                        {price.standardDisplay
                          ? `${t('sub.standard_price')}: ${price.standardDisplay}${billingCycle === 'yearly' ? t('pricing.perYear') : t('pricing.perMonth')}`
                          : t('pricing.standardPrice')}
                      </p>
                    </div>
                  </div>
                  <p className="fl-plan-summary">
                    {plan.key === 'free'
                      ? t('pricing.summaryFree')
                      : t('pricing.summaryPaid')}
                  </p>
                  <p className="fl-plan-desc">{plan.desc}</p>
                  <button
                    className={`fl-btn-plan ${plan.featured ? 'fl-btn-plan-gold' : 'fl-btn-plan-ghost'}`}
                    onClick={() => navigate(
                      plan.key === 'free'
                        ? '/register'
                        : planLink(plan.key)
                    )}
                  >
                    {plan.cta}
                  </button>
                </div>
              )
            })}
          </div>
          <p className="fl-pricing-includes">
            {t('pricing.footnote')}
          </p>
          {VOLUME_PRICING_PLANS.length > 0 && (
          <div className="fl-volume-plans fl-reveal">
            <div className="fl-volume-heading">
              <div>
                <p className="fl-volume-eyebrow">Pentru volum mare</p>
                <h3>Mai mult spațiu, aceleași funcții.</h3>
              </div>
              <p>Planurile Pro și Studio includ galerii nelimitate, parole și selecții.</p>
            </div>
            <div className="fl-volume-grid">
              {VOLUME_PRICING_PLANS.map((plan) => {
                const price = getPlanPrice(plan, billingCycle)
                return (
                  <article className="fl-volume-plan" key={plan.key}>
                    <div>
                      <span className="fl-volume-name">{plan.name}</span>
                      <strong>{plan.storage}</strong>
                    </div>
                    <div className="fl-volume-price">
                      <strong>{price.display}</strong>
                      <span>{billingCycle === 'yearly' ? t('pricing.perYear') : t('pricing.perMonth')}</span>
                      {billingCycle === 'yearly' && price.equiv && <small>{price.equiv}</small>}
                    </div>
                    <button
                      className="fl-btn-volume"
                      onClick={() => navigate(planLink(plan.key))}
                    >
                      Alege {plan.name}
                    </button>
                  </article>
                )
              })}
            </div>
          </div>
          )}
          {founderOfferActive && (
            <p className="fl-founder-terms">
              Oferta se aplică abonamentelor plătite activate până la {FOUNDER_OFFER.endsAtLabel}, inclusiv. Dacă abonamentul este anulat sau expiră, oferta se pierde. Prețul final este afișat înainte de plată. <Link to="/termeni">Detalii în Termeni</Link>.
            </p>
          )}
        </section>

        {/* ── FAQ ── */}
        <section className="fl-faq">
          <div className="fl-faq-header fl-reveal">
            <p className="fl-eyebrow">{t('faq.eyebrow')}</p>
            <h2 className="fl-section-title">{t('faq.title1')}<em>{t('faq.title2')}</em></h2>
          </div>
          <div className="fl-faq-list fl-reveal">
            <details>
              <summary>{t('faq.q1')}</summary>
              <p>{t('faq.a1')}</p>
            </details>
            <details>
              <summary>{t('faq.q2')}</summary>
              <p>{t('faq.a2')}</p>
            </details>
            <details>
              <summary>{t('faq.q3')}</summary>
              <p>{t('faq.a3')}</p>
            </details>
            <details>
              <summary>{t('faq.q4')}</summary>
              <p>{t('faq.a4')}</p>
            </details>
            <details>
              <summary>{t('faq.q5')}</summary>
              <p>{t('faq.a5')}</p>
            </details>
          </div>
        </section>

        {/* ── CTA FINAL ── */}
        <section className="fl-cta-final fl-reveal">
          <div className="fl-cta-final-inner">
            <h2 className="fl-section-title">
              {t('cta.title1')}<br />
              <em>{t('cta.title2')}</em>
            </h2>
            <p className="fl-cta-final-sub">{t('cta.sub')}</p>
            <button className="fl-btn-cta" onClick={() => navigate('/register')}>
              {t('hero.cta')}
            </button>
          </div>
        </section>

        {/* ── CONTACT ── */}
        <section id="contact" className="fl-contact">
          <div className="fl-contact-inner fl-reveal">
            <p className="fl-eyebrow" style={{ marginBottom: '16px' }}>{t('contact.eyebrow')}</p>
            <h2 className="fl-section-title" style={{ marginBottom: '16px' }}>
              {t('contact.title1')}<em>{t('contact.title2')}</em>
            </h2>
            <p className="fl-contact-sub">
              {t('contact.sub')}
            </p>
            <form className="fl-contact-form" onSubmit={handleContactSubmit}>
              <input
                type="text"
                name="website"
                value={contactForm.websiteConfirm}
                onChange={(e) => setContactForm((prev) => ({ ...prev, websiteConfirm: e.target.value }))}
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, opacity: 0 }}
              />
              <div className="fl-form-row">
                <input
                  className="fl-input"
                  type="text"
                  placeholder={t('contact.name')}
                  value={contactForm.nume}
                  onChange={(e) => setContactForm((prev) => ({ ...prev, nume: e.target.value }))}
                  required
                />
                <input
                  className="fl-input"
                  type="email"
                  placeholder="Email"
                  value={contactForm.email}
                  onChange={(e) => setContactForm((prev) => ({ ...prev, email: e.target.value }))}
                  required
                />
              </div>
              <textarea
                className="fl-input"
                placeholder={t('contact.message')}
                rows="5"
                value={contactForm.mesaj}
                onChange={(e) => setContactForm((prev) => ({ ...prev, mesaj: e.target.value }))}
                required
              />
              <button type="submit" className="fl-btn-send" disabled={contactSending}>
                {contactSending ? t('contact.sending') : t('contact.send')}
              </button>
              {contactFeedback && (
                <p className="fl-contact-feedback">{contactFeedback}</p>
              )}
            </form>
          </div>
        </section>

      </main>

      {/* ── FOOTER ── */}
      <footer className="fl-footer">
        <div className="fl-footer-top">
          <div>
            <div className="fl-footer-logo"><span style={{
  fontFamily: "'Cormorant Garamond', Georgia, serif",
  fontWeight: 300,
  fontSize: '2.2rem',
  letterSpacing: '0.15em',
  color: '#1d1d1f',
  fontStyle: 'normal',
  textDecoration: 'none'
}}>MINA</span></div>
            <p className="fl-footer-tagline">
              {t('footer.tagline1')}<br />
              {t('footer.tagline2')}
            </p>
          </div>
          <div className="fl-footer-col">
            <h4>{t('footer.product')}</h4>
            <a href="#features">{t('nav.features')}</a>
            <a href="#preturi">{t('nav.pricing')}</a>
          </div>
          <div className="fl-footer-col">
            <h4>{t('footer.company')}</h4>
            <a href="#contact">{t('nav.contact')}</a>
          </div>
          <div className="fl-footer-col">
            <h4>{t('footer.legal')}</h4>
            <div className="fl-footer-legal-links">
              <Link to="/termeni">{t('footer.terms')}</Link>
              <span>·</span>
              <Link to="/confidentialitate">{t('footer.privacy')}</Link>
              <span>·</span>
              <Link to="/refund">{t('footer.refund')}</Link>
              <span>·</span>
              <button type="button" className="fl-footer-cookie-btn" onClick={openCookieSettings}>{t('footer.cookies')}</button>
              <span>·</span>
              <a href="https://anpc.ro/ce-este-sal/" target="_blank" rel="noopener noreferrer">ANPC — SAL</a>
            </div>
          </div>
        </div>
        <div className="fl-footer-bottom">
          <span className="fl-footer-copy">© 2026 Mina · LAPADUS S.R.L. · CUI 41893743 · J2019001739017</span>
          <span className="fl-footer-made">{t('footer.made')}</span>
        </div>
      </footer>

    </div>
  )
}

export default LandingPage
