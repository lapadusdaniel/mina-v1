import { clientFileName } from './photo-save.js'

// Order of photos on the dashboard gallery page.
// upload: as stored (upload time, then position in the upload)
// name: by the photographer's file name, numbers in natural order (2 before 10)
// downloads: most downloaded by clients first, then upload order
// picks: chosen by the most clients (favourites) first, then upload order
export function sortGalleryPhotos(photos = [], order = 'upload', pickCounts = null) {
  const list = Array.isArray(photos) ? [...photos] : []
  if (order === 'name') {
    return list.sort((a, b) => clientFileName(a?.key).localeCompare(clientFileName(b?.key), undefined, { numeric: true, sensitivity: 'base' }))
  }
  if (order === 'downloads' || order === 'picks') {
    const score = order === 'picks'
      ? (photo) => Number(pickCounts?.get?.(photo?.key) || 0)
      : (photo) => Number(photo?.downloads || 0)
    return list
      .map((photo, index) => ({ photo, index }))
      .sort((a, b) => (score(b.photo) - score(a.photo)) || (a.index - b.index))
      .map(({ photo }) => photo)
  }
  return list
}
