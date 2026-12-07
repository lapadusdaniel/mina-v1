'use strict'

// Fair use on the Unlimited plan (internal name Studio): Daniel gets an email
// when an Unlimited photographer stores more than 1.5 TB, so he can talk to
// them before anything is limited (Terms 4.4). Nothing is blocked here.

const FAIR_USE_ALERT_BYTES = 1.5 * 1024 ** 4
const FAIR_USE_ALERT_COOLDOWN_DAYS = 30

function toMillis(value) {
  if (!value) return 0
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (value instanceof Date) return value.getTime()
  const parsed = typeof value === 'number' ? value : Date.parse(String(value))
  return Number.isFinite(parsed) ? parsed : 0
}

// Users above the threshold, largest first. Cheap first pass before plans are read.
function usersAboveFairUse(actualBytesByUser, thresholdBytes = FAIR_USE_ALERT_BYTES) {
  const result = []
  for (const [uid, bytes] of actualBytesByUser || []) {
    if (Number(bytes) >= thresholdBytes) result.push({ uid, bytes: Number(bytes) })
  }
  return result.sort((a, b) => b.bytes - a.bytes)
}

// Whether to email about this user now: Unlimited plan, and no alert in the
// last 30 days (so a large account is mentioned about once a month).
function shouldSendFairUseAlert({ plan, lastAlertAt, now = Date.now(), cooldownDays = FAIR_USE_ALERT_COOLDOWN_DAYS }) {
  if (plan !== 'Studio') return false
  const last = toMillis(lastAlertAt)
  return !last || (now - last) >= cooldownDays * 24 * 60 * 60 * 1000
}

function formatTb(bytes) {
  return (Number(bytes || 0) / 1024 ** 4).toFixed(2).replace('.', ',')
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

// Internal email to the Mina inbox (Romanian, like the admin panel).
function buildFairUseAlertEmail(users = []) {
  const rows = users.map((user) => `
      <tr>
        <td style="padding:6px 12px 6px 0">${escapeHtml(user.name || '—')}</td>
        <td style="padding:6px 12px 6px 0">${escapeHtml(user.email || user.uid)}</td>
        <td style="padding:6px 0;text-align:right"><strong>${formatTb(user.bytes)} TB</strong></td>
      </tr>`).join('')
  const subject = users.length === 1
    ? `Nelimitat peste 1,5 TB: ${users[0].email || users[0].uid}`
    : `Nelimitat peste 1,5 TB: ${users.length} fotografi`
  const html = `
    <div style="font-family:Arial,sans-serif;color:#2b2a28;font-size:14px;line-height:1.6">
      <p>Fotografi pe planul Nelimitat care stochează acum peste 1,5 TB (pragul orientativ din Termeni, 4.4):</p>
      <table style="border-collapse:collapse">${rows}</table>
      <p>Nu am limitat nimic. Încărcările se opresc abia la plasa de siguranță de 5 TB.
      Termenii promit că îi contactăm înainte de orice limitare.</p>
      <p style="color:#7d776f">Trimis de verificarea zilnică a stocării. Același fotograf apare cel mult o dată la 30 de zile.</p>
    </div>`
  return { subject, html }
}

module.exports = {
  FAIR_USE_ALERT_BYTES,
  FAIR_USE_ALERT_COOLDOWN_DAYS,
  buildFairUseAlertEmail,
  shouldSendFairUseAlert,
  usersAboveFairUse,
}
