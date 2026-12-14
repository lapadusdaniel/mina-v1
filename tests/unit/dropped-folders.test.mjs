import test from 'node:test'
import assert from 'node:assert/strict'
import { findFolderByName, planDroppedGroups, readEntryTree, takeDroppedEntries } from '../../src/modules/media/dropped-folders.js'

const img = (name) => ({ name, type: 'image/jpeg' })
const raw = (name) => ({ name, type: '' })
const dir = (name, files = [], dirs = []) => ({ name, files, dirs })
const summary = (groups) => groups.map((g) => [g.folderName, g.files.map((f) => f.name), g.exactOnly])

test('several folders: one group per folder, in name order', () => {
  const groups = planDroppedGroups([
    dir('Petrecere', [img('p2.jpg'), img('p1.jpg')]),
    dir('Ceremonie', [img('c1.jpg')]),
  ])
  assert.deepEqual(summary(groups), [
    ['Ceremonie', ['c1.jpg'], false],
    ['Petrecere', ['p1.jpg', 'p2.jpg'], false],
  ])
})

test('one event folder holding moment folders: each inner folder is a group', () => {
  const groups = planDroppedGroups([
    dir('Botez Theo', [img('loose.jpg'), raw('notes.txt')], [
      dir('Pregatiri', [img('a.jpg')]),
      dir('Ceremonie', [img('b.jpg')], [dir('Detalii', [img('b-detail.jpg')])]),
      dir('Gol', [raw('x.cr2')]),
    ]),
  ])
  assert.deepEqual(summary(groups), [
    [null, ['loose.jpg'], false],
    ['Ceremonie', ['b.jpg', 'b-detail.jpg'], false],
    ['Pregatiri', ['a.jpg'], false],
  ])
})

test('one folder with only photos: same-named folder only, else the open folder', () => {
  const groups = planDroppedGroups([dir('Export final', [img('IMG_10.jpg'), img('IMG_9.jpg')])])
  assert.deepEqual(summary(groups), [['Export final', ['IMG_9.jpg', 'IMG_10.jpg'], true]])
})

test('loose photos next to folders go to the open folder; empty folders are skipped', () => {
  const groups = planDroppedGroups([dir('Petrecere', [img('p.jpg')]), dir('Gol')], [img('x.jpg'), raw('y.txt')])
  assert.deepEqual(summary(groups), [
    [null, ['x.jpg'], false],
    ['Petrecere', ['p.jpg'], false],
  ])
})

test('folder names match ignoring case, diacritics and spaces', () => {
  const folders = [{ id: 'a', name: 'Pregătiri' }, { id: 'b', name: 'Ceremonie  botez' }]
  assert.equal(findFolderByName('pregatiri', folders)?.id, 'a')
  assert.equal(findFolderByName(' CEREMONIE botez ', folders)?.id, 'b')
  assert.equal(findFolderByName('Petrecere', folders), null)
  assert.equal(findFolderByName('', folders), null)
})

test('a drop without folders is left to the plain photo path', () => {
  const fileEntry = { isFile: true, isDirectory: false }
  const dt = { items: [{ kind: 'file', webkitGetAsEntry: () => fileEntry }] }
  assert.equal(takeDroppedEntries(dt), null)
  const dirEntry = { isFile: false, isDirectory: true }
  const dt2 = { items: [{ kind: 'file', webkitGetAsEntry: () => dirEntry }, { kind: 'string' }] }
  assert.deepEqual(takeDroppedEntries(dt2), [dirEntry])
  assert.equal(takeDroppedEntries(undefined), null)
})

test('entry tree reads every batch of a large folder', async () => {
  const fileEntry = (name) => ({ isFile: true, isDirectory: false, file: (ok) => ok(img(name)) })
  const children = Array.from({ length: 250 }, (_, i) => fileEntry(`${i}.jpg`))
  const dirEntry = {
    isFile: false,
    isDirectory: true,
    name: 'Mare',
    createReader: () => {
      let offset = 0
      return {
        readEntries: (ok) => {
          const batch = children.slice(offset, offset + 100)
          offset += 100
          setTimeout(() => ok(batch), 0)
        },
      }
    },
  }
  const tree = await readEntryTree(dirEntry)
  assert.equal(tree.name, 'Mare')
  assert.equal(tree.files.length, 250)
})
