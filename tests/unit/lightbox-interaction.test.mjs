import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getNextLightboxControlsVisibility,
  shouldCloseLightboxOnBackdrop,
} from '../../src/modules/galleries/lightbox-interaction.js'

test('pe telefon atingerea fundalului nu închide fotografia', () => {
  assert.equal(shouldCloseLightboxOnBackdrop(true), false)
})

test('pe desktop clickul pe fundal păstrează închiderea familiară', () => {
  assert.equal(shouldCloseLightboxOnBackdrop(false), true)
})

test('clickul pe fotografie comută vizibilitatea controalelor', () => {
  assert.equal(getNextLightboxControlsVisibility(true), false)
  assert.equal(getNextLightboxControlsVisibility(false), true)
})
