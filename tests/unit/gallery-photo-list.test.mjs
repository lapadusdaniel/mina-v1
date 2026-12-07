import assert from 'node:assert/strict'
import test from 'node:test'
import { photosFromMetadata, resolveCoverKey } from '../../src/modules/galleries/gallery-photo-list.js'

test('recorded photos become the list, in storage order, originals only', () => {
  const list = photosFromMetadata([
    { key: 'galerii/g/originals/2-0-B.jpg', size: 20 },
    { key: 'galerii/g/originals/1-1-A2.jpg', size: 10 },
    { key: 'galerii/g/originals/1-0-A1.jpg' },
    { key: 'galerii/g/medium/1-0-A1.webp' },
    { key: null },
  ])
  assert.deepEqual(list.map((p) => p.key.split('/').pop()), ['1-0-A1.jpg', '1-1-A2.jpg', '2-0-B.jpg'])
  assert.equal(list[2].size, 20)
})

test('the chosen cover is used while it is still in the gallery, otherwise the first photo', () => {
  const photos = [{ key: 'k1' }, { key: 'k2' }]
  assert.equal(resolveCoverKey('k2', photos), 'k2')
  assert.equal(resolveCoverKey('deleted', photos), 'k1')
  assert.equal(resolveCoverKey('', photos), 'k1')
  assert.equal(resolveCoverKey('k9', []), 'k9')
})
