import test from 'node:test'
import assert from 'node:assert/strict'
import zlib from 'node:zlib'
import { unzipSync } from 'fflate'
import { crc32, planZip, writeZip } from '../../worker/zip-stream.js'

const bytes = (size, seed = 1) => Uint8Array.from({ length: size }, (_, i) => (i * 31 + seed * 7) & 255)
const fast = { retry: { attempts: 3, delayMs: 1 } }

function collector() {
  const chunks = []
  const state = { closed: false, aborted: null }
  return {
    state,
    writer: {
      write: async (chunk) => { chunks.push(chunk.slice()) },
      close: async () => { state.closed = true },
      abort: async (error) => { state.aborted = error },
    },
    result: () => new Uint8Array(Buffer.concat(chunks)),
  }
}

const streamOf = (data) => new Blob([data]).stream()

test('crc32 matches zlib, whole and in pieces', () => {
  for (const size of [0, 1, 15, 16, 17, 1000]) {
    assert.equal(crc32(bytes(size)), zlib.crc32(bytes(size)))
  }
  const data = bytes(1000)
  assert.equal(crc32(data.subarray(333), crc32(data.subarray(0, 333))), zlib.crc32(data))
})

test('archive has the announced size and every photo intact, small or passed through', async () => {
  const photos = new Map(Array.from({ length: 9 }, (_, i) => [`k${i}`, bytes(i === 4 ? 5000 : 300 + i, i)]))
  const files = [...photos].map(([key, data], i) => ({ key, name: `poză ${i}.jpg`, size: data.length, lastModified: '2026-12-22T20:10:19Z' }))
  const plan = planZip(files, { bufferedMax: 1000 })
  let open = 0
  let peak = 0
  const out = collector()
  await writeZip(plan, out.writer, async (key) => {
    open += 1
    peak = Math.max(peak, open)
    await new Promise((resolve) => setTimeout(resolve, 2))
    open -= 1
    return streamOf(photos.get(key))
  }, { ...fast, parallel: 3 })

  const zip = out.result()
  assert.equal(zip.length, plan.totalSize)
  assert.ok(out.state.closed)
  assert.equal(peak, 3)
  const files2 = unzipSync(zip)
  assert.deepEqual(Object.keys(files2), files.map((f) => f.name))
  for (const [i, data] of [...photos.values()].entries()) assert.deepEqual(files2[`poză ${i}.jpg`], data)
})

test('photos held in memory stay within the budget', async () => {
  const files = Array.from({ length: 12 }, (_, i) => ({ key: `${i}`, name: `${i}.jpg`, size: 100 }))
  let started = 0
  let written = 0
  let peak = 0
  const out = collector()
  const write = out.writer.write
  out.writer.write = async (chunk) => { if (chunk.length === 100) written += 1; return write(chunk) }
  await writeZip(planZip(files), out.writer, async () => {
    started += 1
    peak = Math.max(peak, started - written)
    return streamOf(bytes(100))
  }, { ...fast, bufferBytes: 250 })
  assert.equal(peak, 2)
  assert.equal(written, 12)
})

test('a passing storage error is retried; a missing photo stops the archive', async () => {
  const files = [{ key: 'a', name: 'a.jpg', size: 10 }, { key: 'b', name: 'b.jpg', size: 10 }]
  let failures = 2
  const ok = collector()
  await writeZip(planZip(files), ok.writer, async (key) => {
    if (key === 'b' && failures-- > 0) throw new Error('503')
    return streamOf(bytes(10))
  }, fast)
  assert.equal(Object.keys(unzipSync(ok.result())).length, 2)

  const bad = collector()
  await assert.rejects(writeZip(planZip(files), bad.writer, async (key) => {
    if (key === 'b') throw new Error('404')
    return streamOf(bytes(10))
  }, fast), /404/)
  assert.ok(bad.state.aborted)
  assert.equal(bad.state.closed, false)

  const short = collector()
  await assert.rejects(writeZip(planZip(files), short.writer, async () => streamOf(bytes(9)), fast), /Unexpected size/)
})

test('above 4 GB the archive switches to ZIP64', () => {
  const files = Array.from({ length: 1000 }, (_, i) => ({ key: `${i}`, name: `${String(i).padStart(4, '0')}.jpg`, size: 5 * 1024 * 1024 }))
  const plan = planZip(files)
  assert.ok(plan.zip64)
  const far = plan.entries.filter((e) => e.offset >= 0xffffffff).length
  assert.ok(far > 0)
  assert.equal(plan.totalSize, 1000 * (5 * 1024 * 1024 + 30 + 8 + 46 + 8) + far * 12 + 76 + 22)
  assert.equal(planZip(files.slice(0, 10)).zip64, false)
})
