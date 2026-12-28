import assert from 'node:assert/strict'
import test from 'node:test'

import {
  effectiveStorageDuration,
  getExpiryDateBounds,
  getStorageDurationOptions,
  resolveStoreUntil,
} from '../../src/utils/galleryExpiry.js'

const NOW = new Date('2026-12-01T10:00:00.000Z')
const day = (iso) => iso.slice(0, 10)

test('Free alege 1 sau 3 luni; cu abonament 1, 3, 12 luni sau fără expirare', () => {
  assert.deepEqual(getStorageDurationOptions(false).map((o) => o.key), ['1month', '3months'])
  assert.deepEqual(getStorageDurationOptions(true).map((o) => o.key), ['1month', '3months', '1year', 'unlimited'])
  assert.equal(effectiveStorageDuration('', false), '3months')
  assert.equal(effectiveStorageDuration('', true), 'unlimited')
  assert.equal(effectiveStorageDuration('unlimited', false), '3months')
})

test('implicit: 3 luni de azi pe Free, fără expirare cu abonament', () => {
  assert.equal(day(resolveStoreUntil({ storageDuration: '', storeUntil: '' }, NOW)), '2027-03-01')
  assert.equal(resolveStoreUntil({ storageDuration: '', storeUntil: '', isPaid: true }, NOW), null)
  assert.equal(day(resolveStoreUntil({ storageDuration: '1year', isPaid: true }, NOW)), '2027-12-01')
})

test('o dată aleasă manual: plafonată la 3 luni pe Free, păstrată cu abonament', () => {
  assert.equal(day(resolveStoreUntil({ storeUntil: '2030-01-01' }, NOW)), '2027-03-01')
  assert.equal(day(resolveStoreUntil({ storeUntil: '2030-01-01', isPaid: true }, NOW)), '2030-01-01')
})

test('o dată din trecut revine la perioada aleasă', () => {
  assert.equal(day(resolveStoreUntil({ storageDuration: '1month', storeUntil: '2026-01-01' }, NOW)), '2027-01-01')
})

test('selectorul de dată începe de mâine și are maximum doar pe Free', () => {
  assert.deepEqual(getExpiryDateBounds(NOW), { min: '2026-12-02', max: '2027-03-01' })
  assert.deepEqual(getExpiryDateBounds(NOW, true), { min: '2026-12-02', max: undefined })
})
