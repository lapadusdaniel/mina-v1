// Folders dragged from Finder/Explorer onto a gallery.
//
// What lands where:
// - loose photos go to the folder open in the gallery;
// - several folders: each one goes to the gallery folder with the same name
//   (created when missing);
// - one folder that holds folders (e.g. "Botez Theo" with Pregatiri /
//   Ceremonie / Petrecere): each inner folder becomes a gallery folder, the
//   photos lying directly in it go to the open folder;
// - one folder with only photos: to the gallery folder with the same name if
//   there is one, otherwise to the open folder.
// Deeper folders are flattened into the folder they belong to. Folders with no
// photos are skipped.

const isImage = (file) => String(file?.type || '').startsWith('image/')
const byName = (a, b) => String(a?.name || '').localeCompare(String(b?.name || ''), undefined, { numeric: true })

// True when the drop holds at least one folder. Must run during the drop event:
// the browser empties dataTransfer.items afterwards.
export function takeDroppedEntries(dataTransfer) {
  const items = Array.from(dataTransfer?.items || [])
  const entries = items
    .filter((item) => item?.kind === 'file' && typeof item.webkitGetAsEntry === 'function')
    .map((item) => item.webkitGetAsEntry())
    .filter(Boolean)
  return entries.some((entry) => entry.isDirectory) ? entries : null
}

function readAllEntries(directoryEntry) {
  const reader = directoryEntry.createReader()
  const all = []
  // readEntries hands out the contents in batches (100 in Chrome) until it returns none.
  return new Promise((resolve, reject) => {
    const next = () => reader.readEntries((batch) => {
      if (!batch.length) {
        resolve(all)
        return
      }
      all.push(...batch)
      next()
    }, reject)
    next()
  })
}

const fileOf = (fileEntry) => new Promise((resolve) => {
  fileEntry.file(resolve, () => resolve(null))
})

// Turns browser entries into a plain tree: { name, files, dirs }.
export async function readEntryTree(entry) {
  if (entry.isFile) {
    const file = await fileOf(entry)
    return { file }
  }
  const children = await readAllEntries(entry)
  const node = { name: entry.name, files: [], dirs: [] }
  for (const child of children) {
    if (child.isDirectory) {
      node.dirs.push(await readEntryTree(child))
    } else {
      const file = await fileOf(child)
      if (file) node.files.push(file)
    }
  }
  return node
}

function allImages(node) {
  const own = (node.files || []).filter(isImage).sort(byName)
  const nested = [...(node.dirs || [])].sort(byName).flatMap(allImages)
  return [...own, ...nested]
}

// Plans the upload from the dropped tree. `looseFiles` are files dropped next to
// the folders. Each group: { folderName (null = open folder), files, exactOnly }.
// exactOnly: use the same-named gallery folder only if it exists, never create one.
export function planDroppedGroups(dirs, looseFiles = []) {
  const groups = []
  const addGroup = (folderName, files, exactOnly = false) => {
    if (files.length) groups.push({ folderName, files, exactOnly })
  }
  const loose = looseFiles.filter(isImage).sort(byName)
  const sortedDirs = [...dirs].sort(byName)

  if (sortedDirs.length === 1 && loose.length === 0) {
    const [only] = sortedDirs
    const inner = [...(only.dirs || [])].sort(byName)
    if (inner.some((dir) => allImages(dir).length > 0)) {
      addGroup(null, (only.files || []).filter(isImage).sort(byName))
      inner.forEach((dir) => addGroup(dir.name, allImages(dir)))
    } else {
      addGroup(only.name, allImages(only), true)
    }
    return groups
  }

  addGroup(null, loose)
  sortedDirs.forEach((dir) => addGroup(dir.name, allImages(dir)))
  return groups
}

const folderKey = (name) => String(name || '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .replace(/\s+/g, ' ')
  .trim()
  .toLowerCase()

// The gallery folder a dropped folder goes to: same name, ignoring case,
// diacritics and extra spaces (Pregătiri = pregatiri).
export function findFolderByName(name, folders) {
  const key = folderKey(name)
  if (!key) return null
  return (folders || []).find((folder) => folderKey(folder?.name) === key) || null
}
