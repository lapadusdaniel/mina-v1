/**
 * Builds a ZIP on the fly, straight from storage to the visitor's browser.
 *
 * Photos are already compressed, so they are stored as they are. That makes the
 * size of the archive known from the start: the browser can show real progress,
 * and an interrupted download is seen as failed instead of looking complete.
 */

// Small photos are read whole, several at a time: the storage server needs most
// of a second to start each one. The byte budget keeps memory low, because all
// the visitors served by one Worker instance share 128 MB.
export const ZIP_PARALLEL_FILES = 6
export const ZIP_BUFFER_BYTES = 18 * 1024 * 1024
// Above this size a photo is passed through in pieces, never held whole.
export const ZIP_BUFFERED_FILE_MAX = 12 * 1024 * 1024

const UINT32_MAX = 0xffffffff
const UINT16_MAX = 0xffff
const FLAG_UTF8 = 0x0800
const FLAG_DESCRIPTOR = 0x0008
const UNIX_FILE = (0o100644 << 16) >>> 0 // rw-r--r--, needed by Files on iPhone

const CRC_TABLES = (() => {
  const tables = Array.from({ length: 16 }, () => new Uint32Array(256))
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    tables[0][i] = c >>> 0
  }
  for (let i = 0; i < 256; i++) {
    for (let t = 1; t < 16; t++) {
      const prev = tables[t - 1][i]
      tables[t][i] = (tables[0][prev & 255] ^ (prev >>> 8)) >>> 0
    }
  }
  return tables
})()

/** CRC-32, 16 bytes at a time. Pass the previous result to continue. */
export function crc32(bytes, previous = 0) {
  const [t0, t1, t2, t3, t4, t5, t6, t7, t8, t9, t10, t11, t12, t13, t14, t15] = CRC_TABLES
  let c = ~previous
  let i = 0
  const end = bytes.length - 15
  for (; i < end; i += 16) {
    c = t15[bytes[i] ^ (c & 255)] ^ t14[bytes[i + 1] ^ ((c >>> 8) & 255)]
      ^ t13[bytes[i + 2] ^ ((c >>> 16) & 255)] ^ t12[bytes[i + 3] ^ (c >>> 24)]
      ^ t11[bytes[i + 4]] ^ t10[bytes[i + 5]] ^ t9[bytes[i + 6]] ^ t8[bytes[i + 7]]
      ^ t7[bytes[i + 8]] ^ t6[bytes[i + 9]] ^ t5[bytes[i + 10]] ^ t4[bytes[i + 11]]
      ^ t3[bytes[i + 12]] ^ t2[bytes[i + 13]] ^ t1[bytes[i + 14]] ^ t0[bytes[i + 15]]
  }
  for (; i < bytes.length; i++) c = t0[(c ^ bytes[i]) & 255] ^ (c >>> 8)
  return ~c >>> 0
}

