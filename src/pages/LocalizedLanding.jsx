import { useEffect, useLayoutEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import LandingPage from '../components/LandingPage.jsx'
import { getLocale, setPageLanguage, useLocale } from '../i18n/locale.js'

const SITE_ORIGIN = 'https://cloudbymina.com'

// The landing page at a fixed-language address (/en, /ro). "/" keeps choosing
// the language by visitor; these two always show the same one.
export default function LocalizedLanding({ pageLang, user }) {
  const navigate = useNavigate()
  const { lang } = useLocale()

  useLayoutEffect(() => { setPageLanguage(pageLang) }, [pageLang])

  useEffect(() => {
    // Read the live value: `lang` may still be the one from before setPageLanguage.
    const current = getLocale()
    if (current.lang !== pageLang) {
      // The visitor used the RO/EN button: move to that language's address.
      if (current.source === 'user') navigate(`/${current.lang}`, { replace: true })
      return
    }
    // LandingPage points the canonical at "/"; this effect runs after it.
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', `${SITE_ORIGIN}/${pageLang}`)
  }, [lang, pageLang, navigate])

  return <LandingPage user={user} />
}
