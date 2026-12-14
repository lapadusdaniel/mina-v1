import test from 'node:test'
import assert from 'node:assert/strict'
import { MAX_NEW_GALLERY_FOLDERS, addFolderName } from '../../src/modules/galleries/new-gallery-folders.js'

test('folder names are trimmed, kept in order and not repeated', () => {
  let list = []
  list = addFolderName(list, '  Pregătiri ')
  list = addFolderName(list, 'Ceremonie')
  list = addFolderName(list, 'pregătiri')
  list = addFolderName(list, '   ')
  assert.deepEqual(list, ['Pregătiri', 'Ceremonie'])
})

test('an unchanged list is returned as the same array', () => {
  const list = ['A']
  assert.equal(addFolderName(list, 'a'), list)
  assert.equal(addFolderName(list, ''), list)
})

test('the number of folders is capped', () => {
  let list = []
  for (let i = 0; i < MAX_NEW_GALLERY_FOLDERS + 5; i += 1) list = addFolderName(list, `F${i}`)
  assert.equal(list.length, MAX_NEW_GALLERY_FOLDERS)
})
