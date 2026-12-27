'use strict'

// Official BNR rates for Admin → Financiar. Kept for 6 hours; on failure the
// last known rates (or null) are returned, so the panel never waits on BNR.

const BNR_URL = 'https://curs.bnr.ro/nbrfxrates.xml'
const MAX_AGE_MS = 6 * 60 * 60 * 1000

function parseBnrRates(xml) {
  const read = (currency) => {
    const value = Number(String(xml || '').match(new RegExp(`<Rate currency="${currency}">([\\d.]+)</Rate>`))?.[1])
    return Number.isFinite(value) && value > 0 ? value : null
  }
  const usd = read('USD')
  const eur = read('EUR')
  if (!usd || !eur) return null
  return { usd, eur, date: String(xml).match(/<Cube date="([\d-]+)"/)?.[1] || '' }
}

function createExchangeRates({ fetchImpl = fetch, now = Date.now } = {}) {
  let cached = null
  let cachedAt = 0
  return async function getExchangeRates() {
    if (cached && now() - cachedAt < MAX_AGE_MS) return cached
    try {
      const response = await fetchImpl(BNR_URL, { signal: AbortSignal.timeout(3000) })
      const rates = response.ok ? parseBnrRates(await response.text()) : null
      if (rates) {
        cached = rates
        cachedAt = now()
      }
    } catch {
      // Keep the last known rates.
    }
    return cached
  }
}

module.exports = { createExchangeRates, parseBnrRates }
