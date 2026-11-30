import assert from 'node:assert/strict'
import test from 'node:test'
import {
  REVIEW_DISMISS_COOLDOWN_MS,
  REVIEW_MAX_AUTO_DISMISSALS,
  REVIEW_PROMPT_TRIGGERS as T,
  decideReviewPrompt,
  markReviewPromptDismissed,
  markReviewSubmitted,
  parseReviewPromptState,
  reviewPromptCopy,
  reviewPromptStorageKey,
  validateReviewDraft,
} from '../../src/utils/reviewPrompt.js'

const ON = { allowReviews: true, askReviewAfterDownload: true }
const NOW = 1_800_000_000_000

test('no prompt when reviews are disabled', () => {
  for (const trigger of Object.values(T)) {
    assert.equal(decideReviewPrompt({ trigger, settings: { allowReviews: false }, now: NOW }), null)
  }
})

test('download triggers need askReviewAfterDownload', () => {
  const settings = { allowReviews: true, askReviewAfterDownload: false }
  assert.equal(decideReviewPrompt({ trigger: T.DOWNLOAD_ALL, settings, now: NOW }), null)
  assert.equal(decideReviewPrompt({ trigger: T.DOWNLOAD_SINGLE, settings, now: NOW }), null)
  assert.deepEqual(decideReviewPrompt({ trigger: T.SELECTION_FINALIZED, settings, now: NOW }), { variant: 'modal', trigger: T.SELECTION_FINALIZED })
  assert.deepEqual(decideReviewPrompt({ trigger: T.DOWNLOAD_ALL, settings: ON, now: NOW }), { variant: 'modal', trigger: T.DOWNLOAD_ALL })
})

test('viewing time shows a discreet toast, not a modal', () => {
  assert.deepEqual(decideReviewPrompt({ trigger: T.VIEWING_TIME, settings: ON, now: NOW }), { variant: 'toast', trigger: T.VIEWING_TIME })
})

test('reaching the end of the gallery shows the discreet toast', () => {
  assert.deepEqual(decideReviewPrompt({ trigger: T.GALLERY_END, settings: { allowReviews: true }, now: NOW }), { variant: 'toast', trigger: T.GALLERY_END })
  assert.equal(decideReviewPrompt({ trigger: T.GALLERY_END, settings: ON, now: NOW, shownThisSession: true }), null)
  assert.equal(decideReviewPrompt({ trigger: T.GALLERY_END, settings: ON, state: markReviewSubmitted(null, NOW), now: NOW }), null)
  assert.match(reviewPromptCopy(T.GALLERY_END, { brandName: 'Ana Foto' }).title, /toate fotografiile/)
})

test('only one automatic prompt per visit, manual always works', () => {
  assert.equal(decideReviewPrompt({ trigger: T.DOWNLOAD_ALL, settings: ON, now: NOW, shownThisSession: true }), null)
  assert.deepEqual(decideReviewPrompt({ trigger: T.MANUAL, settings: ON, now: NOW, shownThisSession: true }), { variant: 'modal', trigger: T.MANUAL })
})

test('cooldown after dismissal and stop after repeated dismissals', () => {
  const dismissed = markReviewPromptDismissed(null, NOW)
  assert.equal(dismissed.dismissCount, 1)
  assert.equal(decideReviewPrompt({ trigger: T.SELECTION_FINALIZED, settings: ON, state: dismissed, now: NOW + 1000 }), null)
  assert.ok(decideReviewPrompt({ trigger: T.SELECTION_FINALIZED, settings: ON, state: dismissed, now: NOW + REVIEW_DISMISS_COOLDOWN_MS + 1 }))

  let state = null
  for (let i = 0; i < REVIEW_MAX_AUTO_DISMISSALS; i += 1) state = markReviewPromptDismissed(state, NOW)
  const muchLater = NOW + REVIEW_DISMISS_COOLDOWN_MS * 10
  assert.equal(decideReviewPrompt({ trigger: T.VIEWING_TIME, settings: ON, state, now: muchLater }), null)
  assert.ok(decideReviewPrompt({ trigger: T.MANUAL, settings: ON, state, now: muchLater }))
})

test('never prompt again once a review was submitted', () => {
  const state = markReviewSubmitted(null, NOW)
  assert.equal(decideReviewPrompt({ trigger: T.MANUAL, settings: ON, state, now: NOW }), null)
  assert.equal(decideReviewPrompt({ trigger: T.DOWNLOAD_ALL, settings: ON, state, now: NOW }), null)
})

test('unknown triggers are ignored', () => {
  assert.equal(decideReviewPrompt({ trigger: 'whatever', settings: ON, now: NOW }), null)
})

test('state parsing tolerates garbage', () => {
  assert.deepEqual(parseReviewPromptState('{not json'), parseReviewPromptState(null))
  assert.equal(parseReviewPromptState('{"submitted":true,"dismissCount":-4}').submitted, true)
  assert.equal(parseReviewPromptState('{"submitted":true,"dismissCount":-4}').dismissCount, 0)
  assert.equal(reviewPromptStorageKey(' abc '), 'mina_review_prompt_v1:abc')
})

test('copy mentions the photographer when known', () => {
  assert.match(reviewPromptCopy(T.VIEWING_TIME, { brandName: 'Ana Foto' }).lead, /Ana Foto/)
  assert.ok(reviewPromptCopy(T.DOWNLOAD_ALL).title)
  assert.ok(reviewPromptCopy('manual').title)
})

test('review draft validation', () => {
  assert.equal(validateReviewDraft({ name: '', message: 'Super fotografii!', rating: 5 }).field, 'name')
  assert.equal(validateReviewDraft({ name: 'Ana', message: 'Super fotografii!', rating: 0 }).field, 'rating')
  assert.equal(validateReviewDraft({ name: 'Ana', message: 'scurt', rating: 5 }).field, 'message')
  const ok = validateReviewDraft({ name: '  Ana ', message: '  Fotografii minunate, mulțumim! ', rating: '4' })
  assert.equal(ok.ok, true)
  assert.deepEqual(ok.value, { name: 'Ana', message: 'Fotografii minunate, mulțumim!', rating: 4 })
})
