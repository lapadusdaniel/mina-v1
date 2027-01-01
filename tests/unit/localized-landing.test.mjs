import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

import { buildLandingHtml } from '../../scripts/localized-landing-html.mjs'
import { langForPath } from '../../src/i18n/locale.js'
import en from '../../src/i18n/dictionaries/en.js'

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

test('/en și /ro au limbă fixă; restul adreselor nu', () => {
  assert.equal(langForPath('/en'), 'en')
  assert.equal(langForPath('/ro/'), 'ro')
  for (const path of ['/', '/england', '/g/en', '/en/x', '']) assert.equal(langForPath(path), null)
})

test('pagina /en are titlu, descriere și canonical în engleză, fără JavaScript', () => {
  const html = buildLandingHtml(read('index.html'), 'en')
  assert.match(html, /<html lang="en"/)
  assert.ok(html.includes(`<title>${en['meta.title']}</title>`))
  assert.ok(html.includes(`<meta name="description" content="${en['meta.description']}"`))
  assert.ok(html.includes('<link rel="canonical" href="https://cloudbymina.com/en"'))
  assert.doesNotMatch(html.split('</head>')[0], /[ăâîșț]/i)
  assert.ok(buildLandingHtml(read('index.html'), 'ro').includes('href="https://cloudbymina.com/ro"'))
})

test('sitemap: /, /ro și /en se leagă toate între ele prin hreflang', () => {
  const blocks = read('public/sitemap.xml').split('<url>').slice(1).filter((b) => b.includes('hreflang'))
  assert.deepEqual(blocks.map((b) => b.match(/<loc>(.*?)<\/loc>/)[1]),
    ['https://cloudbymina.com/', 'https://cloudbymina.com/ro', 'https://cloudbymina.com/en'])
  for (const block of blocks) {
    assert.deepEqual([...block.matchAll(/hreflang="(.*?)" href="(.*?)"/g)].map((m) => [m[1], m[2]]), [
      ['ro', 'https://cloudbymina.com/ro'],
      ['en', 'https://cloudbymina.com/en'],
      ['x-default', 'https://cloudbymina.com/'],
    ])
  }
})

test('Firebase servește paginile pregătite înaintea regulii generale', () => {
  const sources = JSON.parse(read('firebase.json')).hosting.rewrites
  const general = sources.findIndex((r) => r.source === '**')
  for (const lang of ['en', 'ro']) {
    const index = sources.findIndex((r) => r.source === `/${lang}` && r.destination === `/${lang}.html`)
    assert.ok(index >= 0 && index < general)
  }
})
