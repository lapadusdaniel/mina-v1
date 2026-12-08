import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_GALLERY_CATEGORIES,
  CATEGORY_FILTER_ALL,
  CATEGORY_FILTER_NONE,
  addCategory,
  categoryLabel,
  categoryOptions,
  galleriesToRecategorize,
  matchesCategoryFilter,
  moveCategory,
  normalizeCategoryList,
  removeCategory,
  renameCategory,
} from '../../src/modules/galleries/gallery-categories.js'
import ro from '../../src/i18n/dictionaries/ro.js'
import en from '../../src/i18n/dictionaries/en.js'

test('no saved list gives the defaults; a saved empty list stays empty', () => {
  assert.deepEqual(normalizeCategoryList(undefined), DEFAULT_GALLERY_CATEGORIES)
  assert.deepEqual(normalizeCategoryList([]), [])
  assert.deepEqual(normalizeCategoryList(['  Nunți ', 'nunți', '', 'Absolviri']), ['Nunți', 'Absolviri'])
})

test('every default category has a Romanian and an English label', () => {
  for (const name of DEFAULT_GALLERY_CATEGORIES) {
    assert.ok(ro[`category.${name}`], `ro ${name}`)
    assert.ok(en[`category.${name}`], `en ${name}`)
  }
})

test('labels translate built-ins and keep custom names as typed', () => {
  const tt = (key) => en[key] ?? ro[key] ?? key
  assert.equal(categoryLabel('Nunți', tt), 'Weddings')
  assert.equal(categoryLabel('Absolviri', tt), 'Absolviri')
  assert.equal(categoryLabel('', tt), '')
})

test('add, rename, remove and move', () => {
  const base = ['Nunți', 'Botezuri']
  assert.deepEqual(addCategory(base, 'Absolviri').list, ['Nunți', 'Botezuri', 'Absolviri'])
  assert.equal(addCategory(base, ' botezuri ').error, 'duplicate')
  assert.equal(addCategory(base, '   ').error, 'empty')
  assert.deepEqual(renameCategory(base, 'Nunți', 'Nunți & logodne').list, ['Nunți & logodne', 'Botezuri'])
  assert.equal(renameCategory(base, 'Nunți', 'Botezuri').error, 'duplicate')
  assert.deepEqual(renameCategory(base, 'Nunți', 'nunți').list, ['nunți', 'Botezuri'])
  assert.deepEqual(removeCategory(base, 'Nunți'), ['Botezuri'])
  assert.deepEqual(moveCategory(base, 'Botezuri', -1), ['Botezuri', 'Nunți'])
  assert.deepEqual(moveCategory(base, 'Nunți', -1), base)
})

test('the dropdown keeps a gallery category that was removed from the list', () => {
  assert.deepEqual(categoryOptions(['Nunți'], 'Vechi'), ['Nunți', 'Vechi'])
  assert.deepEqual(categoryOptions(['Nunți'], 'nunți'), ['Nunți'])
  assert.deepEqual(categoryOptions(['Nunți'], ''), ['Nunți'])
})

test('filter: all, uncategorized, and one category', () => {
  const none = { categoria: null }
  const wedding = { categoria: 'Nunți' }
  assert.ok(matchesCategoryFilter(none, CATEGORY_FILTER_ALL))
  assert.ok(matchesCategoryFilter(none, CATEGORY_FILTER_NONE))
  assert.ok(!matchesCategoryFilter(wedding, CATEGORY_FILTER_NONE))
  assert.ok(matchesCategoryFilter(wedding, 'Nunți'))
  assert.ok(!matchesCategoryFilter(none, 'Nunți'))
})

test('rename and removal move only the galleries in that category', () => {
  const galleries = [
    { id: 'a', categoria: 'Nunți' },
    { id: 'b', categoria: 'Botezuri' },
    { id: 'c', categoria: 'nunți' },
    { id: 'd' },
  ]
  assert.deepEqual(galleriesToRecategorize(galleries, 'Nunți', 'Weddings'), [
    { id: 'a', categoria: 'Weddings' },
    { id: 'c', categoria: 'Weddings' },
  ])
  assert.deepEqual(galleriesToRecategorize(galleries, 'Botezuri'), [{ id: 'b', categoria: null }])
})
