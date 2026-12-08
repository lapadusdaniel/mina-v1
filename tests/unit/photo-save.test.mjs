import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PHOTO_VARIANTS,
  buildPhotoLink,
  clientFileName,
  deliverPhotoFile,
  findPhotoIndexByFileName,
  isAppleMobileDevice,
  photoDownloadName,
  preparePhotoFile,
  readPhotoLinkParam,
  removePhotoLinkParam,
} from '../../src/modules/galleries/photo-save.js'

const KEY = 'galerii/g1/originals/IMG_1234.jpg'

test('file names: original keeps its name, phone copy gets a -web suffix', () => {
  assert.equal(photoDownloadName(KEY, PHOTO_VARIANTS.original), 'IMG_1234.jpg')
  assert.equal(photoDownloadName(KEY, PHOTO_VARIANTS.phone), 'IMG_1234-web.jpg')
  assert.equal(photoDownloadName('galerii/g1/originals/scan', PHOTO_VARIANTS.original), 'scan.jpg')
  assert.equal(photoDownloadName(KEY, PHOTO_VARIANTS.phone, 'webp'), 'IMG_1234-web.webp')
})

test('downloads drop Mina\'s upload prefix from the file name', () => {
  const key = 'galerii/g1/originals/1796672535511-0-00001_M_N.jpg'
  assert.equal(clientFileName(key), '00001_M_N.jpg')
  assert.equal(photoDownloadName(key, PHOTO_VARIANTS.phone), '00001_M_N-web.jpg')
  assert.equal(clientFileName('galerii/g1/originals/2026-wedding.jpg'), '2026-wedding.jpg')
})

test('iPhone and iPad (also iPadOS posing as a Mac) are recognised, other devices are not', () => {
  assert.equal(isAppleMobileDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)' }), true)
  assert.equal(isAppleMobileDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 }), true)
  assert.equal(isAppleMobileDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 }), false)
  assert.equal(isAppleMobileDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' }), false)
})

test('photo links add ?foto= and keep the rest of the gallery link', () => {
  const link = buildPhotoLink('https://cloudbymina.com/g/bal-rotary?token=abc#top', KEY)
  assert.equal(link, 'https://cloudbymina.com/g/bal-rotary?token=abc&foto=IMG_1234.jpg')
  assert.equal(readPhotoLinkParam(new URL(link).search), 'IMG_1234.jpg')
  assert.equal(removePhotoLinkParam(link), 'https://cloudbymina.com/g/bal-rotary?token=abc')
})

test('file names with spaces survive the link round trip', () => {
  const link = buildPhotoLink('https://cloudbymina.com/g/bal', 'galerii/g1/originals/Dans 01.jpg')
  assert.equal(readPhotoLinkParam(new URL(link).search), 'Dans 01.jpg')
})

test('a photo link finds its photo, an unknown one finds nothing', () => {
  const photos = [{ key: 'galerii/g1/originals/A.jpg' }, { key: KEY }]
  assert.equal(findPhotoIndexByFileName(photos, 'IMG_1234.jpg'), 1)
  assert.equal(findPhotoIndexByFileName(photos, 'missing.jpg'), -1)
  assert.equal(findPhotoIndexByFileName(photos, ''), -1)
})

test('phone size falls back to the original when a gallery has no phone copy', async () => {
  const requested = []
  const getPhotoBlob = async (key, type) => {
    requested.push(type)
    if (type === 'medium') throw new Error('404')
    return new Blob(['x'], { type: 'image/jpeg' })
  }
  const file = await preparePhotoFile(getPhotoBlob, KEY, PHOTO_VARIANTS.phone)
  assert.deepEqual(requested, ['medium', 'original'])
  assert.equal(file.name, 'IMG_1234.jpg')
})

test('full quality downloads the original file', async () => {
  const getPhotoBlob = async (_key, type) => new Blob([type], { type: 'image/jpeg' })
  const file = await preparePhotoFile(getPhotoBlob, KEY, PHOTO_VARIANTS.original)
  assert.equal(file.name, 'IMG_1234.jpg')
  assert.equal(await file.text(), 'original')
})

test('on iPhone the photo goes to the share sheet; closing it is not a download', async () => {
  const file = new File(['x'], 'IMG_1234.jpg', { type: 'image/jpeg' })
  const iphone = (shareImpl) => ({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
    canShare: () => true,
    share: shareImpl,
  })
  assert.equal(await deliverPhotoFile(file, iphone(async () => {})), 'saved')
  const abort = Object.assign(new Error('closed'), { name: 'AbortError' })
  assert.equal(await deliverPhotoFile(file, iphone(async () => { throw abort })), 'cancelled')
  const notAllowed = Object.assign(new Error('no gesture'), { name: 'NotAllowedError' })
  assert.equal(await deliverPhotoFile(file, iphone(async () => { throw notAllowed })), 'needs-tap')
})
