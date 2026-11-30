import React, { useEffect, useState } from 'react'
import { tt } from '../i18n'
import { Download, FileText, RefreshCw } from 'lucide-react'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import './BillingHistory.css'

const { billing: billingService } = getAppServices()

function formatDate(value) {
  if (!(value instanceof Date)) return '—'
  return new Intl.DateTimeFormat('ro-RO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(value)
}

function formatAmount(value, currency = 'RON') {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return new Intl.NumberFormat('ro-RO', {
    style: 'currency',
    currency: String(currency || 'RON').toUpperCase(),
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value))
}

function formatSeriesNumber(invoice) {
  const series = String(invoice?.series || '').trim()
  const number = String(invoice?.number || invoice?.id || '').trim()
  if (!series && !number) return '—'
  if (!series) return number
  if (!number) return series
  return `${series}/${number}`
}

function base64ToBlob(base64, contentType = 'application/pdf') {
  const clean = String(base64 || '').trim()
  const binaryString = window.atob(clean)
  const bytes = new Uint8Array(binaryString.length)
  for (let i = 0; i < binaryString.length; i += 1) {
    bytes[i] = binaryString.charCodeAt(i)
  }
  return new Blob([bytes], { type: contentType })
}

function BillingHistory({ user }) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [invoices, setInvoices] = useState([])
  const [downloadingInvoiceId, setDownloadingInvoiceId] = useState('')

  const loadInvoices = async () => {
    if (!user?.uid) return
    setLoading(true)
    setError('')

    try {
      const rows = await billingService.getInvoices(user.uid, { limit: 60 })
      setInvoices(rows)
    } catch (err) {
      console.error('Eroare încărcare istoric facturi:', err)
      setError(tt('billhist.nu_pot_incarca_facturile_in'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!user?.uid) {
      setInvoices([])
      return
    }
    loadInvoices()
  }, [user?.uid])

  const handleDownloadFallback = async (invoice) => {
    const invoiceId = String(invoice?.id || '').trim()
    if (!invoiceId) {
      setError(tt('billhist.factura_nu_are_un_identificator'))
      return
    }

    setError('')
    setDownloadingInvoiceId(invoiceId)

    try {
      const result = await billingService.downloadInvoicePdf({ invoiceId })
      const blob = base64ToBlob(result.pdfBase64, result.contentType || 'application/pdf')
      const objectUrl = window.URL.createObjectURL(blob)

      const link = document.createElement('a')
      link.href = objectUrl
      link.download = result.filename || `factura-${invoiceId}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()

      window.URL.revokeObjectURL(objectUrl)
    } catch (err) {
      console.error('Eroare download PDF factură:', err)
      setError(err?.message || tt('billhist.nu_pot_descarca_factura_pdf'))
    } finally {
      setDownloadingInvoiceId('')
    }
  }

  return (
    <section className="bill-history-card">
      <div className="bill-history-head">
        <div>
          <h3>{tt('billhist.istoric_facturare')}</h3>
          <p>{tt('billhist.facturile_emise_pentru_abonamentele_tale')}</p>
        </div>
        <button
          type="button"
          className="bill-history-refresh"
          onClick={loadInvoices}
          disabled={loading}
          aria-label={tt('billhist.actualizeaza_istoric_facturi')}
        >
          <RefreshCw size={14} />
          {loading ? tt('billhist.se_incarca') : tt('billhist.actualizeaza')}
        </button>
      </div>

      {error && <p className="bill-history-error">{error}</p>}

      {loading && invoices.length === 0 ? (
        <p className="bill-history-muted">{tt('billhist.se_incarca_facturile')}</p>
      ) : invoices.length === 0 ? (
        <div className="bill-history-empty">
          <FileText size={16} />
          <p>{tt('billhist.nu_ai_nicio_factura_emisa')}</p>
        </div>
      ) : (
        <div className="bill-history-table-wrap">
          <table className="bill-history-table">
            <thead>
              <tr>
                <th>{tt('billhist.data')}</th>
                <th>{tt('billhist.serie_numar')}</th>
                <th>{tt('billhist.suma')}</th>
                <th>{tt('billhist.actiuni')}</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((invoice) => {
                const pdfUrl = String(invoice?.url || '').trim()
                const isDownloading = downloadingInvoiceId === invoice.id
                return (
                  <tr key={invoice.id}>
                    <td>{formatDate(invoice.createdAt)}</td>
                    <td>{formatSeriesNumber(invoice)}</td>
                    <td>{formatAmount(invoice.amount, invoice.currency)}</td>
                    <td>
                      {pdfUrl ? (
                        <a
                          href={pdfUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="bill-history-download"
                          title={tt('billhist.deschide_factura_pdf')}
                        >
                          <Download size={14} />
                          Download PDF
                        </a>
                      ) : (
                        <button
                          type="button"
                          className="bill-history-download bill-history-download-fallback"
                          onClick={() => handleDownloadFallback(invoice)}
                          disabled={isDownloading}
                        >
                          <Download size={14} />
                          {isDownloading ? tt('billhist.se_descarca') : tt('billhist.genereaza_pdf')}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default BillingHistory
