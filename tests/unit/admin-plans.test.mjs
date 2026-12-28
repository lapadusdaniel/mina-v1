import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'
import { describeAdminAction, effectivePlan, staleStorageCheckDays } from '../../src/modules/admin/admin-stats.js'
import { __workerTestables } from '../../worker/r2-worker.js'

const require = createRequire(import.meta.url)
const { recordAdminAction, setAdminRole, setManualPlan } = require('../../functions/src/services/admin-plans.service.js')
const { buildBillingAlert } = require('../../functions/src/services/billing-alerts.service.js')

function setup() {
  const docs = new Map([['users/ana', { role: 'user', brandName: 'Ana' }]])
  const db = {
    doc: (path) => ({
      set: async (data) => docs.set(path, { ...docs.get(path), ...data }),
      delete: async () => docs.delete(path),
    }),
    collection: (name) => ({ add: async (data) => docs.set(`${name}/${docs.size}`, data) }),
  }
  const auth = {
    getUser: async (uid) => {
      if (uid === 'gone') throw Object.assign(new Error('x'), { code: 'auth/user-not-found' })
      return { uid, email: `${uid}@Exemplu.ro`, disabled: uid === 'blocked' }
    },
  }
  return { docs, deps: { adminUid: 'boss', db, auth, serverTimestamp: () => 'now' } }
}

test('a manual plan is saved and can be removed', async () => {
  const { docs, deps } = setup()
  await setManualPlan({ ...deps, uid: 'ana', plan: 'Studio' })
  assert.equal(docs.get('adminOverrides/ana').plan, 'Studio')
  await setManualPlan({ ...deps, uid: 'ana', plan: null })
  assert.equal(docs.has('adminOverrides/ana'), false)
  for (const plan of ['Free', 'x', undefined, '']) {
    await assert.rejects(setManualPlan({ ...deps, uid: 'ana', plan }), { code: 'invalid-argument' })
  }
  await assert.rejects(setManualPlan({ ...deps, uid: 'gone', plan: 'Studio' }), { code: 'not-found' })
})

test('promoting needs the exact email; own role and suspended accounts are refused', async () => {
  const { docs, deps } = setup()
  await assert.rejects(setAdminRole({ ...deps, uid: 'ana', isAdmin: true, confirmEmail: '' }), { code: 'failed-precondition' })
  await assert.rejects(setAdminRole({ ...deps, uid: 'boss', isAdmin: false }), { code: 'failed-precondition' })
  await assert.rejects(setAdminRole({ ...deps, uid: 'blocked', isAdmin: true, confirmEmail: 'blocked@exemplu.ro' }), { code: 'failed-precondition' })
  await assert.rejects(setAdminRole({ ...deps, uid: 'ana', isAdmin: 'true', confirmEmail: 'ana@exemplu.ro' }), { code: 'invalid-argument' })
  assert.equal(docs.get('users/ana').role, 'user')
  await setAdminRole({ ...deps, uid: 'ana', isAdmin: true, confirmEmail: ' ANA@exemplu.ro ' })
  assert.deepEqual([docs.get('users/ana').role, docs.get('users/ana').isAdmin, docs.get('users/ana').brandName], ['admin', true, 'Ana'])
  await setAdminRole({ ...deps, uid: 'ana', isAdmin: false })
  assert.deepEqual([docs.get('users/ana').role, docs.get('users/ana').isAdmin], ['user', false])
})

test('history lines say what happened', async () => {
  const { docs, deps } = setup()
  const entry = await recordAdminAction({ ...deps, adminEmail: 'boss@exemplu.ro', action: 'plan', targetUid: 'ana', targetEmail: 'ana@exemplu.ro', detail: 'Studio' })
  assert.equal([...docs.values()].at(-1).createdAt, 'now')
  assert.equal(describeAdminAction(entry), 'Plan manual Studio: ana@exemplu.ro')
  assert.equal(describeAdminAction({ ...entry, detail: '' }), 'Plan manual scos: ana@exemplu.ro')
  assert.equal(describeAdminAction({ action: 'delete', targetUid: 'abcdefghijk' }), 'Cont șters definitiv: abcdefgh')
})

test('panel: the highest plan applies', () => {
  assert.equal(effectivePlan('Esențial', 'Studio'), 'Studio')
  assert.equal(effectivePlan('Free', 'Esențial'), 'Esențial')
  assert.equal(effectivePlan('Studio', 'Free'), 'Studio')
  assert.equal(effectivePlan(null, 'Free'), 'Free')
})

test('storage check is reported only after two days', () => {
  const now = Date.parse('2026-12-27T12:00:00Z')
  assert.equal(staleStorageCheckDays('2026-12-26T01:00:00Z', now), null)
  assert.equal(staleStorageCheckDays('2026-12-24T01:00:00Z', now), 3)
  assert.equal(staleStorageCheckDays(null, now), null)
})

test('worker: a manual plan never lowers the paid one', async (t) => {
  const realFetch = globalThis.fetch
  t.after(() => { globalThis.fetch = realFetch })
  const resolve = async (manual, paid) => {
    globalThis.fetch = async (url) => {
      const isOverride = String(url).includes('adminOverrides')
      if (isOverride && !manual) return new Response('{}', { status: 404 })
      const fields = isOverride
        ? { plan: { stringValue: manual } }
        : { status: { stringValue: 'active' }, metadata: { mapValue: { fields: { plan: { stringValue: paid || 'Free' } } } } }
      return Response.json(isOverride ? { fields } : { documents: paid ? [{ fields }] : [] })
    }
    return __workerTestables.resolveUserPlan({ uid: 'ana', idToken: 't', env: { FIREBASE_PROJECT_ID: 'p' } })
  }
  assert.equal(await resolve('Esențial', 'Studio'), 'Studio')
  assert.equal(await resolve('Free', 'Esential'), 'Esential')
  assert.equal(await resolve('Studio', 'Esential'), 'Studio')
  assert.equal(await resolve('Esențial', null), 'Esential')
  assert.equal(await resolve(null, null), 'Free')
})

test('billing alerts: right words, amounts and escaping', () => {
  const event = (type, object) => ({ id: 'evt_1', type, data: { object } })
  const paid = buildBillingAlert({ event: event('checkout.session.completed', { amount_total: 4500, currency: 'ron' }), email: 'ana@exemplu.ro', planName: 'Mina Pro (500 GB)' })
  assert.equal(paid.subject, '[Mina] Abonament nou: ana@exemplu.ro')
  assert.match(paid.html, /45,00 lei/)
  assert.match(buildBillingAlert({ event: event('invoice.payment_failed', { amount_due: 500, currency: 'eur' }) }).html, /5,00 EUR/)
  assert.match(buildBillingAlert({ event: event('charge.dispute.created', { amount: 1900, currency: 'ron' }) }).subject, /contestată/)
  assert.match(buildBillingAlert({ event: event('customer.subscription.deleted', {}) }).subject, /încheiat/)
  const failed = buildBillingAlert({ event: event('invoice.paid', { amount_paid: 1900 }), errorMessage: 'SmartBill <b>500</b>' })
  assert.match(failed.subject, /Factură neemisă/)
  assert.match(failed.html, /&lt;b&gt;500/)
  // A normal renewal is not news.
  assert.equal(buildBillingAlert({ event: event('invoice.paid', { amount_paid: 1900 }) }), null)
})
