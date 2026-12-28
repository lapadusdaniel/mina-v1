// English versions of the transactional emails. Same layout as the Romanian ones in
// email.service.js; chosen when the photographer's account language is 'en'.

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const FOOTER_TAGLINE = 'cloudbymina.com · client galleries for photographers'

function shell({ eyebrow, title, body, ctaUrl, ctaLabel }) {
  return `
    <div style="margin:0;background:#f5f4f1;padding:36px 18px;font-family:Arial,sans-serif;color:#1d1d1f">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e8e6e1;border-radius:18px;overflow:hidden">
        <div style="padding:22px 28px;border-bottom:1px solid #efede8;font-family:Georgia,serif;font-size:24px;letter-spacing:0.18em">MINA</div>
        <div style="padding:34px 28px;line-height:1.65">
          ${eyebrow ? `<p style="margin:0 0 10px;color:#b8965a;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase">${eyebrow}</p>` : ''}
          <h2 style="margin:0 0 18px;font-family:Georgia,serif;font-size:28px;font-weight:400">${title}</h2>
          ${body}
          ${ctaUrl ? `<a href="${ctaUrl}" style="display:inline-block;padding:13px 20px;background:#1d1d1f;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600">${ctaLabel}</a>` : ''}
        </div>
        <div style="padding:18px 28px;background:#faf9f7;color:#777;font-size:12px">${FOOTER_TAGLINE}</div>
      </div>
    </div>
  `
}

// Romanian fallbacks passed by callers ('Fotograf', 'Nelimitat') read oddly in English.
const who = (name) => (!name || name === 'Fotograf' ? 'there' : name)
const planEn = (name) => (String(name || '').toLowerCase() === 'nelimitat' ? 'Unlimited' : name)

const p = (text, extra = '') => `<p style="margin:0 0 14px;${extra}">${text}</p>`

function buildWelcomeEmailHtmlEn({ displayName = '', dashboardUrl = '' } = {}) {
  return shell({
    eyebrow: 'Welcome',
    title: `Hi, ${escapeHtml(who(displayName))}!`,
    body: [
      p('We are glad to have you. Your Mina account is active and your dashboard is ready for your first galleries.'),
      p('With Mina you deliver photos professionally, under your own brand and fully in your control.'),
      p('<strong>First steps</strong><br />① Create your first gallery<br />② Upload your photos — previews are generated automatically<br />③ Send the link to your client and follow their selections', 'color:#3a3a3c'),
    ].join(''),
    ctaUrl: escapeHtml(dashboardUrl),
    ctaLabel: 'Open your dashboard',
  })
}

function buildVerificationEmailHtmlEn({ displayName = '', verificationUrl = '' } = {}) {
  const url = escapeHtml(verificationUrl)
  return shell({
    eyebrow: 'One last step',
    title: 'Confirm your email address',
    body: [
      p(`Hi, ${escapeHtml(who(displayName))}!`),
      p('Confirm your email address so you can create galleries and upload photos in Mina.'),
    ].join(''),
    ctaUrl: url,
    ctaLabel: 'Confirm email address',
  }).replace('</a>\n        </div>', `</a>
          <p style="margin:24px 0 8px;font-size:13px;color:#86868b">If the button doesn't work, copy this link into your browser:</p>
          <p style="margin:0;padding:12px 14px;background:#f5f5f7;border-radius:8px;font-size:12px;word-break:break-all;color:#58585d">${url}</p>
          <p style="margin:20px 0 0;font-size:13px;color:#86868b">If you didn't create a Mina account, you can ignore this message.</p>
        </div>`)
}

function verificationTextEn({ displayName = '', verificationUrl = '' } = {}) {
  return [
    `Hi, ${who(displayName)}!`,
    '',
    'Confirm your email address so you can create galleries and upload photos in Mina.',
    '',
    verificationUrl,
    '',
    "If you didn't create a Mina account, you can ignore this message.",
    '',
    'The Mina team',
  ].join('\n')
}

function buildPaymentSuccessEmailHtmlEn({ displayName = '', planName = 'Paid plan', storageLimitGb = null, dashboardUrl = '' } = {}) {
  const storage = storageLimitGb === 'unlimited'
    ? 'unlimited'
    : Number.isFinite(Number(storageLimitGb)) && storageLimitGb !== null
    ? (Number(storageLimitGb) >= 1000 ? `${Number(storageLimitGb) / 1000} TB` : `${storageLimitGb} GB`)
    : ''
  return shell({
    eyebrow: 'Payment confirmed',
    title: `Thank you, ${escapeHtml(who(displayName))}`,
    body: [
      p('Your Mina subscription is now active:'),
      p(`<strong>Plan:</strong> ${escapeHtml(planEn(planName))}${storage ? `<br /><strong>Storage:</strong> ${escapeHtml(storage)}` : ''}`),
      p('You can manage your galleries from your dashboard.'),
    ].join(''),
    ctaUrl: escapeHtml(dashboardUrl),
    ctaLabel: 'Open your dashboard',
  })
}

