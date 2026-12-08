import assert from 'node:assert/strict'
import test from 'node:test'
import { GALLERY_SUBTITLE_MAX, gallerySubtitle } from '../../src/modules/galleries/gallery-subtitle.js'

test('the short text under the title is trimmed, single-line and capped', () => {
  assert.equal(gallerySubtitle({ settings: { main: { subtitle: '  Mulțumim\n că ați fost  alături  ' } } }), 'Mulțumim că ați fost alături')
  assert.equal(gallerySubtitle({ settings: { main: { subtitle: 'x'.repeat(300) } } }).length, GALLERY_SUBTITLE_MAX)
  assert.equal(gallerySubtitle({}), '')
  assert.equal(gallerySubtitle(null), '')
})
