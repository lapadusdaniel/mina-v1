'use strict'

// A client chose photos but did not press "Send selection". After a quiet day
// the photographer gets one email about it; a new change by the client starts
// the wait again (and, after another quiet day, one more email).

const REMINDER_WAIT_MS = 24 * 60 * 60 * 1000
// Selections untouched for longer than this are not brought up any more
// (old drafts, tests made before reminders existed).
const REMINDER_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000

function toMillis(value) {
  if (!value) return 0
  if (typeof value.toMillis === 'function') return value.toMillis()
  if (value instanceof Date) return value.getTime()
  if (typeof value.seconds === 'number') return value.seconds * 1000
  const parsed = typeof value === 'number' ? value : Date.parse(String(value))
  return Number.isFinite(parsed) ? parsed : 0
}

function selectionPhotoCount(data = {}) {
  const keys = Array.isArray(data?.keys) ? data.keys : []
  return new Set(keys.map((key) => String(key || '').trim()).filter(Boolean)).size
}

/** True when this selection should trigger a reminder now. */
function isReminderDue(data = {}, nowMs = Date.now()) {
  if (String(data?.status || 'draft') === 'finalized') return false
  if (selectionPhotoCount(data) === 0) return false
  const updatedMs = toMillis(data?.updatedAt)
  if (!updatedMs) return false
  const quietFor = nowMs - updatedMs
  if (quietFor < REMINDER_WAIT_MS || quietFor > REMINDER_MAX_AGE_MS) return false
  // Already reminded about exactly this version of the selection.
  return Number(data?.unsentReminderFor || 0) !== updatedMs
}

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function reminderSubject({ clientName = '', galleryName = '', count = 0, lang = 'ro' } = {}) {
  const client = String(clientName || (lang === 'en' ? 'A client' : 'Un client')).slice(0, 80)
  const gallery = String(galleryName || 'Mina').slice(0, 80)
  if (lang === 'en') {
    return `[Mina] ${client} chose ${count} ${count === 1 ? 'photo' : 'photos'} in ${gallery} (not sent yet)`
  }
  return `[Mina] ${client} a ales ${count} ${count === 1 ? 'fotografie' : 'fotografii'} în ${gallery} (netrimisă încă)`
}

function buildReminderEmailHtml({ clientName = '', galleryName = '', count = 0, dashboardUrl = '', lang = 'ro' } = {}) {
  const en = lang === 'en'
  const client = escapeHtml(clientName || (en ? 'Your client' : 'Clientul'))
  const gallery = escapeHtml(galleryName || 'Mina')
  const n = escapeHtml(String(Math.max(0, Number(count) || 0)))
  const url = escapeHtml(dashboardUrl)
  const t = en
    ? {
      label: 'Selection not sent yet',
      title: `${client} chose photos but has not sent the selection.`,
      gallery: 'Gallery',
      photos: 'Photos chosen so far',
      note: 'Nothing has changed for a day. You can already see these photos in your dashboard (Selections), or send your client a short reminder to press “Send selection”. The selection stays open for changes until then.',
      cta: 'See the selection in Mina',
      footer: 'cloudbymina.com · professional galleries for photographers',
    }
    : {
      label: 'Selecție netrimisă încă',
      title: `${client} a ales fotografii, dar n-a trimis selecția.`,
      gallery: 'Galeria',
      photos: 'Fotografii alese până acum',
      note: 'De o zi nu s-a mai schimbat nimic. Poți vedea deja fotografiile în dashboard (Selecții) sau îi poți scrie clientului să apese „Trimite selecția”. Până atunci, selecția rămâne deschisă pentru modificări.',
      cta: 'Vezi selecția în Mina',
      footer: 'cloudbymina.com · galerii profesionale pentru fotografi',
    }
  return `
    <div style="margin:0;background:#f5f4f1;padding:36px 18px;font-family:Arial,sans-serif;color:#1d1d1f">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e8e6e1;border-radius:18px;overflow:hidden">
        <div style="padding:22px 28px;border-bottom:1px solid #efede8;font-family:Georgia,serif;font-size:24px;letter-spacing:0.18em">MINA</div>
        <div style="padding:34px 28px;line-height:1.65">
          <p style="margin:0 0 10px;color:#b8965a;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase">${t.label}</p>
          <h2 style="margin:0 0 16px;font-family:Georgia,serif;font-size:28px;font-weight:400">${t.title}</h2>
          <p style="margin:0 0 10px">${t.gallery}: <strong>${gallery}</strong></p>
          <p style="margin:0 0 24px">${t.photos}: <strong>${n}</strong></p>
          <p style="margin:0 0 24px;color:#666">${t.note}</p>
          <a href="${url}" style="display:inline-block;padding:13px 20px;background:#1d1d1f;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600">${t.cta}</a>
        </div>
        <div style="padding:18px 28px;background:#faf9f7;color:#777;font-size:12px">${t.footer}</div>
      </div>
    </div>
  `
}

module.exports = {
  REMINDER_WAIT_MS,
  REMINDER_MAX_AGE_MS,
  toMillis,
  selectionPhotoCount,
  isReminderDue,
  reminderSubject,
  buildReminderEmailHtml,
}
