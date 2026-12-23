import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import worker from '../../worker/r2-worker.js'
import { photoKeyCode } from '../../src/modules/galleries/zip-selection.js'

const env = {
  ZIP_DOWNLOADS: 'on', STORAGE_SYNC_SECRET: 'test-secret', FIREBASE_PROJECT_ID: 'p', FIREBASE_API_KEY: 'k',
  B2_ENDPOINT: 's3.us-east-005.backblazeb2.com', B2_BUCKET_NAME: 'b', B2_KEY_ID: 'id', B2_APPLICATION_KEY: 'app',
}
const W = 'https://worker.test/'

function setup(t, galleryId, { downloads = true, password = false } = {}) {
  const prefix = `galerii/${galleryId}/originals/`
  const photos = new Map([
    [`${prefix}1797970216669-00001-_0002.jpg`, new Uint8Array(40).fill(2)],
    [`${prefix}1797970216669-00000-_0001.jpg`, new Uint8Array(30).fill(1)],
    [`${prefix}1797970216999-00000-_0001.jpg`, new Uint8Array(50).fill(3)],
  ])
  t.mock.method(globalThis, 'fetch', async (input) => {
    const url = new URL(String(input))
    if (url.hostname === 'firestore.googleapis.com') {
      const map = (fields) => ({ mapValue: { fields } })
      return Response.json({ fields: {
        statusActiv: { booleanValue: true },
        settings: map({
          main: map({ allowOriginalDownloads: { booleanValue: downloads } }),
          privacy: map({ passwordProtected: { booleanValue: password } }),
        }),
      } })
    }
    if (url.searchParams.has('list-type')) {
      return new Response(`<R>${[...photos].map(([key, data]) => `<Key>${key}</Key><LastModified>2026-12-22T20:10:19Z</LastModified><Size>${data.length}</Size>`).join('')}<IsTruncated>false</IsTruncated></R>`)
    }
    const data = photos.get(decodeURIComponent(url.pathname.slice(1)))
    return data ? new Response(data) : new Response('', { status: 404 })
  })
  return photos
}

const ask = (body, overrides = {}) => worker.fetch(new Request(`${W}zip-link`, { method: 'POST', body: JSON.stringify(body) }), { ...env, ...overrides })
const open = (path) => worker.fetch(new Request(W + path), env)

test('the link downloads one ZIP with the client file names and the exact size', async (t) => {
  setup(t, 'gal1')
  const link = await (await ask({ galleryId: 'gal1', name: 'Botez Theo & Ștefan' })).json()
  assert.equal(link.count, 3)
  assert.equal(link.bytes, 120)
  const response = await open(link.path)
  assert.equal(response.status, 200)
  assert.match(response.headers.get('Content-Disposition'), /^attachment; filename="Botez Theo & Stefan\.zip"/)
  const zip = new Uint8Array(await response.arrayBuffer())
  assert.equal(String(zip.length), response.headers.get('Content-Length'))
  const files = unzipSync(zip)
  assert.deepEqual(Object.keys(files).sort(), ['_0001 (2).jpg', '_0001.jpg', '_0002.jpg'])
  assert.equal(files['_0002.jpg'].length, 40)
})

test('a selection contains only the chosen photos', async (t) => {
  const photos = setup(t, 'gal2')
  const [first] = photos.keys()
  const link = await (await ask({ galleryId: 'gal2', name: 'Favorite', photos: [photoKeyCode(first)] })).json()
  assert.equal(link.count, 1)
  assert.deepEqual(Object.keys(unzipSync(new Uint8Array(await (await open(link.path)).arrayBuffer()))), ['_0002.jpg'])
})

test('changed, expired or unsigned links are refused', async (t) => {
  setup(t, 'gal3')
  const { path } = await (await ask({ galleryId: 'gal3', name: 'A' })).json()
  assert.equal((await open(path.replace('gal3', 'gal4'))).status, 403)
  assert.equal((await open(path.replace(/e=\d+/, 'e=9999999999'))).status, 403)
  assert.equal((await open(`${path}&p=aaaaaa`)).status, 403)
  assert.equal((await open('zip/gal3/A.zip')).status, 403)
  t.mock.method(Date, 'now', () => new Date().getTime() + 3 * 3600 * 1000)
  assert.equal((await open(path)).status, 403)
})

test('no link when downloads are off, the password is missing or the feature is disabled', async (t) => {
  setup(t, 'gal5', { downloads: false })
  assert.equal((await ask({ galleryId: 'gal5', name: 'A' })).status, 403)
  t.mock.restoreAll()
  setup(t, 'gal6', { password: true })
  assert.equal((await ask({ galleryId: 'gal6', name: 'A' })).status, 403)
  assert.equal((await ask({ galleryId: 'gal6', name: 'A' }, { ZIP_DOWNLOADS: '' })).status, 404)
  assert.equal((await ask({ galleryId: '../x', name: 'A' })).status, 400)
  assert.equal((await ask({ galleryId: 'gal6', name: 'A', photos: ['bad!'] })).status, 400)
})
