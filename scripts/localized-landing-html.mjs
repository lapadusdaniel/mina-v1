// Build step: writes en.html and ro.html next to index.html, with the title,
// description and canonical of /en and /ro already in the page, for search
// engines and link previews that do not run JavaScript. firebase.json serves them.
import en from '../src/i18n/dictionaries/en.js'
import ro from '../src/i18n/dictionaries/ro.js'

const PAGES = {
  en: { dictionary: en, locale: 'en_US', imageAlt: 'Mina — dashboard and client gallery' },
  ro: { dictionary: ro, locale: 'ro_RO', imageAlt: 'Mina — dashboard și galerie pentru client' },
}

const escapeAttr = (value) => String(value)
  .replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function replaceOnce(html, pattern, value) {
  if (!pattern.test(html)) throw new Error(`index.html: nu găsesc ${pattern}`)
  return html.replace(pattern, (_, before, after) => `${before}${escapeAttr(value)}${after}`)
}

export function buildLandingHtml(indexHtml, lang) {
  const { dictionary, locale, imageAlt } = PAGES[lang]
  const url = `https://cloudbymina.com/${lang}`
  const title = dictionary['meta.title']
  const description = dictionary['meta.description']
  const meta = (attr, key) => new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`)
  return [
    [/(<html lang=")[^"]*(")/, lang],
    [/(<title>)[^<]*(<\/title>)/, title],
    [/(<link rel="canonical" href=")[^"]*(")/, url],
    [meta('name', 'description'), description],
    [meta('property', 'og:locale'), locale],
    [meta('property', 'og:title'), title],
    [meta('property', 'og:description'), description],
    [meta('property', 'og:url'), url],
    [meta('property', 'og:image:alt'), imageAlt],
    [meta('name', 'twitter:title'), title],
    [meta('name', 'twitter:description'), description],
  ].reduce((html, [pattern, value]) => replaceOnce(html, pattern, value), indexHtml)
}

export function localizedLandingHtml() {
  return {
    name: 'mina-localized-landing-html',
    apply: 'build',
    enforce: 'post',
    generateBundle(_, bundle) {
      const index = bundle['index.html']
      if (!index) throw new Error('index.html lipsește din build')
      for (const lang of Object.keys(PAGES)) {
        this.emitFile({ type: 'asset', fileName: `${lang}.html`, source: buildLandingHtml(String(index.source), lang) })
      }
    },
  }
}
