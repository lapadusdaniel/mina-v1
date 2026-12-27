'use strict'

// Emails to the Mina inbox about money events, in Romanian like the admin panel.
// Until now only the photographer heard about a failed or disputed payment, and
// an invoice SmartBill refused was visible only in the server logs.

const STRIPE_DASHBOARD = 'https://dashboard.stripe.com'

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function formatAmount(minorUnits, currency) {
  if (minorUnits === null || minorUnits === undefined || !Number.isFinite(Number(minorUnits))) return ''
  const code = String(currency || 'ron').toUpperCase()
  return `${(Number(minorUnits) / 100).toFixed(2).replace('.', ',')} ${code === 'RON' ? 'lei' : code}`
}

const planLabel = (name) => {
  const raw = String(name || '').trim()
  if (/studio|unlimited|nelimitat/i.test(raw)) return 'Nelimitat'
  if (/esen[tț]ial|start/i.test(raw)) return 'Start'
  return raw
}

/** What happened, in words; null when the event needs no email. */
function describe(event, errorMessage) {
  const object = event?.data?.object || {}
  const invoiceEvent = event?.type === 'checkout.session.completed' || event?.type === 'invoice.paid'
  if (errorMessage) {
    return invoiceEvent
      ? {
          title: 'Factură neemisă',
          text: 'Clientul a plătit, dar Mina nu a terminat procesarea și e posibil ca factura SmartBill să nu fi fost emisă. Stripe reîncearcă automat. Dacă factura nu apare în SmartBill până mâine, emite-o de mână.',
          amount: formatAmount(object.amount_total ?? object.amount_paid, object.currency),
        }
      : { title: 'Eveniment Stripe neprocesat', text: `Mina nu a putut procesa „${event?.type || '?'}”. Stripe reîncearcă automat.`, amount: '' }
  }
  switch (event?.type) {
    case 'checkout.session.completed':
      return {
        title: String(object.metadata?.type || '').toLowerCase() === 'addon' ? 'Spațiu suplimentar cumpărat' : 'Abonament nou',
        text: 'Plata a intrat și factura a fost emisă.',
        amount: formatAmount(object.amount_total, object.currency),
      }
    case 'customer.subscription.deleted':
      return { title: 'Abonament încheiat', text: 'Abonamentul s-a oprit și nu se mai fac plăți.', amount: '' }
    case 'invoice.payment_failed':
      return {
        title: 'Plată eșuată',
        text: 'Clientul a primit email cu linkul de plată.',
        amount: formatAmount(object.amount_due, object.currency),
      }
    case 'charge.dispute.created':
      return {
        title: 'Plată contestată la bancă',
        text: 'Răspunde în Stripe înainte de termenul afișat acolo, altfel banii se întorc la client.',
        amount: formatAmount(object.amount, object.currency),
      }
    default:
      return null
  }
}

function buildBillingAlert({ event, email = '', planName = '', errorMessage = '' }) {
  const info = describe(event, errorMessage)
  if (!info) return null
  const rows = [
    ['Client', email || 'necunoscut'],
    ['Plan', planLabel(planName)],
    ['Sumă', info.amount],
    ['Eroare', String(errorMessage || '').slice(0, 300)],
  ].filter(([, value]) => value)
  const mode = event?.livemode === false ? '/test' : ''
  return {
    subject: `[Mina] ${info.title}: ${email || 'client necunoscut'}`,
    html: `
    <div style="font-family:Arial,sans-serif;color:#2b2a28;font-size:14px;line-height:1.6">
      <p><strong>${escapeHtml(info.title)}</strong></p>
      <p>${escapeHtml(info.text)}</p>
      <table style="border-collapse:collapse">${rows.map(([label, value]) => `
        <tr><td style="padding:4px 16px 4px 0;color:#7d776f">${label}</td><td style="padding:4px 0">${escapeHtml(value)}</td></tr>`).join('')}
      </table>
      <p><a href="${STRIPE_DASHBOARD}${mode}/events/${encodeURIComponent(event?.id || '')}">Deschide în Stripe</a></p>
    </div>`,
  }
}

module.exports = { buildBillingAlert }
