import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import './LegalPage.css'
import { openCookieSettings } from '../services/analytics'
import { useI18n, setLanguage } from '../i18n'

export default function LegalPage({ title, updatedAt, children }) {
  const { t, lang } = useI18n()
  useEffect(() => {
    const pageTitle = `${title} — Mina`
    const description = t('legal.meta_description', { title })
    document.title = pageTitle
    document.querySelector('meta[name="description"]')?.setAttribute('content', description)
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', `${window.location.origin}${window.location.pathname}`)
    return () => {
      document.title = t('legal.default_title')
    }
  }, [title, t])

  return (
    <div className="legal-page">
      <header className="legal-header">
        <Link to="/" className="legal-brand">MINA</Link>
      </header>

      <main className="legal-main">
        <article className="legal-article">
          <h1>{title}</h1>
          <p className="legal-updated">{t('legal.updated')}: {updatedAt}</p>
          {lang === 'en' && <p className="legal-updated">{t('legal.translation_note')}</p>}
          {children}
        </article>
      </main>

      <footer className="legal-footer">
        <nav className="legal-footer-links" aria-label={t('legal.nav_label')}>
          <Link to="/termeni">{t('legal.terms')}</Link>
          <span>·</span>
          <Link to="/confidentialitate">{t('legal.privacy')}</Link>
          <span>·</span>
          <Link to="/refund">Refund</Link>
          <span>·</span>
          <button type="button" className="legal-footer-cookie-btn" onClick={openCookieSettings}>{t('legal.cookies')}</button>
          <span>·</span>
          <a href="https://anpc.ro/ce-este-sal/" target="_blank" rel="noopener noreferrer">ANPC — SAL</a>
          <span>·</span>
          <Link to="/">{t('legal.home')}</Link>
          <span>·</span>
          <button type="button" className="legal-footer-cookie-btn" onClick={() => setLanguage(lang === 'en' ? 'ro' : 'en')}>{lang === 'en' ? 'Română' : 'English'}</button>
        </nav>
        <p className="legal-footer-company">
          LAPADUS S.R.L. · CUI 41893743 · J2019001739017 · Cugir, jud. Alba · hello@cloudbymina.com
        </p>
      </footer>
    </div>
  )
}
