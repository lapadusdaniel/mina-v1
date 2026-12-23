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

test('photos stay in their own Blob; only headers are kept in page memory', async () => {
  const { createZipSession } = await import('../../src/modules/galleries/zip-download.js')
  const RealBlob = globalThis.Blob
  let parts = null
  globalThis.Blob = class extends RealBlob {
    constructor(input, options) { super(input, options); parts = input }
  }
  try {
    const photos = [1, 2, 3].map((n) => new RealBlob([new Uint8Array(50_000).fill(n)]))
    const zip = createZipSession({ baseName: 'test', save: () => {} })
    for (const [i, blob] of photos.entries()) await zip.addFile(`${i}.jpg`, blob)
    zip.finish()
    assert.deepEqual(parts.filter((p) => p instanceof RealBlob), photos)
    const bytesInMemory = parts.reduce((sum, p) => sum + (p instanceof RealBlob ? 0 : p.length), 0)
    assert.ok(bytesInMemory < 2000, `only headers in memory, got ${bytesInMemory}`)
  } finally {
    globalThis.Blob = RealBlob
  }
})

test('a photo that cannot be read leaves the archive valid', async () => {
  const { unzipSync } = await import('fflate')
  const { createZipSession } = await import('../../src/modules/galleries/zip-download.js')
  let saved = null
  const zip = createZipSession({ baseName: 'test', save: (blob) => { saved = blob } })
  await zip.addFile('a.jpg', new Blob([new Uint8Array([1])]))
  await assert.rejects(zip.addFile('b.jpg', { size: 5, arrayBuffer: () => Promise.reject(new Error('read')) }))
  await zip.addFile('c.jpg', new Blob([new Uint8Array([3])]))
  zip.finish()
  const files = unzipSync(new Uint8Array(await saved.arrayBuffer()))
  assert.deepEqual(Object.keys(files), ['a.jpg', 'c.jpg'])
})
