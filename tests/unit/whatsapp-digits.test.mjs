import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

// whatsappDigits lives inside ClientGallery.jsx (JSX file); test a copy of its body.
const src = readFileSync(new URL('../../src/components/ClientGallery.jsx', import.meta.url), 'utf8')
const body = src.match(/function whatsappDigits\(value = ''\) \{([\s\S]*?)\n\}/)[1]
const whatsappDigits = new Function('value', body)

test('whatsappDigits adds the Romanian country code to local numbers', () => {
  assert.equal(whatsappDigits('0722 123 456'), '40722123456')
  assert.equal(whatsappDigits('+40 722 123 456'), '40722123456')
  assert.equal(whatsappDigits('0040722123456'), '40722123456')
  assert.equal(whatsappDigits('+44 7700 900123'), '447700900123')
})
