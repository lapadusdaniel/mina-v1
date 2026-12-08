import assert from 'node:assert/strict'
import test from 'node:test'
import { countPhotoPicks, lastViewInfo } from '../../src/modules/galleries/gallery-insights.js'
import { sortGalleryPhotos } from '../../src/modules/galleries/photo-sort.js'

const now = Date.parse('2026-12-08T12:00:00Z')

test('last visit: never, just now, and how long ago', () => {
  assert.deepEqual(lastViewInfo({ poze: 10 }, 'ro', now), { kind: 'never', when: '' })
  assert.equal(lastViewInfo({ poze: 0 }, 'ro', now), null)
  // Views counted before the time was recorded: say nothing rather than "never".
  assert.equal(lastViewInfo({ poze: 10, vizualizari: 4 }, 'ro', now), null)
  assert.deepEqual(lastViewInfo({ poze: 10, ultimaVizualizare: { toMillis: () => now - 20_000 } }, 'ro', now), { kind: 'recent', when: '' })
  assert.equal(lastViewInfo({ poze: 10, ultimaVizualizare: { seconds: (now - 3 * 3600_000) / 1000 } }, 'ro', now).when, 'acum 3 ore')
  assert.equal(lastViewInfo({ poze: 10, ultimaVizualizare: new Date(now - 26 * 3600_000) }, 'ro', now).when, 'ieri')
  assert.equal(lastViewInfo({ poze: 10, ultimaVizualizare: new Date(now - 5 * 60_000) }, 'en', now).when, '5 minutes ago')
})

test('picks count each client once and sort the most chosen first', () => {
  const picks = countPhotoPicks([
    { keys: ['a', 'b', 'b'] },
    { keys: ['b', 'c'] },
    { keys: [] },
  ])
  assert.equal(picks.get('a'), 1)
  assert.equal(picks.get('b'), 2)
  assert.equal(picks.get('c'), 1)
  const photos = [{ key: 'a' }, { key: 'd' }, { key: 'c' }, { key: 'b' }]
  assert.deepEqual(sortGalleryPhotos(photos, 'picks', picks).map((p) => p.key), ['b', 'a', 'c', 'd'])
  assert.deepEqual(sortGalleryPhotos(photos, 'picks', null).map((p) => p.key), ['a', 'd', 'c', 'b'])
})
