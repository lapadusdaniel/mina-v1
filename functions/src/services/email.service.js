const { Resend } = require('resend')
const EN = require('./email-templates-en')
const REMINDER = require('./unsent-selection-reminder.service')

const FALLBACK_PLAN_BY_PRICE_ID = Object.freeze({
  price_1T6a3S1ax2jGrLZHmevohZWA: 'Esențial',
  price_1TAzSw1ax2jGrLZHiihltxme: 'Esențial',
  price_1TAzSw1ax2jGrLZHq7UZbHBt: 'Esențial',
  price_1TAzSx1ax2jGrLZH9zPBW4PW: 'Plus',
  price_1TAzSy1ax2jGrLZHPtB0oLr3: 'Plus',
  price_1T6a4F1ax2jGrLZH92vUsGzE: 'Pro',
  price_1TAzSz1ax2jGrLZHPfhcPu81: 'Pro',
  price_1T6a501ax2jGrLZHgLBbkzT4: 'Studio',
  price_1TAzT01ax2jGrLZHsqLDBI44: 'Studio',
})

const PLAN_STORAGE_BY_NAME = Object.freeze({
  Start: 300,
  Plus: 500,
  Pro: 1000,
  // Unlimited: no number in emails (the 5 TB worker limit is only a safety net).
  Nelimitat: 'unlimited',
})

function sanitize(value) {
  return String(value || '').trim()
}