function buildSubscriptionCanceledEmailHtmlEn(userEmail, planName) {
  return shell({
    eyebrow: 'Subscription',
    title: 'Your Mina subscription has ended',
    body: [
      p(`Hi, ${escapeHtml(userEmail || 'there')}`),
      p(`Your <strong>${escapeHtml(planEn(planName) || 'subscription')}</strong> subscription was cancelled.`),
      p('Your photos stay safely stored for another 90 days.'),
      p('You can reactivate a plan at any time from your Mina dashboard.'),
    ].join(''),
  })
}

function buildPaymentFailedEmailHtmlEn(userEmail, planName, customerPortalUrl) {
  return shell({
    eyebrow: 'Payment',
    title: 'Your subscription payment failed',
    body: [
      p(`Hi, ${escapeHtml(userEmail || 'there')}`),
      p(`We couldn't process the payment for the <strong>${escapeHtml(planEn(planName) || 'active')}</strong> plan.`),
      p('You have 7 days to update your payment method without losing access.'),
    ].join(''),
    ctaUrl: customerPortalUrl ? escapeHtml(customerPortalUrl) : '',
    ctaLabel: 'Update payment method',
  })
}

function buildDisputeEmailHtmlEn(userEmail) {
  return shell({
    eyebrow: 'Payment',
    title: 'Payment disputed',
    body: [
      p(`Hi, ${escapeHtml(userEmail || 'there')}`),
      p('A payment for your subscription was disputed.'),
      p('Your account is temporarily restricted until the dispute is resolved.'),
      p('For support, write to us at <a href="mailto:hello@cloudbymina.com">hello@cloudbymina.com</a>.'),
    ].join(''),
  })
}

function buildSelectionFinalizedEmailHtmlEn({ galleryName = '', clientName = '', favoritesCount = 0, dashboardUrl = '' } = {}) {
  return shell({
    eyebrow: 'Selection submitted',
    title: `${escapeHtml(clientName || 'Your client')} sent their selection.`,
    body: [
      p(`Gallery: <strong>${escapeHtml(galleryName || 'Mina gallery')}</strong>`),
      p(`Selected photos: <strong>${escapeHtml(String(Math.max(0, Number(favoritesCount) || 0)))}</strong>`, 'margin-bottom:24px'),
      p('The selection is now locked for the client. You can view it, export it for Lightroom or reopen it from your dashboard.', 'color:#666;margin-bottom:24px'),
    ].join(''),
    ctaUrl: escapeHtml(dashboardUrl),
    ctaLabel: 'View the selection in Mina',
  })
}

function buildReviewNotificationEmailHtmlEn({ galleryName = '', clientName = '', message = '', rating = null, dashboardUrl = '' } = {}) {
  return shell({
    eyebrow: 'New review',
    title: `${escapeHtml(clientName || 'A client')} left you a review.`,
    body: [
      p(`Gallery: <strong>${escapeHtml(galleryName || 'Mina gallery')}</strong>`),
      Number(rating) >= 1 ? p(`Rating: <strong>${escapeHtml(String(rating))} out of 5</strong>`) : '',
      p(escapeHtml(message), 'margin:14px 0 24px;padding:16px 18px;background:#faf9f7;border-left:2px solid #b8965a;white-space:pre-line'),
      p('You can find it any time in the gallery, under “Reviews”.', 'color:#666;margin-bottom:24px'),
    ].join(''),
    ctaUrl: escapeHtml(dashboardUrl),
    ctaLabel: 'Open Mina',
  })
}

function formatDateEn(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' })
}

