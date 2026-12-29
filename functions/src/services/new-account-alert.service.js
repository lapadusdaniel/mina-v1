'use strict'

// Email to the Mina inbox when a photographer makes an account, in Romanian
// like the admin panel.

const ADMIN_URL = 'https://cloudbymina.com/admin'

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function formatCreatedAt(value) {
  const date = new Date(value || '')
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('ro-RO', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Bucharest',
  }).format(date)
}

/** @param {{user: object, profile?: object}} input Auth user and its users/{uid} data */
function buildNewAccountAlert({ user = {}, profile = {} }) {
  const email = String(user.email || profile.email || '').trim()
  const name = String(user.displayName || profile.name || '').trim()
  const withGoogle = (user.providerData || []).some((provider) => provider?.providerId === 'google.com')
  const rows = [
    ['Nume', name],
    ['Studio', String(profile.brandName || '').trim()],
    ['Email', email || 'necunoscut'],
    ['Înscris cu', withGoogle ? 'Google' : 'email și parolă'],
    ['Limba', profile.language === 'en' ? 'engleză' : profile.language === 'ro' ? 'română' : ''],
    ['Data', formatCreatedAt(user.metadata?.creationTime)],
  ].filter(([, value]) => value)
  return {
    subject: `[Mina] Cont nou: ${name || email || 'fotograf nou'}`.replace(/[\r\n]+/g, ' '),
    html: `
    <div style="font-family:Arial,sans-serif;color:#2b2a28;font-size:14px;line-height:1.6">
      <p><strong>Un fotograf nou și-a făcut cont în Mina.</strong></p>
      <table style="border-collapse:collapse">${rows.map(([label, value]) => `
        <tr><td style="padding:4px 16px 4px 0;color:#7d776f">${label}</td><td style="padding:4px 0">${escapeHtml(value)}</td></tr>`).join('')}
      </table>
      <p><a href="${ADMIN_URL}">Deschide panoul admin</a></p>
    </div>`,
  }
}

module.exports = { buildNewAccountAlert }
