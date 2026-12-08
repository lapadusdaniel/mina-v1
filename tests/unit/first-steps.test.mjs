import assert from 'node:assert/strict'
import test from 'node:test'
import { computeFirstSteps, pickStepGallery } from '../../src/modules/onboarding/first-steps.js'

test('a brand-new account has every step open except a confirmed email', () => {
  const state = computeFirstSteps({ emailVerified: true })
  assert.equal(state.doneCount, 1)
  assert.equal(state.nextId, 'brand')
  assert.equal(state.allDone, false)
})

test('brand needs both name and logo; any contact detail counts', () => {
  const half = computeFirstSteps({ brand: { numeBrand: 'Studio Ana' } }).steps
  assert.equal(half.find((s) => s.id === 'brand').done, false)
  const full = computeFirstSteps({ brand: { numeBrand: 'Studio Ana', logoUrl: 'branding/u/logo.png', instagram: '@ana' } }).steps
  assert.equal(full.find((s) => s.id === 'brand').done, true)
  assert.equal(full.find((s) => s.id === 'contacts').done, true)
})

test('galleries in the trash do not count; photos need a gallery with photos', () => {
  const trashOnly = computeFirstSteps({ galleries: [{ status: 'trash', poze: 10 }] }).steps
  assert.equal(trashOnly.find((s) => s.id === 'gallery').done, false)
  const empty = computeFirstSteps({ galleries: [{ status: 'active', poze: 0 }] }).steps
  assert.equal(empty.find((s) => s.id === 'gallery').done, true)
  assert.equal(empty.find((s) => s.id === 'photos').done, false)
})

test('preview and send come from saved flags, or from clients having opened a gallery', () => {
  const flagged = computeFirstSteps({ flags: { previewAt: 1 } }).steps
  assert.equal(flagged.find((s) => s.id === 'preview').done, true)
  assert.equal(flagged.find((s) => s.id === 'send').done, false)
  const seen = computeFirstSteps({ galleries: [{ status: 'active', poze: 5, vizualizari: 3 }] }).steps
  assert.equal(seen.find((s) => s.id === 'preview').done, true)
  assert.equal(seen.find((s) => s.id === 'send').done, true)
})

test('an existing photographer with brand, photos and client views is done', () => {
  const state = computeFirstSteps({
    emailVerified: true,
    brand: { numeBrand: 'Lapadus Daniel Photography', logoUrl: 'x', whatsapp: '07' },
    galleries: [{ status: 'active', poze: 1702, vizualizari: 6 }],
  })
  assert.equal(state.allDone, true)
  assert.equal(state.nextId, null)
})

test('dismissing is remembered', () => {
  assert.equal(computeFirstSteps({ flags: { dismissedAt: 1 } }).dismissed, true)
})

test('the steps act on the right gallery', () => {
  const galleries = [{ id: 'a', poze: 12 }, { id: 'b', poze: 0 }, { id: 'c', status: 'trash', poze: 0 }]
  assert.equal(pickStepGallery(galleries, 'photos').id, 'b')
  assert.equal(pickStepGallery(galleries, 'preview').id, 'a')
  assert.equal(pickStepGallery([], 'send'), null)
})
