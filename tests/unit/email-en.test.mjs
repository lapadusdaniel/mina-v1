import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const EN = require('../../functions/src/services/email-templates-en.js')

test('email language defaults to Romanian unless the account is English', () => {
  assert.equal(EN.normalizeEmailLanguage('en'), 'en')
  assert.equal(EN.normalizeEmailLanguage('EN'), 'en')
  assert.equal(EN.normalizeEmailLanguage('ro'), 'ro')
  assert.equal(EN.normalizeEmailLanguage(undefined), 'ro')
})

test('English templates carry no Romanian fallbacks', () => {
  const html = [
    EN.buildWelcomeEmailHtmlEn({ displayName: 'Fotograf', dashboardUrl: 'https://cloudbymina.com/dashboard' }),
    EN.buildVerificationEmailHtmlEn({ displayName: 'Fotograf', verificationUrl: 'https://cloudbymina.com/verify-email?token=x' }),
    EN.buildPaymentSuccessEmailHtmlEn({ displayName: 'Anna', planName: 'Nelimitat', storageLimitGb: 2000 }),
    EN.buildGalleryLinkEmailHtmlEn({ galleryName: 'Smith wedding', galleryUrl: 'https://cloudbymina.com/g/x', galleryPassword: 'p<1>' }),
    EN.buildGalleryExpiryDigestEmailHtmlEn({ expiringSoon: [{ name: 'A', expiresAt: '2026-12-08' }], movedToTrash: [{ name: 'B' }] }),
  ].join('\n')
  assert.doesNotMatch(html, /Fotograf|Nelimitat|Salut|galeria /)
  assert.match(html, /Unlimited/)
  assert.match(html, /copy this link/)
  assert.match(html, /p&lt;1&gt;/)
  assert.equal(EN.SUBJECTS_EN.expirySoon(1), '[Mina] 1 gallery expires in 7 days')
})
