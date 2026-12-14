// Folder names typed when a gallery is created (GalleryFoldersField).
export const MAX_NEW_GALLERY_FOLDERS = 30
export const MAX_FOLDER_NAME_LENGTH = 80

/** Adds a trimmed name once (case-insensitive); returns the same list if nothing changes. */
export function addFolderName(list, rawName) {
  const name = String(rawName || '').trim().slice(0, MAX_FOLDER_NAME_LENGTH)
  if (!name) return list
  const exists = list.some((item) => item.toLocaleLowerCase() === name.toLocaleLowerCase())
  if (exists || list.length >= MAX_NEW_GALLERY_FOLDERS) return list
  return [...list, name]
}
