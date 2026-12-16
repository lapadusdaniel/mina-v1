import test from 'node:test'
import assert from 'node:assert/strict'

test('archive entries are marked Unix with rw-r--r-- rights (Files on iPhone: error 513 otherwise)', async () => {
  const { createZipSession } = await import('../../src/modules/galleries/zip-download.js')
  let saved = null
  const zip = createZipSession({ baseName: 'test', save: (blob) => { saved = blob } })
  await zip.addFile('a.jpg', new Blob([new Uint8Array([1, 2, 3])]))
  zip.finish()
  const bytes = new Uint8Array(await saved.arrayBuffer())
  const view = new DataView(bytes.buffer)
  let central = -1
  for (let i = 0; i < bytes.length - 4; i++) {
    if (view.getUint32(i, true) === 0x02014b50) { central = i; break }
  }
  assert.ok(central >= 0, 'central directory entry found')
  assert.equal(bytes[central + 5], 3, 'made on Unix')
  assert.equal(view.getUint32(central + 38, true), (0o100644 << 16) >>> 0, 'rw-r--r--')
})
