import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const {
  isReminderDue,
  reminderSubject,
  buildReminderEmailHtml,
} = require('../../functions/src/services/unsent-selection-reminder.service.js')

const HOUR = 60 * 60 * 1000
const now = Date.UTC(2026, 11, 17, 12)
const draft = (hoursAgo, extra = {}) => ({ status: 'draft', keys: ['a', 'b'], updatedAt: new Date(now - hoursAgo * HOUR), ...extra })

test('reminds after a quiet day, once per version of the selection', () => {
  assert.equal(isReminderDue(draft(23), now), false, 'not before 24 hours')
  assert.equal(isReminderDue(draft(25), now), true)
  const updatedMs = now - 25 * HOUR
  assert.equal(isReminderDue(draft(25, { unsentReminderFor: updatedMs }), now), false, 'already sent for this version')
  assert.equal(isReminderDue(draft(25, { unsentReminderFor: updatedMs - HOUR }), now), true, 'changed since the last reminder')
})

test('no reminder for sent, empty or old selections', () => {
  assert.equal(isReminderDue(draft(30, { status: 'finalized' }), now), false)
  assert.equal(isReminderDue(draft(30, { keys: [] }), now), false)
  assert.equal(isReminderDue(draft(15 * 24), now), false, 'older than 14 days')
  assert.equal(isReminderDue({ keys: ['a'] }, now), false, 'no date')
})

test('subject and email text in both languages, with escaped names', () => {
  assert.equal(
    reminderSubject({ clientName: 'Maria', galleryName: 'Botez Theo', count: 34 }),
    '[Mina] Maria a ales 34 fotografii în Botez Theo (netrimisă încă)'
  )
  assert.equal(
    reminderSubject({ clientName: 'Maria', galleryName: 'Botez Theo', count: 1, lang: 'en' }),
    '[Mina] Maria chose 1 photo in Botez Theo (not sent yet)'
  )
  const html = buildReminderEmailHtml({ clientName: '<b>x</b>', galleryName: 'G', count: 3, dashboardUrl: 'https://cloudbymina.com/dashboard' })
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;'))
  assert.ok(html.includes('Vezi selecția în Mina'))
})