function normalizeEmail(value) {
  return sanitize(value).toLowerCase().slice(0, 190)
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function toDisplayPlanName(value) {
  const normalized = sanitize(value).toLowerCase()
  if (!normalized) return ''
  // Internal "Studio" is sold as "Nelimitat"; internal "Esential" as "Start".
  if (normalized.includes('studio') || normalized.includes('unlimited') || normalized.includes('nelimitat')) return 'Nelimitat'
  if (normalized.includes('pro')) return 'Pro'
  if (normalized.includes('plus')) return 'Plus'
  if (normalized.includes('esential') || normalized.includes('esențial') || normalized.includes('starter') || normalized.includes('start')) return 'Start'
  return ''
}

function resolvePlanFromPriceId(priceId, priceIdToPlan = {}) {
  const candidate = sanitize(priceId)
  if (!candidate) return ''
  return toDisplayPlanName(priceIdToPlan[candidate] || FALLBACK_PLAN_BY_PRICE_ID[candidate])
}

function resolvePlanFromName(value) {
  const normalized = sanitize(value).toLowerCase()
  if (!normalized) return ''
  return toDisplayPlanName(normalized)
}

function resolvePlanForPaymentEmail({ session = {}, paymentData = {}, priceIdToPlan = {} } = {}) {
  const priceIdCandidates = [
    session.metadata?.priceId,
    session.metadata?.stripePriceId,
    paymentData.primaryPriceId,
    ...(paymentData.lineItems || []).map((item) => item?.priceId),
  ]

  for (const priceId of priceIdCandidates) {
    const fromPrice = resolvePlanFromPriceId(priceId, priceIdToPlan)
    if (fromPrice) return fromPrice
  }

  const nameCandidates = [
    session.metadata?.planName,
    session.metadata?.plan,
    ...(paymentData.lineItems || []).map((item) => item?.name),
  ]

  for (const name of nameCandidates) {
    const fromName = resolvePlanFromName(name)
    if (fromName) return fromName
  }

  const amount = Number(paymentData.amount)
  if (Number.isFinite(amount)) {
    if ([19, 190, 29, 289, 39, 390].includes(amount)) return 'Start'
    if ([49, 489, 69, 690].includes(amount)) return 'Plus'
    if ([79, 789, 99, 990].includes(amount)) return 'Pro'
    if ([45, 440, 129, 1289, 149, 1490].includes(amount)) return 'Nelimitat'
  }

  return 'Plan plătit'
}

function getStorageLimitForPlan(planName) {
  return PLAN_STORAGE_BY_NAME[planName] || null
}

function buildWelcomeEmailHtml({ displayName = '', dashboardUrl = '' } = {}) {
  const safeDisplayName = escapeHtml(displayName || 'Fotograf')
  const safeDashboardUrl = escapeHtml(dashboardUrl)

  return `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Bun venit în Mina</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'DM Sans','Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#f5f5f7;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:580px;">

          <!-- Logo / Header -->
          <tr>
            <td align="center" style="padding-bottom:28px;">
              <span style="font-family:-apple-system,BlinkMacSystemFont,'DM Sans',Arial,sans-serif;font-size:22px;font-weight:700;letter-spacing:-0.3px;color:#1d1d1f;">
                mina
              </span>
            </td>
          </tr>

          <!-- Card -->
          <tr>
            <td style="background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 2px 16px rgba(0,0,0,0.07);">

              <!-- Gold accent bar -->
              <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                <tr>
                  <td style="height:4px;background:linear-gradient(90deg,#bf9b30 0%,#d4af37 50%,#bf9b30 100%);"></td>
                </tr>
              </table>

              <!-- Body -->
              <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="padding:40px 40px 36px;">
                <tr>
                  <td>
                    <p style="margin:0 0 6px;font-size:13px;font-weight:600;letter-spacing:0.8px;text-transform:uppercase;color:#bf9b30;">
                      Bun venit
                    </p>
                    <h1 style="margin:0 0 24px;font-size:26px;font-weight:700;line-height:1.25;color:#1d1d1f;letter-spacing:-0.4px;">
                      Salut, ${safeDisplayName}! 👋
                    </h1>

                    <p style="margin:0 0 16px;font-size:16px;line-height:1.7;color:#3a3a3c;">
                      Suntem bucuroși că ești alături de noi. Contul tău Mina este activ și dashboard-ul îți stă la dispoziție — gata să primească primele galerii.
                    </p>

                    <p style="margin:0 0 28px;font-size:16px;line-height:1.7;color:#3a3a3c;">
                      Cu Mina poți livra fotografii profesional, cu branding propriu și control complet — fără Google Drive, fără WeTransfer.
                    </p>

                    <!-- CTA Button -->
                    <table cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:32px;">
                      <tr>
                        <td style="border-radius:10px;background-color:#1d1d1f;">
                          <a href="${safeDashboardUrl}"
                             style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;letter-spacing:-0.1px;border-radius:10px;">
                            Deschide dashboard-ul &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>

                    <!-- Steps -->
                    <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
                           style="background-color:#f5f5f7;border-radius:10px;padding:20px 24px;margin-bottom:8px;">
                      <tr>
                        <td>
                          <p style="margin:0 0 12px;font-size:13px;font-weight:700;letter-spacing:0.4px;text-transform:uppercase;color:#86868b;">
                            Primii pași
                          </p>
                          <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                            <tr>
                              <td style="padding:5px 0;font-size:14px;color:#3a3a3c;line-height:1.5;">
                                <span style="color:#bf9b30;font-weight:700;margin-right:8px;">①</span>
                                Creează prima galerie și copiază link-ul
                              </td>
                            </tr>
                            <tr>
                              <td style="padding:5px 0;font-size:14px;color:#3a3a3c;line-height:1.5;">
                                <span style="color:#bf9b30;font-weight:700;margin-right:8px;">②</span>
                                Încarcă fotografiile — thumbnails generate automat
                              </td>
                            </tr>
                            <tr>
                              <td style="padding:5px 0;font-size:14px;color:#3a3a3c;line-height:1.5;">
                                <span style="color:#bf9b30;font-weight:700;margin-right:8px;">③</span>
                                Trimite link-ul clientului și urmărește selecțiile
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>

                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="padding:28px 16px 8px;">
              <p style="margin:0 0 6px;font-size:13px;color:#86868b;line-height:1.6;">
                O zi cu lumină frumoasă,<br />
                <strong style="color:#1d1d1f;">Echipa Mina</strong>
              </p>
              <p style="margin:8px 0 0;font-size:12px;color:#aeaeb2;">
                Ai primit acest email pentru că te-ai înregistrat pe
                <a href="https://cloudbymina.com" style="color:#86868b;text-decoration:underline;">cloudbymina.com</a>.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function buildVerificationEmailHtml({ displayName = '', verificationUrl = '' } = {}) {
  const safeDisplayName = escapeHtml(displayName || 'Fotograf')
  const safeVerificationUrl = escapeHtml(verificationUrl)

  return `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Confirmă adresa de email</title>
</head>
<body style="margin:0;padding:0;background-color:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'DM Sans','Segoe UI',Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:#f5f5f7;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:580px;">
          <tr>
            <td align="center" style="padding-bottom:28px;">
              <span style="font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:400;letter-spacing:4px;color:#1d1d1f;">MINA</span>
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 2px 16px rgba(0,0,0,0.07);">
              <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                <tr>
                  <td style="height:4px;background:linear-gradient(90deg,#b8965a 0%,#d4af6a 50%,#b8965a 100%);"></td>
                </tr>
              </table>
              <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="padding:42px 40px 38px;">
                <tr>
                  <td>
                    <p style="margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:0.8px;text-transform:uppercase;color:#b8965a;">Un singur pas</p>
                    <h1 style="margin:0 0 22px;font-size:27px;font-weight:700;line-height:1.25;color:#1d1d1f;letter-spacing:-0.4px;">Confirmă adresa de email</h1>
                    <p style="margin:0 0 14px;font-size:16px;line-height:1.7;color:#3a3a3c;">Salut, ${safeDisplayName}!</p>
                    <p style="margin:0 0 28px;font-size:16px;line-height:1.7;color:#3a3a3c;">Confirmă adresa de email pentru a putea crea galerii, publica site-ul și încărca fotografii în Mina.</p>
                    <table cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:28px;">
                      <tr>
                        <td style="border-radius:10px;background-color:#1d1d1f;">
                          <a href="${safeVerificationUrl}" style="display:inline-block;padding:14px 26px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;">Confirmă adresa de email &rarr;</a>
                        </td>
                      </tr>
                    </table>
                    <p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#86868b;">Dacă butonul nu funcționează, copiază linkul de mai jos în browser:</p>
                    <p style="margin:0;padding:12px 14px;background:#f5f5f7;border-radius:8px;font-size:12px;line-height:1.55;word-break:break-all;color:#58585d;">${safeVerificationUrl}</p>
                    <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#86868b;">Dacă nu ai creat un cont Mina, poți ignora acest mesaj.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:26px 16px 8px;">
              <p style="margin:0;font-size:13px;color:#86868b;line-height:1.6;">Cu drag,<br /><strong style="color:#1d1d1f;">Echipa Mina</strong></p>
              <p style="margin:8px 0 0;font-size:12px;color:#aeaeb2;">cloudbymina.com · galerii profesionale pentru fotografi</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`
}

function buildPaymentSuccessEmailHtml({ displayName = '', planName = 'Plan plătit', storageLimitGb = null, dashboardUrl = '' } = {}) {
  const safeDisplayName = escapeHtml(displayName || 'Fotograf')
  const safePlanName = escapeHtml(planName)
  const safeStorage = storageLimitGb === 'unlimited'
    ? 'nelimitată'
    : (storageLimitGb !== null && Number.isFinite(Number(storageLimitGb)))
    ? escapeHtml(Number(storageLimitGb) >= 1000 ? `${Number(storageLimitGb) / 1000} TB` : `${storageLimitGb} GB`)
    : ''
  const safeDashboardUrl = escapeHtml(dashboardUrl)

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1d1d1f">
      <h2 style="margin:0 0 12px">Plată confirmată cu succes ✅</h2>
      <p style="margin:0 0 12px">Salut, ${safeDisplayName}</p>
      <p style="margin:0 0 8px">Abonamentul tău Mina este acum activ:</p>
      <ul style="margin:0 0 16px;padding-left:20px">
        <li><strong>Plan:</strong> ${safePlanName}</li>
        ${safeStorage ? `<li><strong>Stocare:</strong> ${safeStorage}</li>` : ''}
      </ul>
      <p style="margin:0 0 18px">
        Îți poți gestiona galeriile direct din dashboard.
      </p>
      <p style="margin:0 0 18px">
        <a href="${safeDashboardUrl}" style="display:inline-block;padding:10px 16px;background:#111111;color:#ffffff;text-decoration:none;border-radius:8px">
          Deschide dashboard-ul
        </a>
      </p>
      <p style="margin:0;color:#666">Mulțumim, echipa Mina</p>
    </div>
  `
}


function buildSubscriptionCanceledEmailHtml(userEmail, planName) {
  const safeEmail = escapeHtml(userEmail || '')
  const safePlanName = escapeHtml(planName || 'abonament activ')

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1d1d1f">
      <h2 style="margin:0 0 12px">Abonamentul tău Mina a expirat</h2>
      <p style="margin:0 0 12px">Salut, ${safeEmail || 'Fotograf'}</p>
      <p style="margin:0 0 8px">
        Abonamentul <strong>${safePlanName}</strong> a fost anulat din Stripe.
      </p>
      <p style="margin:0 0 8px">
        Fotografiile tale rămân păstrate în siguranță încă 90 de zile.
      </p>
      <p style="margin:0 0 18px">
        Poți reactiva oricând un plan direct din dashboard-ul Mina.
      </p>
      <p style="margin:0;color:#666">Echipa Mina</p>
    </div>
  `
}

function buildPaymentFailedEmailHtml(userEmail, planName, customerPortalUrl) {
  const safeEmail = escapeHtml(userEmail || '')
  const safePlanName = escapeHtml(planName || 'abonament activ')
  const safeCustomerPortalUrl = escapeHtml(customerPortalUrl || '')

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1d1d1f">
      <h2 style="margin:0 0 12px">Plata abonamentului a eșuat</h2>
      <p style="margin:0 0 12px">Salut, ${safeEmail || 'Fotograf'}</p>
      <p style="margin:0 0 8px">
        Nu am putut procesa plata pentru planul <strong>${safePlanName}</strong>.
      </p>
      <p style="margin:0 0 8px">
        Ai la dispoziție 7 zile să actualizezi metoda de plată, fără să pierzi accesul curent.
      </p>
      ${
        safeCustomerPortalUrl
          ? `<p style="margin:0 0 18px">
              <a href="${safeCustomerPortalUrl}" style="display:inline-block;padding:10px 16px;background:#111111;color:#ffffff;text-decoration:none;border-radius:8px">
                Actualizează metoda de plată
              </a>
            </p>`
          : ''
      }
      <p style="margin:0;color:#666">Echipa Mina</p>
    </div>
  `
}


function buildDisputeEmailHtml(userEmail) {
  const safeEmail = escapeHtml(userEmail || '')

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1d1d1f">
      <h2 style="margin:0 0 12px">Plată contestată</h2>
      <p style="margin:0 0 12px">Salut, ${safeEmail || 'Fotograf'}</p>
      <p style="margin:0 0 8px">
        O plată asociată abonamentului tău a fost contestată în Stripe.
      </p>
      <p style="margin:0 0 8px">
        Contul tău este temporar restricționat până la clarificarea disputei.
      </p>
      <p style="margin:0 0 18px">
        Pentru suport, contactează-ne la <a href="mailto:hello@cloudbymina.com">hello@cloudbymina.com</a>.
      </p>
      <p style="margin:0;color:#666">Echipa Mina</p>
    </div>
  `
}

function buildContactNotificationEmailHtml({ nume = '', email = '', mesaj = '' } = {}) {
  const safeNume = escapeHtml(nume || '-')
  const safeEmail = escapeHtml(email || '-')
  const safeMesaj = escapeHtml(mesaj || '-').replace(/\n/g, '<br />')

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1d1d1f">
      <h2 style="margin:0 0 12px">Mesaj nou din formularul de contact</h2>
      <p style="margin:0 0 8px"><strong>Nume:</strong> ${safeNume}</p>
      <p style="margin:0 0 8px"><strong>Email:</strong> ${safeEmail}</p>
      <p style="margin:0 0 8px"><strong>Mesaj:</strong></p>
      <p style="margin:0 0 18px">${safeMesaj}</p>
    </div>
  `
}

function buildSelectionFinalizedEmailHtml({
  galleryName = '',
  clientName = '',
  favoritesCount = 0,
  dashboardUrl = '',
} = {}) {
  const safeGalleryName = escapeHtml(galleryName || 'Galerie Mina')
  const safeClientName = escapeHtml(clientName || 'Client')
  const safeFavoritesCount = escapeHtml(String(Math.max(0, Number(favoritesCount) || 0)))
  const safeDashboardUrl = escapeHtml(dashboardUrl)

  return `
    <div style="margin:0;background:#f5f4f1;padding:36px 18px;font-family:Arial,sans-serif;color:#1d1d1f">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e8e6e1;border-radius:18px;overflow:hidden">
        <div style="padding:22px 28px;border-bottom:1px solid #efede8;font-family:Georgia,serif;font-size:24px;letter-spacing:0.18em">MINA</div>
        <div style="padding:34px 28px;line-height:1.65">
          <p style="margin:0 0 10px;color:#b8965a;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase">Selecție finalizată</p>
          <h2 style="margin:0 0 16px;font-family:Georgia,serif;font-size:30px;font-weight:400">${safeClientName} a trimis selecția.</h2>
          <p style="margin:0 0 10px">Galeria: <strong>${safeGalleryName}</strong></p>
          <p style="margin:0 0 24px">Fotografii selectate: <strong>${safeFavoritesCount}</strong></p>
          <p style="margin:0 0 24px;color:#666">Selecția este acum blocată pentru client. O poți vedea, exporta pentru Lightroom sau redeschide din dashboard.</p>
          <a href="${safeDashboardUrl}" style="display:inline-block;padding:13px 20px;background:#1d1d1f;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600">Vezi selecția în Mina</a>
        </div>
        <div style="padding:18px 28px;background:#faf9f7;color:#777;font-size:12px">cloudbymina.com · galerii profesionale pentru fotografi</div>
      </div>
    </div>
  `
}

function buildReviewNotificationEmailHtml({ galleryName = '', clientName = '', message = '', rating = null, dashboardUrl = '' } = {}) {
  const stars = Number(rating) >= 1 ? `<p style="margin:0 0 10px">Notă: <strong>${escapeHtml(String(rating))} din 5</strong></p>` : ''
  return `
    <div style="margin:0;background:#f5f4f1;padding:36px 18px;font-family:Arial,sans-serif;color:#1d1d1f">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e8e6e1;border-radius:18px;overflow:hidden">
        <div style="padding:22px 28px;border-bottom:1px solid #efede8;font-family:Georgia,serif;font-size:24px;letter-spacing:0.18em">MINA</div>
        <div style="padding:34px 28px;line-height:1.65">
          <p style="margin:0 0 10px;color:#b8965a;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase">Recenzie nouă</p>
          <h2 style="margin:0 0 16px;font-family:Georgia,serif;font-size:30px;font-weight:400">${escapeHtml(clientName || 'Un client')} ți-a lăsat o recenzie.</h2>
          <p style="margin:0 0 10px">Galeria: <strong>${escapeHtml(galleryName || 'Galerie Mina')}</strong></p>
          ${stars}
          <p style="margin:14px 0 24px;padding:16px 18px;background:#faf9f7;border-left:2px solid #b8965a;white-space:pre-line">${escapeHtml(message)}</p>
          <p style="margin:0 0 24px;color:#666">O găsești oricând în galerie, la butonul „Recenzii”.</p>
          <a href="${escapeHtml(dashboardUrl)}" style="display:inline-block;padding:13px 20px;background:#1d1d1f;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600">Deschide Mina</a>
        </div>
        <div style="padding:18px 28px;background:#faf9f7;color:#777;font-size:12px">cloudbymina.com · galerii profesionale pentru fotografi</div>
      </div>
    </div>
  `
}

function formatDateRo(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Bucharest' })
}

function buildGalleryExpiryDigestEmailHtml({ expiringSoon = [], movedToTrash = [], dashboardUrl = '' } = {}) {
  const safeDashboardUrl = escapeHtml(dashboardUrl)
  const item = (text) => `<li style="margin:0 0 6px">${text}</li>`
  const soonHtml = expiringSoon.length
    ? `
      <p style="margin:0 0 8px;font-weight:700">Expiră în curând</p>
      <ul style="margin:0 0 22px;padding-left:20px">
        ${expiringSoon.map((g) => item(`<strong>${escapeHtml(g.name)}</strong> — ${escapeHtml(formatDateRo(g.expiresAt))}`)).join('')}
      </ul>
      <p style="margin:0 0 22px;color:#666">Dacă clientul mai are nevoie de ele, prelungește perioada din setările galeriei (maximum un an).</p>`
    : ''
  const trashHtml = movedToTrash.length
    ? `
      <p style="margin:0 0 8px;font-weight:700">Mutate în coșul de gunoi</p>
      <ul style="margin:0 0 22px;padding-left:20px">
        ${movedToTrash.map((g) => item(`<strong>${escapeHtml(g.name)}</strong>`)).join('')}
      </ul>
      <p style="margin:0 0 22px;color:#666">Perioada de stocare s-a încheiat, iar clienții nu le mai pot deschide. Le poți restaura din coș timp de 30 de zile; după aceea se șterg definitiv.</p>`
    : ''

  return `
    <div style="margin:0;background:#f5f4f1;padding:36px 18px;font-family:Arial,sans-serif;color:#1d1d1f">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e8e6e1;border-radius:18px;overflow:hidden">
        <div style="padding:22px 28px;border-bottom:1px solid #efede8;font-family:Georgia,serif;font-size:24px;letter-spacing:0.18em">MINA</div>
        <div style="padding:34px 28px;line-height:1.65">
          <p style="margin:0 0 10px;color:#b8965a;font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase">Galeriile tale</p>
          <h2 style="margin:0 0 20px;font-family:Georgia,serif;font-size:28px;font-weight:400">Perioada de stocare</h2>
          ${soonHtml}
          ${trashHtml}
          <a href="${safeDashboardUrl}" style="display:inline-block;padding:13px 20px;background:#1d1d1f;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600">Deschide Mina</a>
        </div>
        <div style="padding:18px 28px;background:#faf9f7;color:#777;font-size:12px">cloudbymina.com · galerii profesionale pentru fotografi</div>
      </div>
    </div>
  `
}

function buildGalleryLinkEmailHtml({
  galleryName = '',
  galleryUrl = '',
  clientName = '',
  photographerName = '',
  brandingName = '',
  galleryPassword = '',
} = {}) {
  const safeGalleryName = escapeHtml(galleryName || 'Galerie Mina')
  const safeGalleryUrl = escapeHtml(galleryUrl)
  const safeClientName = escapeHtml(clientName || 'Salut')
  const safePhotographerName = escapeHtml(photographerName || 'Fotograful tău')
  const safeBrandingName = escapeHtml(brandingName || photographerName || 'Mina')
  const safeGalleryPassword = escapeHtml(galleryPassword || '')
  const passwordBlock = safeGalleryPassword
    ? `
      <div style="margin:18px 0;padding:14px 16px;background:#f5f5f7;border-radius:10px;border:1px solid #e5e5ea;">
        <div style="font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#8e8e93;margin-bottom:6px;">Parola galeriei</div>
        <div style="font-size:18px;font-weight:600;color:#1d1d1f;">${safeGalleryPassword}</div>
      </div>
    `
    : ''

  return `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1d1d1f">
      <p style="margin:0 0 12px">Salut, ${safeClientName}</p>
      <p style="margin:0 0 12px"><strong>${safePhotographerName}</strong> ți-a trimis galeria <strong>${safeGalleryName}</strong> prin Mina.</p>
      <p style="margin:0 0 18px">Poți deschide galeria de aici:</p>
      <p style="margin:0 0 18px">
        <a href="${safeGalleryUrl}" style="display:inline-block;padding:10px 16px;background:#111111;color:#ffffff;text-decoration:none;border-radius:8px">
          Deschide galeria
        </a>
      </p>
      <p style="margin:0 0 18px;font-size:14px;color:#3a3a3c;">
        Dacă butonul nu funcționează, folosește acest link direct:<br />
        <a href="${safeGalleryUrl}" style="color:#1d1d1f;word-break:break-all;">${safeGalleryUrl}</a>
      </p>
      ${passwordBlock}
      <p style="margin:0 0 10px;color:#666;">Cu drag,</p>
      <p style="margin:0;font-weight:600;color:#1d1d1f;">${safeBrandingName}</p>
    </div>
  `
}

function createEmailService({ apiKey, fromEmail, dashboardUrl, priceIdToPlan = {} } = {}) {
  const key = sanitize(apiKey)
  if (!key) {
    throw new Error('RESEND_API_KEY is not configured.')
  }

  const resend = new Resend(key)

  async function sendVerificationEmail({ toEmail, displayName, verificationUrl, language } = {}) {
    const isEn = EN.normalizeEmailLanguage(language) === 'en'
    const email = normalizeEmail(toEmail)
    const url = sanitize(verificationUrl)
    if (!email) {
      return { skipped: true, reason: 'missing_email' }
    }
    if (!url) {
      return { skipped: true, reason: 'missing_verification_url' }
    }

    const response = await resend.emails.send({
      from: fromEmail,
      to: [email],
      subject: isEn ? EN.SUBJECTS_EN.verification : 'Confirmă adresa de email pentru Mina',
      html: isEn
        ? EN.buildVerificationEmailHtmlEn({ displayName: sanitize(displayName), verificationUrl: url })
        : buildVerificationEmailHtml({
          displayName: sanitize(displayName) || 'Fotograf',
          verificationUrl: url,
        }),
      text: isEn ? EN.verificationTextEn({ displayName: sanitize(displayName), verificationUrl: url }) : [
        `Salut, ${sanitize(displayName) || 'Fotograf'}!`,
        '',
        'Confirmă adresa de email pentru a putea crea galerii, publica site-ul și încărca fotografii în Mina.',
        '',
        url,
        '',
        'Dacă nu ai creat un cont Mina, poți ignora acest mesaj.',
        '',
        'Echipa Mina',
      ].join('\n'),
    })

    if (response?.error) {
      throw new Error(`Resend verification email failed: ${sanitize(response.error.message || response.error.name || 'unknown error')}`)
    }

    return { skipped: false, email }
  }

  async function sendWelcomeEmail(user = {}) {
    const email = normalizeEmail(user.email)
    const isEn = EN.normalizeEmailLanguage(user.language) === 'en'
    if (!email) {
      return { skipped: true, reason: 'missing_email' }
    }

    await resend.emails.send({
      from: fromEmail,
      to: [email],
      subject: isEn ? EN.SUBJECTS_EN.welcome : 'Bun venit în Mina! Dashboard-ul tău este gata',
      html: isEn
        ? EN.buildWelcomeEmailHtmlEn({ displayName: sanitize(user.displayName), dashboardUrl })
        : buildWelcomeEmailHtml({
          displayName: sanitize(user.displayName) || 'Fotograf',
          dashboardUrl,
        }),
    })

    return { skipped: false, email }
  }

  async function sendPaymentSuccessEmail({ customerEmail, session = {}, paymentData = {}, userData = {}, language } = {}) {
    const isEn = EN.normalizeEmailLanguage(language || userData.language) === 'en'
    const email = normalizeEmail(customerEmail)
    if (!email) {
      return { skipped: true, reason: 'missing_email' }
    }

    const planName = resolvePlanForPaymentEmail({
      session,
      paymentData,
      priceIdToPlan,
    })

    const storageLimitGb = getStorageLimitForPlan(planName)
    const displayName =
      sanitize(userData.displayName || userData.name) ||
      sanitize(session.customer_details?.name) ||
      'Fotograf'

    await resend.emails.send({
      from: fromEmail,
      to: [email],
      subject: isEn ? EN.SUBJECTS_EN.paymentSuccess(planName) : `Plată confirmată • Plan ${planName}`,
      html: (isEn ? EN.buildPaymentSuccessEmailHtmlEn : buildPaymentSuccessEmailHtml)({
        displayName,
        planName,
        storageLimitGb,
        dashboardUrl,
      }),
    })

    return {
      skipped: false,
      email,
      planName,
      storageLimitGb,
    }
  }


  async function sendSubscriptionCanceledEmail({ customerEmail, planName = 'Plan activ', language } = {}) {
    const isEn = EN.normalizeEmailLanguage(language) === 'en'
    const email = normalizeEmail(customerEmail)
    if (!email) {
      return { skipped: true, reason: 'missing_email' }
    }

    await resend.emails.send({
      from: fromEmail,
      to: [email],
      subject: isEn ? EN.SUBJECTS_EN.canceled : 'Abonament anulat • Mina',
      html: (isEn ? EN.buildSubscriptionCanceledEmailHtmlEn : buildSubscriptionCanceledEmailHtml)(email, planName),
    })

    return {
      skipped: false,
      email,
      planName,
    }
  }

  async function sendPaymentFailedEmail({
    customerEmail,
    planName = 'Plan activ',
    customerPortalUrl = '',
    language,
  } = {}) {
    const isEn = EN.normalizeEmailLanguage(language) === 'en'
    const email = normalizeEmail(customerEmail)
    if (!email) {
      return { skipped: true, reason: 'missing_email' }
    }

    await resend.emails.send({
      from: fromEmail,
      to: [email],
      subject: isEn ? EN.SUBJECTS_EN.paymentFailed : 'Plată eșuată • Mina',
      html: (isEn ? EN.buildPaymentFailedEmailHtmlEn : buildPaymentFailedEmailHtml)(email, planName, customerPortalUrl),
    })

    return {
      skipped: false,
      email,
      planName,
      customerPortalUrl: sanitize(customerPortalUrl),
    }
  }


  async function sendDisputeEmail({ customerEmail, language } = {}) {
    const isEn = EN.normalizeEmailLanguage(language) === 'en'
    const email = normalizeEmail(customerEmail)
    if (!email) {
      return { skipped: true, reason: 'missing_email' }
    }

    await resend.emails.send({
      from: fromEmail,
      to: [email],
      subject: isEn ? EN.SUBJECTS_EN.dispute : 'Plată contestată • Mina',
      html: (isEn ? EN.buildDisputeEmailHtmlEn : buildDisputeEmailHtml)(email),
    })

    return {
      skipped: false,
      email,
    }
  }


  async function sendContactNotificationEmail({ toEmail, nume, email, mesaj } = {}) {
    const to = normalizeEmail(toEmail)
    if (!to) {
      return { skipped: true, reason: 'missing_to_email' }
    }

    await resend.emails.send({
      from: fromEmail,
      to: [to],
      subject: `Contact nou: ${sanitize(nume || 'fără nume').slice(0, 120)}`,
      html: buildContactNotificationEmailHtml({ nume, email, mesaj }),
    })

    return {
      skipped: false,
      email: to,
    }
  }

  // Internal notice to the Mina inbox (subject and html built by the caller).
  async function sendAdminNoticeEmail({ toEmail, subject, html } = {}) {
    const to = normalizeEmail(toEmail)
    if (!to || !subject || !html) {
      return { skipped: true, reason: 'missing_fields' }
    }
    await resend.emails.send({
      from: fromEmail,
      to: [to],
      subject: sanitize(subject).slice(0, 200),
      html,
    })
    return { skipped: false, email: to }
  }

  async function sendSelectionFinalizedNotificationEmail({
    toEmail,
    galleryName,
    clientName,
    favoritesCount,
    language,
  } = {}) {
    const isEn = EN.normalizeEmailLanguage(language) === 'en'
    const to = normalizeEmail(toEmail)
    if (!to) {
      return { skipped: true, reason: 'missing_to_email' }
    }

    await resend.emails.send({
      from: fromEmail,
      to: [to],
      subject: (isEn
        ? EN.SUBJECTS_EN.selectionFinalized(sanitize(clientName), Math.max(0, Number(favoritesCount) || 0))
        : `[Mina] Selecție finalizată — ${sanitize(clientName || 'Client')}, ${Math.max(0, Number(favoritesCount) || 0)} fotografii`).slice(0, 190),
      html: (isEn ? EN.buildSelectionFinalizedEmailHtmlEn : buildSelectionFinalizedEmailHtml)({
        galleryName,
        clientName,
        favoritesCount,
        dashboardUrl,
      }),
    })

    return {
      skipped: false,
      email: to,
    }
  }

  // A client left a review in a gallery.
  async function sendReviewNotificationEmail({
    toEmail,
    galleryName,
    clientName,
    message,
    rating = null,
    language,
  } = {}) {
    const isEn = EN.normalizeEmailLanguage(language) === 'en'
    const to = normalizeEmail(toEmail)
    if (!to) {
      return { skipped: true, reason: 'missing_to_email' }
    }

    await resend.emails.send({
      from: fromEmail,
      to: [to],
      subject: (isEn
        ? EN.SUBJECTS_EN.review(sanitize(clientName), sanitize(galleryName))
        : `[Mina] Recenzie nouă — ${sanitize(clientName) || 'Client'}, ${sanitize(galleryName) || 'Galerie Mina'}`).slice(0, 190),
      html: (isEn ? EN.buildReviewNotificationEmailHtmlEn : buildReviewNotificationEmailHtml)({
        galleryName,
        clientName,
        message,
        rating,
        dashboardUrl,
      }),
    })

    return { skipped: false, email: to }
  }

  // A client chose photos but has not sent the selection for a day.
  async function sendUnsentSelectionReminderEmail({
    toEmail,
    galleryName,
    clientName,
    favoritesCount,
    language,
  } = {}) {
    const lang = EN.normalizeEmailLanguage(language) === 'en' ? 'en' : 'ro'
    const to = normalizeEmail(toEmail)
    if (!to) {
      return { skipped: true, reason: 'missing_to_email' }
    }
    const count = Math.max(0, Number(favoritesCount) || 0)
    await resend.emails.send({
      from: fromEmail,
      to: [to],
      subject: sanitize(REMINDER.reminderSubject({ clientName, galleryName, count, lang })).slice(0, 190),
      html: REMINDER.buildReminderEmailHtml({ clientName, galleryName, count, dashboardUrl, lang }),
    })
    return { skipped: false, email: to }
  }

  async function sendGalleryLinkEmail({
    toEmail,
    clientName,
    galleryName,
    galleryUrl,
    galleryPassword,
    photographerName,
    brandingName,
    language,
  } = {}) {
    const isEn = EN.normalizeEmailLanguage(language) === 'en'
    const to = normalizeEmail(toEmail)
    if (!to) {
      return { skipped: true, reason: 'missing_to_email' }
    }

    await resend.emails.send({
      from: fromEmail,
      to: [to],
      subject: (isEn
        ? EN.SUBJECTS_EN.galleryLink(sanitize(photographerName || brandingName), sanitize(galleryName))
        : `${sanitize(photographerName || brandingName || 'Fotograful tău')} ți-a trimis galeria ${sanitize(galleryName || 'Mina')}`).slice(0, 190),
      html: (isEn ? EN.buildGalleryLinkEmailHtmlEn : buildGalleryLinkEmailHtml)({
        galleryName,
        galleryUrl,
        clientName,
        photographerName,
        brandingName,
        galleryPassword,
      }),
    })

    return {
      skipped: false,
      email: to,
    }
  }


  async function sendGalleryExpiryDigestEmail({ toEmail, expiringSoon = [], movedToTrash = [], language } = {}) {
    const isEn = EN.normalizeEmailLanguage(language) === 'en'
    const to = normalizeEmail(toEmail)
    if (!to) return { skipped: true, reason: 'missing_to_email' }
    if (!expiringSoon.length && !movedToTrash.length) return { skipped: true, reason: 'empty_digest' }

    const subject = isEn
      ? (movedToTrash.length ? EN.SUBJECTS_EN.expiryTrash(movedToTrash.length) : EN.SUBJECTS_EN.expirySoon(expiringSoon.length))
      : movedToTrash.length
      ? `[Mina] ${movedToTrash.length} ${movedToTrash.length === 1 ? 'galerie a expirat' : 'galerii au expirat'}`
      : `[Mina] ${expiringSoon.length} ${expiringSoon.length === 1 ? 'galerie expiră' : 'galerii expiră'} în 7 zile`

    await resend.emails.send({
      from: fromEmail,
      to: [to],
      subject,
      html: (isEn ? EN.buildGalleryExpiryDigestEmailHtmlEn : buildGalleryExpiryDigestEmailHtml)({ expiringSoon, movedToTrash, dashboardUrl }),
    })

    return { skipped: false, email: to }
  }

  return {
    sendGalleryExpiryDigestEmail,
    sendVerificationEmail,
    sendWelcomeEmail,
    sendPaymentSuccessEmail,
    sendSubscriptionCanceledEmail,
    sendPaymentFailedEmail,
    sendDisputeEmail,
    sendContactNotificationEmail,
    sendAdminNoticeEmail,
    sendSelectionFinalizedNotificationEmail,
    sendReviewNotificationEmail,
    sendUnsentSelectionReminderEmail,
    sendGalleryLinkEmail,
  }
}

module.exports = {
  createEmailService,
  buildGalleryExpiryDigestEmailHtml,
  buildReviewNotificationEmailHtml,
}