function dosDateTime(value) {
  const date = new Date(value || 0)
  const year = date.getUTCFullYear()
  if (!(year >= 1980 && year < 2108)) return { time: 0, date: (1 << 5) | 1 }
  return {
    time: (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1),
    date: ((year - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate(),
  }
}

/**
 * Lays out the archive before anything is downloaded.
 * files: [{ key, name, size, lastModified }], names already unique.
 */
export function planZip(files, options = {}) {
  const bufferedMax = options.bufferedMax ?? ZIP_BUFFERED_FILE_MAX
  const encoder = new TextEncoder()
  let offset = 0
  let centralSize = 0
  const entries = files.map((file) => {
    const nameBytes = encoder.encode(file.name)
    const streamed = file.size > bufferedMax
    const entry = { ...file, nameBytes, streamed, offset, ...dosDateTime(file.lastModified) }
    offset += 30 + nameBytes.length + file.size + (streamed ? 16 : 0)
    centralSize += 46 + nameBytes.length + (entry.offset >= UINT32_MAX ? 12 : 0)
    return entry
  })
  const zip64 = entries.length >= UINT16_MAX || offset >= UINT32_MAX || centralSize >= UINT32_MAX
  return {
    entries,
    centralOffset: offset,
    centralSize,
    zip64,
    totalSize: offset + centralSize + (zip64 ? 76 : 0) + 22,
  }
}

function localHeader(entry, crc) {
  const out = new Uint8Array(30 + entry.nameBytes.length)
  const v = new DataView(out.buffer)
  v.setUint32(0, 0x04034b50, true)
  v.setUint16(4, 20, true)
  v.setUint16(6, FLAG_UTF8 | (entry.streamed ? FLAG_DESCRIPTOR : 0), true)
  v.setUint16(10, entry.time, true)
  v.setUint16(12, entry.date, true)
  v.setUint32(14, entry.streamed ? 0 : crc, true)
  v.setUint32(18, entry.size, true)
  v.setUint32(22, entry.size, true)
  v.setUint16(26, entry.nameBytes.length, true)
  out.set(entry.nameBytes, 30)
  return out
}

function dataDescriptor(entry, crc) {
  const out = new Uint8Array(16)
  const v = new DataView(out.buffer)
  v.setUint32(0, 0x08074b50, true)
  v.setUint32(4, crc, true)
  v.setUint32(8, entry.size, true)
  v.setUint32(12, entry.size, true)
  return out
}

function centralHeader(entry, crc) {
  const far = entry.offset >= UINT32_MAX
  const nameLength = entry.nameBytes.length
  const out = new Uint8Array(46 + nameLength + (far ? 12 : 0))
  const v = new DataView(out.buffer)
  v.setUint32(0, 0x02014b50, true)
  v.setUint16(4, (3 << 8) | (far ? 45 : 20), true) // made on Unix
  v.setUint16(6, far ? 45 : 20, true)
  v.setUint16(8, FLAG_UTF8 | (entry.streamed ? FLAG_DESCRIPTOR : 0), true)
  v.setUint16(12, entry.time, true)
  v.setUint16(14, entry.date, true)
  v.setUint32(16, crc, true)
  v.setUint32(20, entry.size, true)
  v.setUint32(24, entry.size, true)
  v.setUint16(28, nameLength, true)
  v.setUint16(30, far ? 12 : 0, true)
  v.setUint32(38, UNIX_FILE, true)
  v.setUint32(42, far ? UINT32_MAX : entry.offset, true)
  out.set(entry.nameBytes, 46)
  if (far) {
    v.setUint16(46 + nameLength, 1, true)
    v.setUint16(48 + nameLength, 8, true)
    v.setBigUint64(50 + nameLength, BigInt(entry.offset), true)
  }
  return out
}

function endRecords(plan) {
  const count = plan.entries.length
  const start = plan.zip64 ? 76 : 0
  const out = new Uint8Array(start + 22)
  const v = new DataView(out.buffer)
  if (plan.zip64) {
    v.setUint32(0, 0x06064b50, true)
    v.setBigUint64(4, 44n, true)
    v.setUint16(12, (3 << 8) | 45, true)
    v.setUint16(14, 45, true)
    v.setBigUint64(24, BigInt(count), true)
    v.setBigUint64(32, BigInt(count), true)
    v.setBigUint64(40, BigInt(plan.centralSize), true)
    v.setBigUint64(48, BigInt(plan.centralOffset), true)
    v.setUint32(56, 0x07064b50, true)
    v.setBigUint64(64, BigInt(plan.centralOffset + plan.centralSize), true)
    v.setUint32(72, 1, true)
  }
  v.setUint32(start, 0x06054b50, true)
  v.setUint16(start + 8, Math.min(count, UINT16_MAX), true)
  v.setUint16(start + 10, Math.min(count, UINT16_MAX), true)
  v.setUint32(start + 12, Math.min(plan.centralSize, UINT32_MAX), true)
  v.setUint32(start + 16, Math.min(plan.centralOffset, UINT32_MAX), true)
  return out
}

async function withRetry(work, { attempts = 4, delayMs = 400 } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await work()
    } catch (error) {
      if (attempt >= attempts) throw error
      await new Promise((resolve) => setTimeout(resolve, delayMs * attempt))
    }
  }
}

/**
 * Writes the planned archive. `openFile(key)` returns the photo's byte stream.
 * Any photo that cannot be read whole stops the archive: a failed download is
 * better than one that silently misses photos.
 */
export async function writeZip(plan, writer, openFile, options = {}) {
  const parallel = options.parallel ?? ZIP_PARALLEL_FILES
  const budget = options.bufferBytes ?? ZIP_BUFFER_BYTES
  const { entries } = plan
  const loads = new Map()
  let heldBytes = 0
  let next = 0

  const readWhole = (entry) => withRetry(async () => {
    const bytes = new Uint8Array(await new Response(await openFile(entry.key)).arrayBuffer())
    if (bytes.length !== entry.size) throw new Error(`Unexpected size for ${entry.key}`)
    return bytes
  }, options.retry)

  const loadAhead = () => {
    while (next < entries.length && loads.size < parallel) {
      const entry = entries[next]
      // Photos passed through in pieces are opened only when their turn comes.
      if (entry.streamed || (loads.size > 0 && heldBytes + entry.size > budget)) return
      heldBytes += entry.size
      const load = readWhole(entry)
      load.catch(() => {}) // reported when its turn comes
      loads.set(next, load)
      next += 1
    }
  }

  try {
    const crcs = []
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i]
      loadAhead()
      if (entry.streamed) {
        const reader = (await withRetry(() => openFile(entry.key), options.retry)).getReader()
        await writer.write(localHeader(entry, 0))
        let crc = 0
        let written = 0
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          crc = crc32(value, crc)
          written += value.length
          if (written > entry.size) throw new Error(`Unexpected size for ${entry.key}`)
          await writer.write(value)
        }
        if (written !== entry.size) throw new Error(`Unexpected size for ${entry.key}`)
        await writer.write(dataDescriptor(entry, crc))
        crcs.push(crc)
        next = i + 1
      } else {
        const bytes = await loads.get(i)
        const crc = crc32(bytes)
        await writer.write(localHeader(entry, crc))
        await writer.write(bytes)
        crcs.push(crc)
        loads.delete(i)
        heldBytes -= entry.size
      }
    }
    for (let i = 0; i < entries.length; i += 1) await writer.write(centralHeader(entries[i], crcs[i]))
    await writer.write(endRecords(plan))
    await writer.close()
  } catch (error) {
    await writer.abort(error).catch(() => {})
    throw error
  }
}