function buildGalleryExpiryDigestEmailHtmlEn({ expiringSoon = [], movedToTrash = [], dashboardUrl = '' } = {}) {
  const item = (text) => `<li style="margin:0 0 6px">${text}</li>`
  const soon = expiringSoon.length
    ? `<p style="margin:0 0 8px;font-weight:700">Expiring soon</p>
      <ul style="margin:0 0 22px;padding-left:20px">${expiringSoon.map((g) => item(`<strong>${escapeHtml(g.name)}</strong> — ${escapeHtml(formatDateEn(g.expiresAt))}`)).join('')}</ul>
      <p style="margin:0 0 22px;color:#666">If your client still needs them, extend the storage period in the gallery settings (up to one year).</p>`
    : ''
  const trash = movedToTrash.length
    ? `<p style="margin:0 0 8px;font-weight:700">Moved to the trash</p>
      <ul style="margin:0 0 22px;padding-left:20px">${movedToTrash.map((g) => item(`<strong>${escapeHtml(g.name)}</strong>`)).join('')}</ul>
      <p style="margin:0 0 22px;color:#666">Their storage period has ended and clients can no longer open them. You can restore them from the trash for 30 days; after that they are deleted permanently.</p>`
    : ''
  return shell({
    eyebrow: 'Your galleries',
    title: 'Storage period',
    body: soon + trash,
    ctaUrl: escapeHtml(dashboardUrl),
    ctaLabel: 'Open Mina',
  })
}

function buildGalleryLinkEmailHtmlEn({ galleryName = '', galleryUrl = '', clientName = '', photographerName = '', brandingName = '', galleryPassword = '' } = {}) {
  const url = escapeHtml(galleryUrl)
  const password = galleryPassword
    ? `<div style="margin:18px 0;padding:14px 16px;background:#f5f5f7;border-radius:10px;border:1px solid #e5e5ea;">
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#8e8e93;margin-bottom:6px;">Gallery password</div>
        <div style="font-size:18px;font-weight:600;color:#1d1d1f;">${escapeHtml(galleryPassword)}</div>
      </div>`
    : ''
  return `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1d1d1f">
      <p style="margin:0 0 12px">Hi ${escapeHtml(clientName || 'there')},</p>
      <p style="margin:0 0 12px"><strong>${escapeHtml(photographerName || 'Your photographer')}</strong> sent you the gallery <strong>${escapeHtml(galleryName || 'Mina gallery')}</strong> via Mina.</p>
      <p style="margin:0 0 18px">You can open the gallery here:</p>
      <p style="margin:0 0 18px">
        <a href="${url}" style="display:inline-block;padding:10px 16px;background:#111111;color:#ffffff;text-decoration:none;border-radius:8px">Open the gallery</a>
      </p>
      <p style="margin:0 0 18px;font-size:14px;color:#3a3a3c;">
        If the button doesn't work, use this link:<br />
        <a href="${url}" style="color:#1d1d1f;word-break:break-all;">${url}</a>
      </p>
      ${password}
      <p style="margin:0 0 10px;color:#666;">Best wishes,</p>
      <p style="margin:0;font-weight:600;color:#1d1d1f;">${escapeHtml(brandingName || photographerName || 'Mina')}</p>
    </div>
  `
}

const SUBJECTS_EN = Object.freeze({
  verification: 'Confirm your email address for Mina',
  welcome: 'Welcome to Mina! Your dashboard is ready',
  paymentSuccess: (planName) => `Payment confirmed • ${planEn(planName)} plan`,
  canceled: 'Subscription cancelled • Mina',
  paymentFailed: 'Payment failed • Mina',
  dispute: 'Payment disputed • Mina',
  selectionFinalized: (clientName, count) => `[Mina] Selection submitted — ${clientName || 'Client'}, ${count} ${count === 1 ? 'photo' : 'photos'}`,
  review: (clientName, galleryName) => `[Mina] New review — ${clientName || 'Client'}, ${galleryName || 'Mina gallery'}`,
  galleryLink: (sender, galleryName) => `${sender || 'Your photographer'} sent you the gallery ${galleryName || 'Mina'}`,
  expiryTrash: (n) => `[Mina] ${n} ${n === 1 ? 'gallery has expired' : 'galleries have expired'}`,
  expirySoon: (n) => `[Mina] ${n} ${n === 1 ? 'gallery expires' : 'galleries expire'} in 7 days`,
})

function normalizeEmailLanguage(value) {
  return String(value || '').trim().toLowerCase() === 'en' ? 'en' : 'ro'
}

module.exports = {
  SUBJECTS_EN,
  normalizeEmailLanguage,
  buildWelcomeEmailHtmlEn,
  buildVerificationEmailHtmlEn,
  verificationTextEn,
  buildPaymentSuccessEmailHtmlEn,
  buildSubscriptionCanceledEmailHtmlEn,
  buildPaymentFailedEmailHtmlEn,
  buildDisputeEmailHtmlEn,
  buildSelectionFinalizedEmailHtmlEn,
  buildReviewNotificationEmailHtmlEn,
  buildGalleryExpiryDigestEmailHtmlEn,
  buildGalleryLinkEmailHtmlEn,
}
