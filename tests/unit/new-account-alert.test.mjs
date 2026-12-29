import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { buildNewAccountAlert } = require('../../functions/src/services/new-account-alert.service.js')

test('the new account email says who signed up and how', () => {
  const { subject, html } = buildNewAccountAlert({
    user: {
      email: 'ana@example.com',
      displayName: 'Ana Pop',
      providerData: [{ providerId: 'password' }],
      metadata: { creationTime: 'Tue, 29 Dec 2026 10:00:00 GMT' },
    },
    profile: { brandName: 'Ana Foto', language: 'ro' },
  })
  assert.equal(subject, '[Mina] Cont nou: Ana Pop')
  for (const part of ['Ana Foto', 'ana@example.com', 'email și parolă', 'română', '12:00']) assert.ok(html.includes(part), part)
})

test('a Google account without a profile yet still gives a complete email', () => {
  const { subject, html } = buildNewAccountAlert({
    user: { email: 'dan@example.com', providerData: [{ providerId: 'google.com' }] },
  })
  assert.equal(subject, '[Mina] Cont nou: dan@example.com')
  assert.ok(html.includes('Google'))
  assert.ok(!html.includes('Studio'))
})

test('names typed at sign-up cannot add HTML or subject lines', () => {
  const { subject, html } = buildNewAccountAlert({
    user: { email: 'x@example.com', displayName: 'A\r\nBcc: y' },
    profile: { brandName: '<img src=x>' },
  })
  assert.ok(!/[\r\n]/.test(subject))
  assert.ok(!html.includes('<img'))
})
