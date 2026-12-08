import { clientFileName } from './photo-save.js'

// Order of photos on the dashboard gallery page.
// upload: as stored (upload time, then position in the upload)
// name: by the photographer's file name, numbers in natural order (2 before 10)
// downloads: most downloaded by clients first, then upload order
export function sortGalleryPhotos(photos = [], order = 'upload') {
  const list = Array.isArray(photos) ? [...photos] : []
  if (order === 'name') {
    return list.sort((a, b) => clientFileName(a?.key).localeCompare(clientFileName(b?.key), undefined, { numeric: true, sensitivity: 'base' }))
  }
  if (order === 'downloads') {
    return list
      .map((photo, index) => ({ photo, index }))
      .sort((a, b) => (Number(b.photo?.downloads || 0) - Number(a.photo?.downloads || 0)) || (a.index - b.index))
      .map(({ photo }) => photo)
  }
  return list
}
