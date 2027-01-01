const { isRomania } = require('./billing-details.service')

const SMARTBILL_API_BASE = 'https://ws.smartbill.ro/SBORO/api'
const DEFAULT_CURRENCY = 'RON'
const DEFAULT_UNIT = 'serv'
const DEFAULT_TAX_NAME = 'Normala'
const DEFAULT_TAX_PERCENTAGE = 21
const DEFAULT_ISSUER_IS_TAX_PAYER = false

function sanitizeString(value, maxLen = 255) {
  return String(value || '').trim().slice(0, maxLen)
}

function toNumber(value, fallback = 0) {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : fallback
}

function toBoolean(value, fallback = false) {
  if (typeof value === 'boolean') return value
  const normalized = String(value ?? '').trim().toLowerCase()
  if (['1', 'true', 'yes', 'da'].includes(normalized)) return true
  if (['0', 'false', 'no', 'nu'].includes(normalized)) return false
  return fallback
}

function formatDate(value) {
  const date = value instanceof Date ? value : new Date(value || Date.now())
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function normalizeCountry(value) {
  const raw = sanitizeString(value || 'Romania', 100)
  return raw || 'Romania'
}

function normalizeEmail(value) {
  return sanitizeString(value, 190).toLowerCase()
}

class SmartBillService {
  constructor({
    username = process.env.SMARTBILL_USERNAME,
    token = process.env.SMARTBILL_TOKEN,
    cif = process.env.SMARTBILL_CIF,
    seriesName = process.env.SMARTBILL_SERIES_NAME,
    baseUrl = process.env.SMARTBILL_API_BASE,
    issuerIsTaxPayer = process.env.SMARTBILL_IS_TAX_PAYER,
    taxName = process.env.SMARTBILL_TAX_NAME,
    taxPercentage = process.env.SMARTBILL_TAX_PERCENTAGE,
  } = {}) {
    this.username = sanitizeString(username, 190)
    this.token = sanitizeString(token, 300)
    this.cif = sanitizeString(cif, 32)
    this.seriesName = sanitizeString(seriesName, 32)
    this.baseUrl = sanitizeString(baseUrl || SMARTBILL_API_BASE, 120)
    this.issuerIsTaxPayer = toBoolean(issuerIsTaxPayer, DEFAULT_ISSUER_IS_TAX_PAYER)
    this.taxName = sanitizeString(taxName || DEFAULT_TAX_NAME, 32)

    const parsedTax = toNumber(taxPercentage, DEFAULT_TAX_PERCENTAGE)
    this.taxPercentage = Number.isFinite(parsedTax) ? parsedTax : DEFAULT_TAX_PERCENTAGE
  }

  hasCredentials() {
    return Boolean(this.username && this.token && this.cif && this.seriesName)
  }

  buildAuthHeader() {
    const raw = `${this.username}:${this.token}`
    return `Basic ${Buffer.from(raw).toString('base64')}`
  }

  normalizeBillingDetails(billingDetails = {}) {
    const type = String(billingDetails.type || 'individual').toLowerCase() === 'business'
      ? 'business'
      : 'individual'

    return {
      type,
      name: sanitizeString(billingDetails.name, 160),
      address: sanitizeString(billingDetails.address, 220),
      city: sanitizeString(billingDetails.city, 100),
      county: sanitizeString(billingDetails.county, 100),
      country: normalizeCountry(billingDetails.country),
      cui: type === 'business' ? sanitizeString(billingDetails.cui, 32).toUpperCase() : '',
      regCom: type === 'business' ? sanitizeString(billingDetails.regCom, 64).toUpperCase() : '',
    }
  }

  normalizeLineItems(paymentData = {}) {
    const currency = sanitizeString(paymentData.currency || DEFAULT_CURRENCY, 8).toUpperCase() || DEFAULT_CURRENCY
    const rawLineItems = Array.isArray(paymentData.lineItems) ? paymentData.lineItems : []

    const fallbackAmount = Number(toNumber(paymentData.amount, 0).toFixed(2))
    const fallbackName = sanitizeString(paymentData.description || 'Abonament Mina', 180)

    const sourceItems = rawLineItems.length
      ? rawLineItems
      : [{ name: fallbackName, quantity: 1, unitPrice: fallbackAmount }]

    return sourceItems.map((item) => {
      const quantity = Math.max(1, toNumber(item.quantity, 1))
      const unitPriceRaw = item.unitPrice ?? item.price ?? fallbackAmount
      const unitPrice = Number(toNumber(unitPriceRaw, 0).toFixed(2))

      const normalizedItem = {
        name: sanitizeString(item.name || fallbackName, 180),
        quantity,
        measuringUnitName: sanitizeString(item.measuringUnitName || item.unit || DEFAULT_UNIT, 20) || DEFAULT_UNIT,
        currency,
        price: unitPrice,
        isService: true,
        saveToDb: false,
      }

      if (this.issuerIsTaxPayer) {
        normalizedItem.isTaxIncluded = true
        normalizedItem.taxName = this.taxName
        normalizedItem.taxPercentage = this.taxPercentage
      }

      return normalizedItem
    })
  }

  buildInvoicePayload(billingDetails, paymentData = {}) {
    const customer = this.normalizeBillingDetails(billingDetails)

    if (!customer.name) {
      throw new Error('SmartBill: billingDetails.name este obligatoriu')
    }
    if (!customer.address) {
      throw new Error('SmartBill: billingDetails.address este obligatoriu')
    }

    if (customer.type === 'business') {
      if (!customer.cui) throw new Error('SmartBill: CUI este obligatoriu pentru persoane juridice')
      if (!customer.regCom && isRomania(customer.country)) throw new Error('SmartBill: RegCom este obligatoriu pentru persoane juridice')
    }

    const customerEmail = normalizeEmail(paymentData.customerEmail || paymentData.email)
    if (!customerEmail) {
      throw new Error('SmartBill: client email este obligatoriu pentru trimiterea facturii pe email')
    }

    const products = this.normalizeLineItems(paymentData)

    const issueDate = formatDate(paymentData.issueDate || Date.now())
    const dueDate = formatDate(paymentData.dueDate || issueDate)

    const client = {
      name: customer.name,
      email: customerEmail,
      address: customer.address,
      city: customer.city,
      county: customer.county,
      country: customer.country,
      saveToDb: true,
      isTaxPayer: customer.type === 'business',
    }

    if (customer.type === 'business') {
      client.vatCode = customer.cui
      if (customer.regCom) client.regCom = customer.regCom
    }

    const payload = {
      companyVatCode: this.cif,
      client,
      issueDate,
      dueDate,
      seriesName: this.seriesName,
      sendEmail: true,
      useStock: false,
      isDraft: false,
      currency: products[0]?.currency || DEFAULT_CURRENCY,
      // Foreign-currency invoices go out in English; SmartBill applies the BNR rate.
      language: (products[0]?.currency || DEFAULT_CURRENCY) === 'RON' ? 'RO' : 'EN',
      products,
    }

    // Every Mina invoice follows a payment Stripe already collected by card, so it
    // is issued as paid (collected). `markAsPaid: false` leaves it unpaid.
    if (paymentData.markAsPaid !== false) {
      const total = Number(products.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2))
      if (total > 0) {
        payload.payment = { value: total, type: 'Card online', isCash: false }
        payload.paymentDate = formatDate(paymentData.paidAt || issueDate)
      }
    }

    const observation = sanitizeString(paymentData.description, 500)
    if (observation) {
      payload.observations = observation
    }

    return payload
  }

  async requestInvoice(payload) {
    const response = await fetch(`${this.baseUrl}/invoice`, {
      method: 'POST',
      headers: {
        Authorization: this.buildAuthHeader(),
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    })

    const bodyText = await response.text()
    let body

    try {
      body = bodyText ? JSON.parse(bodyText) : {}
    } catch (err) {
      body = { raw: bodyText }
    }

    if (!response.ok) {
      const apiMessage =
        body?.errorText ||
        body?.error ||
        body?.message ||
        bodyText ||
        `HTTP ${response.status}`

      const error = new Error(`SmartBill invoice failed (${response.status}): ${apiMessage}`)
      error.status = response.status
      error.response = body
      error.requestPayload = payload
      error.apiMessage = String(apiMessage || '')
      throw error
    }

    return { body, payload }
  }

  buildInvoicePdfQueries(series, number) {
    const cleanSeries = sanitizeString(series, 32)
    const cleanNumber = sanitizeString(number, 32)
    const rawCif = sanitizeString(this.cif, 32).toUpperCase()
    const digitsCif = rawCif.replace(/[^0-9]/g, '')
    const roCif = digitsCif ? `RO${digitsCif}` : ''

    const cifCandidates = Array.from(
      new Set(
        [rawCif, digitsCif, roCif].filter(Boolean)
      )
    )

    const queries = []

    for (const cifCandidate of cifCandidates) {
      queries.push({ cif: cifCandidate, seriesname: cleanSeries, number: cleanNumber })
      queries.push({ cif: cifCandidate, seriesName: cleanSeries, number: cleanNumber })
      queries.push({ companyVatCode: cifCandidate, seriesname: cleanSeries, number: cleanNumber })
      queries.push({ companyVatCode: cifCandidate, seriesName: cleanSeries, number: cleanNumber })
    }

    // Some SmartBill accounts infer the active company from Basic Auth without cif/companyVatCode.
    queries.push({ seriesname: cleanSeries, number: cleanNumber })
    queries.push({ seriesName: cleanSeries, number: cleanNumber })

    return queries
  }

  parseSmartBillError(status, bodyText) {
    let body

    try {
      body = bodyText ? JSON.parse(bodyText) : {}
    } catch (err) {
      body = { raw: bodyText }
    }

    const apiMessage =
      body?.errorText ||
      body?.error ||
      body?.message ||
      bodyText ||
      `HTTP ${status}`

    const error = new Error(`SmartBill PDF failed (${status}): ${apiMessage}`)
    error.status = status
    error.response = body
    error.apiMessage = String(apiMessage || '')
    return error
  }

  async requestInvoicePdf(series, number) {
    const cleanSeries = sanitizeString(series, 32)
    const cleanNumber = sanitizeString(number, 32)

    if (!cleanSeries || !cleanNumber) {
      throw new Error('SmartBill PDF: series și number sunt obligatorii')
    }

    const queries = this.buildInvoicePdfQueries(cleanSeries, cleanNumber)
    let lastError = null

    for (const queryObject of queries) {
      const queryString = new URLSearchParams(queryObject).toString()
      const requestUrl = `${this.baseUrl}/invoice/pdf?${queryString}`

      try {
        const response = await fetch(requestUrl, {
          method: 'GET',
          headers: {
            Authorization: this.buildAuthHeader(),
            Accept: 'application/pdf, application/json',
          },
        })

        const contentType = String(response.headers.get('content-type') || '').toLowerCase()

        // SmartBill can return a valid PDF payload with an incorrect JSON content-type.
        // Always inspect the binary magic bytes first when status is 2xx.
        const arrayBuffer = await response.arrayBuffer()
        const buffer = Buffer.from(arrayBuffer)
        const pdfMagic = buffer.toString('utf8', 0, 4)
        if (response.ok && buffer.length > 4 && pdfMagic === '%PDF') {
          return {
            buffer,
            contentType: 'application/pdf',
          }
        }

        if (response.ok && contentType.includes('application/pdf') && buffer.length > 0) {
          return {
            buffer,
            contentType: 'application/pdf',
          }
        }

        const bodyText = buffer.toString('utf8')
        const error = this.parseSmartBillError(response.status, bodyText)
        error.requestUrl = requestUrl
        lastError = error
      } catch (err) {
        const wrapped = new Error(`SmartBill PDF request error: ${err?.message || String(err)}`)
        wrapped.requestUrl = requestUrl
        lastError = wrapped
      }
    }

    if (lastError) {
      throw lastError
    }
    throw new Error('SmartBill PDF request failed')
  }

  buildInvoiceResult(body) {
    const series = sanitizeString(
      body?.series || body?.seriesName || body?.numberSeries || body?.invoice?.series || this.seriesName,
      32
    )
    const number = sanitizeString(
      body?.number || body?.invoiceNumber || body?.numberString || body?.invoice?.number,
      32
    )
    const url = sanitizeString(
      body?.url || body?.invoiceUrl || body?.documentUrl || body?.invoice?.url,
      500
    )

    if (!number) {
      const error = new Error('SmartBill response missing invoice number')
      error.response = body
      throw error
    }

    return {
      series: series || this.seriesName,
      number,
      url: url || null,
      raw: body,
    }
  }

  isEmailServerMissingError(err) {
    const message = String(err?.apiMessage || err?.message || '').toLowerCase()
    return message.includes('server-ul de email nu a fost configurat')
      || message.includes('serverul de email nu a fost configurat')
  }

  async issueInvoice(billingDetails, paymentData = {}) {
    if (!this.hasCredentials()) {
      throw new Error('SmartBill credentials missing (SMARTBILL_USERNAME, SMARTBILL_TOKEN, SMARTBILL_CIF, SMARTBILL_SERIES_NAME)')
    }

    const payload = this.buildInvoicePayload(billingDetails, paymentData)

    try {
      const { body } = await this.requestInvoice(payload)
      const result = this.buildInvoiceResult(body)
      return {
        ...result,
        sentEmail: true,
      }
    } catch (err) {
      if (!this.isEmailServerMissingError(err)) {
        throw err
      }

      const fallbackPayload = {
        ...payload,
        sendEmail: false,
      }

      const { body } = await this.requestInvoice(fallbackPayload)
      const result = this.buildInvoiceResult(body)

      return {
        ...result,
        sentEmail: false,
        warning: 'SmartBill email server not configured. Invoice created without automatic email.',
      }
    }
  }

  async downloadInvoicePdf({ series, number } = {}) {
    if (!this.hasCredentials()) {
      throw new Error('SmartBill credentials missing (SMARTBILL_USERNAME, SMARTBILL_TOKEN, SMARTBILL_CIF, SMARTBILL_SERIES_NAME)')
    }
    return this.requestInvoicePdf(series, number)
  }
}

const smartBillService = new SmartBillService()

module.exports = {
  SmartBillService,
  smartBillService,
}
