import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import {
  createZipSession,
  sanitizeZipBaseName,
  uniqueEntryName,
  zipPartFileName,
} from '../src/modules/galleries/zip-download.js'

const photo = (bytes, fill = 1) => new Blob([new Uint8Array(bytes).fill(fill)], { type: 'image/jpeg' })

async function unzipBlob(blob) {
  return unzipSync(new Uint8Array(await blob.arrayBuffer()))
}

test('archive name drops diacritics and characters not allowed in file names', () => {
  assert.equal(sanitizeZipBaseName('Nuntă Ana & Mihai: favorite/2026'), 'Nunta Ana & Mihai favorite 2026')
  assert.equal(sanitizeZipBaseName('   '), 'galerie')
  assert.equal(zipPartFileName('Nunta', 2, true), 'Nunta - partea 2.zip')
  assert.equal(zipPartFileName('Nunta', 1, false), 'Nunta.zip')
})

test('duplicate photo names get a counter before the extension', () => {
  const used = new Set()
  assert.equal(uniqueEntryName('IMG_1.jpg', used), 'IMG_1.jpg')
  assert.equal(uniqueEntryName('img_1.JPG', used), 'img_1 (2).JPG')
  assert.equal(uniqueEntryName('IMG_1.jpg', used), 'IMG_1 (3).jpg')
  assert.equal(uniqueEntryName('fara-extensie', used), 'fara-extensie.jpg')
})

test('small selection becomes one archive with every photo intact', async () => {
  const saved = []
  const session = createZipSession({ baseName: 'Botez Maria', save: (blob, name) => saved.push({ blob, name }) })
  await session.addFile('a.jpg', photo(1000, 7))
  await session.addFile('b.jpg', photo(2000, 9))
  session.finish()

  assert.equal(saved.length, 1)
  assert.equal(saved[0].name, 'Botez Maria.zip')
  const files = await unzipBlob(saved[0].blob)
  assert.deepEqual(Object.keys(files).sort(), ['a.jpg', 'b.jpg'])
  assert.equal(files['b.jpg'].length, 2000)
  assert.ok(files['b.jpg'].every((byte) => byte === 9))
})

test('large selection is split into numbered parts below the limit', async () => {
  const saved = []
  const session = createZipSession({ baseName: 'Nunta', partLimitBytes: 2500, save: (blob, name) => saved.push({ blob, name }) })
  for (const name of ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg']) {
    await session.addFile(name, photo(1000))
  }
  session.finish()

  assert.deepEqual(saved.map((s) => s.name), ['Nunta - partea 1.zip', 'Nunta - partea 2.zip', 'Nunta - partea 3.zip'])
  const counts = await Promise.all(saved.map(async (s) => Object.keys(await unzipBlob(s.blob)).length))
  assert.deepEqual(counts, [2, 2, 1])
})

test('finishing with nothing collected saves nothing; resuming after a stop starts a numbered part', async () => {
  const saved = []
  const session = createZipSession({ baseName: 'G', save: (blob, name) => saved.push(name) })
  assert.equal(session.finish(), null)
  await session.addFile('1.jpg', photo(10))
  session.finish()
  await session.addFile('2.jpg', photo(10))
  session.finish()
  assert.deepEqual(saved, ['G.zip', 'G - partea 2.zip'])
})
