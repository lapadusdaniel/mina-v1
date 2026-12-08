// Tiny translation helper. Dictionaries are flat key → text maps per language.
// t('key', { name }) replaces {name} placeholders. Missing English keys fall
// back to Romanian, so an untranslated string never shows up empty.
import { useCallback, useEffect } from 'react'
import ro from './dictionaries/ro.js'
import en from './dictionaries/en.js'
import { detectCountryLocale, getLocale, useLocale } from './locale.js'

export { setLanguage, setGalleryLanguage, getLocale, useLocale, SUPPORTED_LANGS } from './locale.js'

const DICTIONARIES = { ro, en }

export function translate(lang, key, vars) {
  const text = DICTIONARIES[lang]?.[key] ?? DICTIONARIES.ro[key] ?? key
  if (!vars) return text
  return String(text).replace(/\{(\w+)\}/g, (_, name) => (vars[name] ?? `{${name}}`))
}

/** Translate with the current language, usable anywhere (also outside components). */
export function tt(key, vars) {
  return translate(getLocale().lang, key, vars)
}

export function useI18n() {
  const locale = useLocale()
  useEffect(() => {
    detectCountryLocale(import.meta.env?.VITE_R2_WORKER_URL)
  }, [])
  const t = useCallback((key, vars) => translate(locale.lang, key, vars), [locale.lang])
  return { ...locale, t }
}
