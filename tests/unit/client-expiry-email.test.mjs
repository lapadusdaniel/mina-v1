import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { buildClientExpiryEmail, collectClientEmails, reminderLanguage } = require('../../functions/src/services/client-expiry-email.service.js')

test('client emails are collected once each, valid only, capped', () => {
  assert.deepEqual(
    collectClientEmails(['Ana@Example.com', 'bad', ''], ['ana@example.com', 'mihai@example.ro', null]),
    ['ana@example.com', 'mihai@example.ro'],
  )
  assert.equal(collectClientEmails(Array.from({ length: 50 }, (_, i) => `c${i}@x.ro`)).length, 20)
})

test('the reminder uses the gallery language the photographer chose, else theirs', () => {
  assert.equal(reminderLanguage({ settings: { main: { clientLanguage: 'en' } } }, 'ro'), 'en')
  assert.equal(reminderLanguage({ settings: { main: { clientLanguage: '' } } }, 'en'), 'en')
  assert.equal(reminderLanguage({}, 'ro'), 'ro')
})

test('the email names the gallery, the date and the link, in Romanian or English', () => {
  const ro = buildClientExpiryEmail({ galleryName: 'Nunta <Ana>', galleryUrl: 'https://cloudbymina.com/g/x', expiresAt: new Date(2027, 11, 7), photographerName: 'Studio', language: 'ro' })
  assert.match(ro.subject, /disponibilă până pe 7 decembrie 2027/)
  assert.match(ro.html, /Nunta &lt;Ana&gt;/)
  assert.match(ro.html, /Descarcă până atunci/)
  const en = buildClientExpiryEmail({ galleryName: 'Wedding', galleryUrl: 'https://cloudbymina.com/g/x', expiresAt: new Date(2027, 11, 7), allowDownloads: false, language: 'en' })
  assert.match(en.subject, /available until 7 December 2027/)
  assert.match(en.html, /Have another look/)
})
