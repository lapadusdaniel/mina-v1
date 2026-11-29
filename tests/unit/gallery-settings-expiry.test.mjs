import assert from 'node:assert/strict'
import test from 'node:test'

import { resolveStoreUntil, getExpiryDateBounds } from '../../src/utils/galleryExpiry.js'

const NOW = new Date('2026-12-01T10:00:00.000Z')

test('implicit 3 luni de azi, nu de la data evenimentului', () => {
  const iso = resolveStoreUntil({ storageDuration: '', storeUntil: '' }, NOW)
  assert.equal(iso.slice(0, 10), '2027-03-01')
})

test('o dată aleasă manual peste un an este plafonată', () => {
  const iso = resolveStoreUntil({ storageDuration: '3months', storeUntil: '2030-01-01' }, NOW)
  assert.equal(iso.slice(0, 10), '2027-12-01')
})

test('o dată din trecut revine la perioada aleasă', () => {
  const iso = resolveStoreUntil({ storageDuration: '6months', storeUntil: '2026-01-01' }, NOW)
  assert.equal(iso.slice(0, 10), '2027-06-01')
})

test('selectorul de dată permite de mâine până la un an', () => {
  assert.deepEqual(getExpiryDateBounds(NOW), { min: '2026-12-02', max: '2027-12-01' })
})
