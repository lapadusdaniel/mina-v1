// Language and currency for the whole app.
// RO visitors get Romanian and lei; everyone else gets English and euro.
// Order: the visitor's own choice (remembered) → country from the Worker's /geo
// → browser language. Currency follows language so the price shown is the price paid.
import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'mina_locale'
export const SUPPORTED_LANGS = ['ro', 'en']
export const CURRENCY_BY_LANG = Object.freeze({ ro: 'RON', en: 'EUR' })

function readStored() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
    if (raw && SUPPORTED_LANGS.includes(raw.lang)) return raw
  } catch (_) {}
  return null
}

function writeStored(value) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)) } catch (_) {}
}

function browserGuess() {
  const langs = typeof navigator !== 'undefined' ? (navigator.languages || [navigator.language]) : []
  return langs.some((l) => String(l || '').toLowerCase().startsWith('ro')) ? 'ro' : 'en'
}

/** /en and /ro are fixed-language addresses (for search engines and shared links). */
export function langForPath(pathname) {
  const match = /^\/(en|ro)\/?$/.exec(String(pathname || ''))
  return match ? match[1] : null
}

export function langForCountry(country) {
  const code = String(country || '').toUpperCase()
  if (!code) return null
  return code === 'RO' || code === 'MD' ? 'ro' : 'en'
}

const stored = readStored()
const pageLang = typeof window !== 'undefined' ? langForPath(window.location?.pathname) : null
let state = {
  lang: pageLang || stored?.lang || browserGuess(),
  source: pageLang ? 'page' : (stored?.source || 'browser'), // 'user' | 'country' | 'browser' | 'page' | 'gallery'
}
const listeners = new Set()

function applyDocumentLang() {
  if (typeof document !== 'undefined') document.documentElement.lang = state.lang
}
applyDocumentLang()

function emit() {
  applyDocumentLang()
  for (const listener of listeners) listener()
}

export function getLocale() {
  return { lang: state.lang, currency: CURRENCY_BY_LANG[state.lang], source: state.source }
}

let snapshot = getLocale()
function subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) }
function getSnapshot() { return snapshot }

function setState(next) {
  state = { ...state, ...next }
  snapshot = getLocale()
  emit()
}

/** Visitor picked a language from the switcher: remember it and stop auto-detecting. */
export function setLanguage(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) return
  writeStored({ lang, source: 'user' })
  setState({ lang, source: 'user' })
}

/** A gallery whose photographer chose its language: show it in that language
 *  for this visit only, without changing the visitor's remembered choice. */
export function setGalleryLanguage(lang) {
  if (!SUPPORTED_LANGS.includes(lang) || state.lang === lang) return
  setState({ lang, source: 'gallery' })
}

/** /en or /ro was opened: use its language for this visit only, without
 *  changing the visitor's remembered choice. */
export function setPageLanguage(lang) {
  if (!SUPPORTED_LANGS.includes(lang)) return
  if (state.lang === lang && (state.source === 'user' || state.source === 'page')) return
  setState({ lang, source: 'page' })
}

let detecting = false
/** Ask the Worker for the visitor's country once, unless they already chose. */
export async function detectCountryLocale(workerBaseUrl) {
  if (detecting || state.source === 'user' || state.source === 'country' || state.source === 'gallery' || state.source === 'page') return
  const base = String(workerBaseUrl || '').trim().replace(/\/+$/, '')
  if (!base) return
  detecting = true
  try {
    const res = await fetch(`${base}/geo`, { credentials: 'omit' })
    const data = await res.json().catch(() => ({}))
    const byCountry = langForCountry(data?.country)
    // Romanians abroad (Romanian browser, foreign country) keep Romanian.
    const lang = byCountry && (byCountry === 'ro' || browserGuess() === 'ro' ? 'ro' : 'en')
    if (lang && state.source !== 'user' && state.source !== 'gallery' && state.source !== 'page') {
      writeStored({ lang, source: 'country' })
      setState({ lang, source: 'country' })
    }
  } catch (_) {
    // Keep the browser-language guess.
  } finally {
    detecting = false
  }
}

export function useLocale() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

// Detect once per visitor on any page (landing, dashboard, client gallery), not only where useI18n runs.
if (typeof window !== 'undefined') {
  detectCountryLocale(import.meta.env?.VITE_R2_WORKER_URL)
}
