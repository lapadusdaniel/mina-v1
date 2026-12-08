'use strict'

// Reminder to the client (not the photographer) that a gallery will stop
// being available: sent with the photographer's 7-day reminder, to the
// emails the client gave (link sent by email, selection form).

const MAX_CLIENT_REMINDERS_PER_GALLERY = 20

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function normalizeEmailAddress(value) {
  const email = String(value || '').trim().toLowerCase()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : ''
}

// Unique valid emails from the stored list and the selection forms.
function collectClientEmails(storedEmails = [], selectionEmails = [], max = MAX_CLIENT_REMINDERS_PER_GALLERY) {
  const unique = new Set()
  for (const value of [...(storedEmails || []), ...(selectionEmails || [])]) {
    const email = normalizeEmailAddress(value)
    if (email) unique.add(email)
    if (unique.size >= max) break
  }
  return [...unique]
}

// Language of the reminder: the one the photographer set for the gallery,
// otherwise the photographer's own.
function reminderLanguage(gallery = {}, photographerLanguage = 'ro') {
  const chosen = String(gallery?.settings?.main?.clientLanguage || '').toLowerCase()
  if (chosen === 'ro' || chosen === 'en') return chosen
  return String(photographerLanguage || '').toLowerCase() === 'en' ? 'en' : 'ro'
}

function formatDate(date, language) {
  return new Date(date).toLocaleDateString(language === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', year: 'numeric' })
}

function buildClientExpiryEmail({ galleryName, galleryUrl, expiresAt, photographerName, allowDownloads = true, language = 'ro' }) {
  const isEn = language === 'en'
  const name = escapeHtml(galleryName || (isEn ? 'your gallery' : 'galeria ta'))
  const who = escapeHtml(photographerName || (isEn ? 'Your photographer' : 'Fotograful tău'))
  const url = escapeHtml(galleryUrl)
  const date = escapeHtml(formatDate(expiresAt, language))
  const subject = isEn
    ? `${galleryName || 'Your gallery'} is available until ${formatDate(expiresAt, 'en')}`
    : `Galeria ${galleryName || ''} este disponibilă până pe ${formatDate(expiresAt, 'ro')}`.replace(/\s+/g, ' ')
  const keep = allowDownloads
    ? (isEn ? 'Download the photos you want to keep before then.' : 'Descarcă până atunci fotografiile pe care vrei să le păstrezi.')
    : (isEn ? 'Have another look before then.' : 'Mai aruncă o privire până atunci.')
  const html = `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#2b2a28;max-width:520px">
      <p style="margin:0 0 12px">${isEn ? 'Hello,' : 'Bună,'}</p>
      <p style="margin:0 0 12px">${isEn
        ? `The gallery <strong>${name}</strong> from ${who} is available until <strong>${date}</strong>.`
        : `Galeria <strong>${name}</strong> de la ${who} este disponibilă până pe <strong>${date}</strong>.`}</p>
      <p style="margin:0 0 20px">${keep}</p>
      <p style="margin:0 0 20px">
        <a href="${url}" style="display:inline-block;padding:11px 20px;border:1px solid #a8895a;color:#a8895a;text-decoration:none;border-radius:3px;letter-spacing:.08em;text-transform:uppercase;font-size:13px">${isEn ? 'Open the gallery' : 'Deschide galeria'}</a>
      </p>
      <p style="margin:0 0 18px;font-size:13px;color:#7d776f">${isEn ? "If the button doesn't work:" : 'Dacă butonul nu funcționează:'}<br /><a href="${url}" style="color:#2b2a28;word-break:break-all">${url}</a></p>
      <p style="margin:0;color:#7d776f">${who}</p>
    </div>`
  return { subject: subject.slice(0, 190), html }
}

module.exports = {
  MAX_CLIENT_REMINDERS_PER_GALLERY,
  buildClientExpiryEmail,
  collectClientEmails,
  normalizeEmailAddress,
  reminderLanguage,
}
