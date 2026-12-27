import assert from 'node:assert/strict'
import test from 'node:test'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { assertDeletionConfirmed, setAccountSuspended } = require('../../functions/src/services/admin-accounts.service.js')
const { createExchangeRates, parseBnrRates } = require('../../functions/src/services/exchange-rate.service.js')

function setup() {
  const docs = new Map([['users/boss', { role: 'admin' }], ['users/other', { isAdmin: true }], ['users/ana', { role: 'user', brandName: 'Ana' }]])
  const calls = []
  const db = {
    doc: (path) => ({
      get: async () => ({ exists: docs.has(path), data: () => docs.get(path) }),
      set: async (data) => { calls.push(['set', path]); docs.set(path, { ...docs.get(path), ...data }) },
    }),
  }
  const auth = {
    getUser: async (uid) => {
      if (uid === 'gone') throw Object.assign(new Error('x'), { code: 'auth/user-not-found' })
      return { uid, email: `${uid}@Exemplu.ro` }
    },
    updateUser: async (uid, data) => calls.push(['updateUser', uid, data]),
    revokeRefreshTokens: async (uid) => calls.push(['revoke', uid]),
  }
  return { docs, calls, deps: { adminUid: 'boss', db, auth, serverTimestamp: () => 'now' } }
}

test('suspending blocks the login, ends sessions and marks the account', async () => {
  const { docs, calls, deps } = setup()
  assert.deepEqual(await setAccountSuspended({ ...deps, uid: 'ana', suspended: true }), { uid: 'ana', email: 'ana@Exemplu.ro', status: 'suspended' })
  assert.deepEqual(calls.slice(0, 2), [['updateUser', 'ana', { disabled: true }], ['revoke', 'ana']])
  assert.equal(docs.get('users/ana').status, 'suspended')
  assert.equal(docs.get('users/ana').brandName, 'Ana')
  await setAccountSuspended({ ...deps, uid: 'ana', suspended: false })
  assert.deepEqual(calls.filter(([name]) => name === 'updateUser').at(-1), ['updateUser', 'ana', { disabled: false }])
  assert.equal(docs.get('users/ana').status, 'active')
})

test('own account, other admins and missing accounts are refused', async () => {
  const { calls, deps } = setup()
  for (const [uid, code] of [['boss', 'failed-precondition'], ['other', 'failed-precondition'], ['gone', 'not-found'], ['', 'invalid-argument'], ['a/b', 'invalid-argument']]) {
    await assert.rejects(setAccountSuspended({ ...deps, uid, suspended: true }), { code })
    await assert.rejects(assertDeletionConfirmed({ ...deps, uid, confirmEmail: `${uid}@exemplu.ro` }), { code })
  }
  await assert.rejects(setAccountSuspended({ ...deps, uid: 'ana', suspended: 'false' }), { code: 'invalid-argument' })
  assert.equal(calls.length, 0)
})

test('deleting needs the exact email of that account', async () => {
  const { deps } = setup()
  await assert.rejects(assertDeletionConfirmed({ ...deps, uid: 'ana', confirmEmail: '' }), { code: 'failed-precondition' })
  await assert.rejects(assertDeletionConfirmed({ ...deps, uid: 'ana', confirmEmail: 'alt@exemplu.ro' }), { code: 'failed-precondition' })
  assert.equal((await assertDeletionConfirmed({ ...deps, uid: 'ana', confirmEmail: ' ANA@exemplu.ro ' })).uid, 'ana')
})

test('BNR rates are read, kept for six hours and survive a failure', async () => {
  const xml = '<Cube date="2026-12-24"><Rate currency="EUR">5.3490</Rate><Rate currency="USD">5.0061</Rate></Cube>'
  assert.deepEqual(parseBnrRates(xml), { usd: 5.0061, eur: 5.349, date: '2026-12-24' })
  assert.equal(parseBnrRates('<html></html>'), null)
  let time = 0
  let requests = 0
  let down = false
  const rates = createExchangeRates({ now: () => time, fetchImpl: async () => { requests += 1; if (down) throw new Error('x'); return new Response(xml) } })
  await rates(); await rates()
  assert.equal(requests, 1)
  time = 7 * 3600 * 1000
  down = true
  assert.equal((await rates()).usd, 5.0061)
  assert.equal(requests, 2)
})
