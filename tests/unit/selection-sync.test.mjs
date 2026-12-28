import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createSelectionSaver, dropMissingPhotos, missingClientDetail, selectionErrorKind, togglePhotoInLists,
} from '../../src/modules/galleries/selection-sync.js'
import { buildSelectionLink, readSelectionLink } from '../../src/modules/galleries/selection-link.js'

const tick = (ms = 5) => new Promise((resolve) => setTimeout(resolve, ms))
const fail = (code, message = 'x') => Object.assign(new Error(message), { code })

test('quick changes are saved one at a time and the newest wins', async () => {
  let active = 0
  const sent = []
  const saver = createSelectionSaver({
    gapMs: 0,
    save: async (job) => { active += 1; assert.equal(active, 1); await tick(); sent.push(job.n); active -= 1 },
  })
  await Promise.all([1, 2, 3, 4].map((n) => saver.push({ key: 'a', n })))
  assert.deepEqual(sent, [1, 4])
})

test('selections of different clients are never merged', async () => {
  const sent = []
  const saver = createSelectionSaver({ gapMs: 0, save: async (job) => { await tick(); sent.push(job.key) } })
  await Promise.all(['a', 'b', 'c'].map((key) => saver.push({ key })))
  assert.deepEqual(sent, ['a', 'b', 'c'])
})

test('a lost connection is tried again once, then reported', async () => {
  let calls = 0
  const flaky = createSelectionSaver({ retryMs: 0, save: async () => { calls += 1; if (calls === 1) throw fail('functions/unavailable') } })
  await flaky.push({ key: 'a' })
  assert.equal(calls, 2)
  let tries = 0
  const dead = createSelectionSaver({ retryMs: 0, save: async () => { tries += 1; throw fail('functions/unavailable') } })
  await assert.rejects(dead.push({ key: 'a' }))
  assert.equal(tries, 2)
})

test('a refused save is not repeated and later saves still work', async () => {
  let calls = 0
  const saver = createSelectionSaver({ save: async () => { calls += 1; if (calls === 1) throw fail('functions/permission-denied') } })
  await assert.rejects(saver.push({ key: 'a' }))
  await saver.push({ key: 'a' })
  assert.equal(calls, 2)
})

test('a failed save rides along with the newer one', async () => {
  let calls = 0
  const saver = createSelectionSaver({ gapMs: 0, save: async () => { calls += 1; await tick(); if (calls === 1) throw fail('functions/unavailable') } })
  await Promise.all([saver.push({ key: 'a' }), saver.push({ key: 'a' })])
  assert.equal(calls, 2)
})

test('error kinds match what the server sends', () => {
  assert.equal(selectionErrorKind(fail('functions/permission-denied', 'Această selecție aparține altei sesiuni de client.')), 'taken')
  assert.equal(selectionErrorKind(fail('functions/permission-denied', 'Galeria nu permite selecții în acest moment.')), 'closed')
  assert.equal(selectionErrorKind(fail('functions/failed-precondition')), 'sent')
  assert.equal(selectionErrorKind(new Error('offline')), 'network')
})

test('photos are switched, forced, and deleted ones left out', () => {
  const lists = [{ id: 'x', keys: ['a'] }, { id: 'y', keys: ['a'] }]
  assert.deepEqual(togglePhotoInLists(lists, 'x', 'b')[0].keys, ['a', 'b'])
  assert.deepEqual(togglePhotoInLists(lists, 'x', 'a')[0].keys, [])
  assert.deepEqual(togglePhotoInLists(lists, 'x', 'a', true)[0].keys, ['a'])
  assert.deepEqual(togglePhotoInLists(lists, 'x', 'a')[1].keys, ['a'])
  assert.deepEqual(dropMissingPhotos([{ id: 'x', keys: ['a', 'b'] }], new Set(['b']))[0].keys, ['b'])
  assert.deepEqual(dropMissingPhotos(lists, new Set()), lists)
})

test('required details are checked', () => {
  assert.equal(missingClientDetail({}, { email: true }), 'email')
  assert.equal(missingClientDetail({ clientEmail: 'nu-e-email' }, {}), 'email-invalid')
  assert.equal(missingClientDetail({ clientEmail: 'a@b.ro' }, { email: true, phone: true }), 'phone')
  assert.equal(missingClientDetail({ clientEmail: 'a@b.ro' }, { email: true }), '')
})

test('the personal link keeps the name and the key', () => {
  const token = 't'.repeat(72)
  const link = buildSelectionLink('https://x.ro/g/nunta?st=1#old', 'Ștefania Ană', token)
  assert.ok(link.startsWith('https://x.ro/g/nunta?st=1#selectie='))
  assert.deepEqual(readSelectionLink(new URL(link).hash), { name: 'Ștefania Ană', token })
  assert.equal(readSelectionLink('#selectie=%%%'), null)
  assert.equal(readSelectionLink('#altceva'), null)
})
