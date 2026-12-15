import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { summarizeSelections } = require('../../functions/src/services/selection-summary.service.js')

test('summarizeSelections counts clients with photos, photos and unsent selections', () => {
  assert.deepEqual(summarizeSelections([
    { keys: ['a', 'b', 'b'], status: 'draft' },
    { keys: ['c'], status: 'finalized' },
    { keys: [], status: 'draft' },
    { keys: ['d', ' '] },
  ]), { selectionClientsCount: 3, selectionTotalCount: 4, selectionDraftCount: 2 })
})

test('summarizeSelections with nothing chosen', () => {
  assert.deepEqual(summarizeSelections([]), { selectionClientsCount: 0, selectionTotalCount: 0, selectionDraftCount: 0 })
})
