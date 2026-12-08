// Gallery categories: each photographer keeps their own list on users/{uid}.galleryCategories.
// Built-in categories are stored by their Romanian key (e.g. 'Nunți') and shown translated;
// anything the photographer types is stored and shown exactly as written.

export const DEFAULT_GALLERY_CATEGORIES = [
  'Nunți',
  'Botezuri',
  'Cununii civile',
  'Majorate',
  'Corporate',
  'Portret',
  'Familie',
  'Altele',
]

export const CATEGORY_FILTER_ALL = '__all__'
export const CATEGORY_FILTER_NONE = '__none__'
export const MAX_CATEGORIES = 30
export const MAX_CATEGORY_LENGTH = 40

export function cleanCategoryName(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_CATEGORY_LENGTH)
}

const sameName = (a, b) => cleanCategoryName(a).toLocaleLowerCase() === cleanCategoryName(b).toLocaleLowerCase()

// A saved list (even an empty one) is the photographer's choice; no saved list means the defaults.
export function normalizeCategoryList(raw) {
  if (!Array.isArray(raw)) return [...DEFAULT_GALLERY_CATEGORIES]
  const list = []
  for (const item of raw) {
    const name = cleanCategoryName(item)
    if (!name || list.some((existing) => sameName(existing, name))) continue
    list.push(name)
    if (list.length >= MAX_CATEGORIES) break
  }
  return list
}

export function categoryLabel(category, tt) {
  const name = cleanCategoryName(category)
  if (!name) return ''
  const key = `category.${name}`
  const translated = typeof tt === 'function' ? tt(key) : ''
  return translated && translated !== key ? translated : name
}

export function galleryCategoryOf(gallery) {
  return cleanCategoryName(gallery?.categoria)
}

// Categories to offer in a dropdown: the photographer's list, plus the gallery's
// current category if it was removed from the list, so editing never loses it silently.
export function categoryOptions(list, current = '') {
  const options = normalizeCategoryList(list)
  const name = cleanCategoryName(current)
  if (name && !options.some((item) => sameName(item, name))) options.push(name)
  return options
}

export function matchesCategoryFilter(gallery, filter) {
  if (!filter || filter === CATEGORY_FILTER_ALL) return true
  const category = galleryCategoryOf(gallery)
  if (filter === CATEGORY_FILTER_NONE) return !category
  return sameName(category, filter)
}

export function addCategory(list, name) {
  const clean = cleanCategoryName(name)
  const current = normalizeCategoryList(list)
  if (!clean) return { list: current, error: 'empty' }
  if (current.some((item) => sameName(item, clean))) return { list: current, error: 'duplicate' }
  if (current.length >= MAX_CATEGORIES) return { list: current, error: 'limit' }
  return { list: [...current, clean], error: null }
}

export function renameCategory(list, from, to) {
  const clean = cleanCategoryName(to)
  const current = normalizeCategoryList(list)
  if (!clean) return { list: current, error: 'empty' }
  if (current.some((item) => sameName(item, clean) && !sameName(item, from))) {
    return { list: current, error: 'duplicate' }
  }
  return { list: current.map((item) => (sameName(item, from) ? clean : item)), error: null }
}

export function removeCategory(list, name) {
  return normalizeCategoryList(list).filter((item) => !sameName(item, name))
}

export function moveCategory(list, name, direction) {
  const current = normalizeCategoryList(list)
  const index = current.findIndex((item) => sameName(item, name))
  const target = index + direction
  if (index < 0 || target < 0 || target >= current.length) return current
  const next = [...current]
  ;[next[index], next[target]] = [next[target], next[index]]
  return next
}

// Galleries that must follow a rename (new name) or a removal (no category).
export function galleriesToRecategorize(galleries, from, to = '') {
  return (Array.isArray(galleries) ? galleries : [])
    .filter((gallery) => gallery?.id && sameName(galleryCategoryOf(gallery), from))
    .map((gallery) => ({ id: gallery.id, categoria: cleanCategoryName(to) || null }))
}
