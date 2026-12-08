import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const {
  buildGalleryPreview,
  canShowCover,
  coverCropBox,
  injectPreviewMeta,
  mediumKeyForOriginal,
  parsePreviewPath,
  previewLanguage,
} = require('../../functions/src/services/link-preview.service.js')

const indexHtml = readFileSync(new URL('../../index.html', import.meta.url), 'utf8')
const gallery = { nume: 'Nunta Nicoleta și Marian', status: 'active', userId: 'u1' }

test('gallery paths and the cover image path are recognised', () => {
  assert.deepEqual(parsePreviewPath('/g/2026-08-21-nunta-ab12'), { slug: '2026-08-21-nunta-ab12', image: false })
  assert.deepEqual(parsePreviewPath('/g/Nunta-AB12/'), { slug: 'nunta-ab12', image: false })
  assert.deepEqual(parsePreviewPath('/g/nunta-ab12/coperta.jpg'), { slug: 'nunta-ab12', image: true })
  assert.equal(parsePreviewPath('/dashboard'), null)
  assert.equal(parsePreviewPath('/g/../etc'), null)
  assert.equal(parsePreviewPath('/g/'), null)
})

test('the cover is shown only for galleries anyone with the link can open', () => {
  const now = Date.parse('2026-12-08T12:00:00Z')
  assert.equal(canShowCover(gallery, now), true)
  assert.equal(canShowCover({ ...gallery, settings: { privacy: { passwordProtected: true } } }, now), false)
  assert.equal(canShowCover({ ...gallery, publicShareRequired: true }, now), false)
  assert.equal(canShowCover({ ...gallery, status: 'trash' }, now), false)
  assert.equal(canShowCover({ ...gallery, statusActiv: false }, now), false)
  assert.equal(canShowCover({ ...gallery, dataExpirare: '2026-12-01T00:00:00Z' }, now), false)
  assert.equal(canShowCover({ ...gallery, dataExpirare: '2027-03-01T00:00:00Z' }, now), true)
})

test('the preview uses the gallery name, the photographer and the gallery language', () => {
  const ro = buildGalleryPreview({ gallery, slug: 'nunta-ab12', brandName: 'Daniel Lapadus', coverKey: 'galerii/g1/originals/1-0-A.jpg' })
  assert.equal(ro.title, 'Nunta Nicoleta și Marian · Daniel Lapadus')
  assert.equal(ro.description, 'Galerie foto de la Daniel Lapadus')
  assert.equal(ro.url, 'https://cloudbymina.com/g/nunta-ab12')
  assert.match(ro.image, /^https:\/\/cloudbymina\.com\/g\/nunta-ab12\/coperta\.jpg\?v=[a-z0-9]+$/)
  const en = buildGalleryPreview({ gallery, slug: 'nunta-ab12', language: 'en' })
  assert.equal(en.description, 'Photo gallery on Mina')
  assert.equal(en.image, '')
  const locked = buildGalleryPreview({ gallery: { ...gallery, settings: { privacy: { passwordProtected: true } } }, slug: 'x1', coverKey: 'galerii/g1/originals/a.jpg' })
  assert.equal(locked.image, '')
  assert.equal(previewLanguage({ settings: { main: { clientLanguage: 'en' } } }, 'ro'), 'en')
  assert.equal(previewLanguage({}, 'en'), 'en')
})

test('the site page gets the gallery tags and stays out of search engines', () => {
  const preview = buildGalleryPreview({ gallery: { ...gallery, nume: 'Bal "Rotary" <2026>' }, slug: 'bal-1', brandName: 'Studio', coverKey: 'galerii/g1/originals/a.jpg' })
  const html = injectPreviewMeta(indexHtml, preview)
  assert.match(html, /<title>Bal &quot;Rotary&quot; &lt;2026&gt; · Studio<\/title>/)
  assert.match(html, /<meta property="og:title" content="Bal &quot;Rotary&quot; &lt;2026&gt; · Studio" \/>/)
  assert.match(html, /<meta property="og:image" content="https:\/\/cloudbymina\.com\/g\/bal-1\/coperta\.jpg\?v=/)
  assert.match(html, /<meta name="twitter:image" content="https:\/\/cloudbymina\.com\/g\/bal-1\/coperta\.jpg\?v=/)
  assert.match(html, /<meta property="og:url" content="https:\/\/cloudbymina\.com\/g\/bal-1" \/>/)
  assert.match(html, /<meta name="robots" content="noindex, nofollow" \/>/)
  assert.match(html, /<link rel="canonical" href="https:\/\/cloudbymina\.com\/g\/bal-1" \/>/)
  assert.match(html, /<div id="root"><\/div>/)
  const noCover = injectPreviewMeta(indexHtml, buildGalleryPreview({ gallery, slug: 'x1' }))
  assert.match(noCover, /<meta property="og:image" content="https:\/\/cloudbymina\.com\/og-image\.jpg" \/>/)
})

test('the cover comes from the medium copy', () => {
  assert.equal(mediumKeyForOriginal('galerii/g1/originals/1-0-DSC_01.JPG'), 'galerii/g1/medium/1-0-DSC_01.webp')
  assert.equal(mediumKeyForOriginal('galerii/g1/thumbnails/a.webp'), '')
})

test('the 1200×630 crop keeps the focal point in view and inside the photo', () => {
  assert.deepEqual(coverCropBox(2048, 1365), { left: 0, top: 145, width: 2048, height: 1075 })
  assert.deepEqual(coverCropBox(1365, 2048, { x: 50, y: 20 }), { left: 0, top: 51, width: 1365, height: 717 })
  assert.deepEqual(coverCropBox(1365, 2048, { x: 50, y: 100 }), { left: 0, top: 1331, width: 1365, height: 717 })
  assert.deepEqual(coverCropBox(4000, 1000, { x: 0, y: 50 }), { left: 0, top: 0, width: 1905, height: 1000 })
})
