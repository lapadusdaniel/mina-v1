import assert from 'node:assert/strict'
import test from 'node:test'
import {
  SHARE_IMAGE_FORMATS,
  buildShareLinks,
  buildShareText,
  computeCoverCrop,
  getShareFormat,
  shareImageFileName,
  starsText,
  wrapTextLines,
} from '../../src/utils/socialShare.js'

test('share formats match social network sizes', () => {
  assert.deepEqual([SHARE_IMAGE_FORMATS.story.width, SHARE_IMAGE_FORMATS.story.height], [1080, 1920])
  assert.deepEqual([SHARE_IMAGE_FORMATS.post.width, SHARE_IMAGE_FORMATS.post.height], [1080, 1350])
  assert.deepEqual([SHARE_IMAGE_FORMATS.square.width, SHARE_IMAGE_FORMATS.square.height], [1080, 1080])
  assert.equal(getShareFormat('nope').id, 'story')
})

test('share links encode url and text', () => {
  const links = buildShareLinks({ url: 'https://cloudbymina.com/g/nunta-ana?x=1&y=2', text: 'Nunta Ana & Mihai' })
  assert.equal(links.facebook, 'https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fcloudbymina.com%2Fg%2Fnunta-ana%3Fx%3D1%26y%3D2')
  assert.match(links.whatsapp, /^https:\/\/wa\.me\/\?text=Nunta%20Ana%20%26%20Mihai%20https%3A/)
  assert.match(links.email, /^mailto:\?subject=Nunta%20Ana%20%26%20Mihai&body=/)
  assert.match(links.telegram, /^https:\/\/t\.me\/share\/url\?url=https%3A/)
})

test('share text adapts to available names', () => {
  assert.equal(buildShareText({ galleryName: 'Nunta Ana', brandName: 'Studio X' }), 'Fotografiile de la Nunta Ana, de Studio X')
  assert.equal(buildShareText({ galleryName: 'Nunta Ana' }), 'Fotografiile de la Nunta Ana')
  assert.equal(buildShareText({ brandName: 'Studio X' }), 'Fotografii de Studio X')
  assert.ok(buildShareText())
})

test('cover crop keeps the target aspect ratio', () => {
  // landscape 3000x2000 into story 1080x1920 → crop width = 2000 * 0.5625 = 1125
  const crop = computeCoverCrop(3000, 2000, 1080, 1920)
  assert.equal(crop.sHeight, 2000)
  assert.equal(Math.round(crop.sWidth), 1125)
  assert.equal(Math.round(crop.sx), Math.round((3000 - 1125) / 2))
  assert.equal(crop.sy, 0)

  // portrait into square, focus on top
  const top = computeCoverCrop(2000, 3000, 1080, 1080, 0.5, 0)
  assert.deepEqual([top.sWidth, top.sHeight, top.sx, top.sy], [2000, 2000, 0, 0])

  const ratio = (c) => c.sWidth / c.sHeight
  assert.ok(Math.abs(ratio(computeCoverCrop(4000, 6000, 1080, 1350)) - 0.8) < 1e-9)
})

test('text wrapping respects width and max lines', () => {
  const measure = (s) => s.length // 1 char = 1 unit
  assert.deepEqual(wrapTextLines('unu doi trei patru', 8, measure, 4), ['unu doi', 'trei', 'patru'])
  const truncated = wrapTextLines('unu doi trei patru cinci sase sapte', 9, measure, 2)
  assert.equal(truncated.length, 2)
  assert.ok(truncated[1].endsWith('…'))
  assert.ok(truncated.every((line) => measure(line) <= 9))
  assert.deepEqual(wrapTextLines('', 10, measure), [])
})

test('file names are safe slugs', () => {
  assert.equal(shareImageFileName({ galleryName: 'Nunta Ană & Mihai!', format: 'post' }), 'nunta-ana-mihai-post.jpg')
  assert.equal(shareImageFileName({}), 'galerie-story.jpg')
})

test('stars text', () => {
  assert.equal(starsText(4), '★★★★☆')
  assert.equal(starsText(9), '★★★★★')
  assert.equal(starsText(null), '☆☆☆☆☆')
})
