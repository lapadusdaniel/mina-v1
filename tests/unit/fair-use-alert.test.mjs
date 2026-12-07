import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  FAIR_USE_ALERT_BYTES,
  buildFairUseAlertEmail,
  shouldSendFairUseAlert,
  usersAboveFairUse,
} = require('../../functions/src/services/fair-use.service.js')

const TB = 1024 ** 4
const DAY = 24 * 60 * 60 * 1000

test('only photographers at or above 1.5 TB are picked, largest first', () => {
  const usage = new Map([['a', 0.4 * TB], ['b', 1.6 * TB], ['c', 2.2 * TB], ['d', FAIR_USE_ALERT_BYTES]])
  assert.deepEqual(usersAboveFairUse(usage).map((u) => u.uid), ['c', 'b', 'd'])
})

test('the alert is for Unlimited only, and at most once in 30 days per photographer', () => {
  const now = Date.parse('2026-12-08T04:00:00Z')
  assert.equal(shouldSendFairUseAlert({ plan: 'Studio', lastAlertAt: null, now }), true)
  assert.equal(shouldSendFairUseAlert({ plan: 'Esential', lastAlertAt: null, now }), false)
  assert.equal(shouldSendFairUseAlert({ plan: 'Studio', lastAlertAt: new Date(now - 10 * DAY), now }), false)
  assert.equal(shouldSendFairUseAlert({ plan: 'Studio', lastAlertAt: { toMillis: () => now - 31 * DAY }, now }), true)
})

test('the email names each photographer with their storage in TB', () => {
  const { subject, html } = buildFairUseAlertEmail([{ uid: 'b', email: 'foto@example.com', name: 'Ana <Foto>', bytes: 1.6 * TB }])
  assert.match(subject, /foto@example\.com/)
  assert.match(html, /1,60 TB/)
  assert.match(html, /Ana &lt;Foto&gt;/)
})

test('payment emails show Unlimited storage as unlimited, not as a number', async () => {
  const { createEmailService } = require('../../functions/src/services/email.service.js')
  const EN = require('../../functions/src/services/email-templates-en.js')
  const en = EN.buildPaymentSuccessEmailHtmlEn({ displayName: 'Anna', planName: 'Unlimited', storageLimitGb: 'unlimited' })
  assert.match(en, /unlimited/)
  assert.doesNotMatch(en, /2 TB|5 TB/)
  assert.ok(createEmailService)
})
