// The client gallery's photo list, built from the photos Mina recorded at
// upload (galerii/{id}/photos), in the same order as the storage listing
// (by key: upload time, then position in the upload).
export function photosFromMetadata(metadata = []) {
  return (Array.isArray(metadata) ? metadata : [])
    .filter((meta) => typeof meta?.key === 'string' && meta.key.includes('/originals/'))
    .map((meta) => ({ key: meta.key, size: Number(meta.size || 0) }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
}

// The cover the photographer chose (or the first uploaded photo), if it is
// still in the gallery; otherwise the first photo.
export function resolveCoverKey(chosenKey, photos = []) {
  const list = Array.isArray(photos) ? photos : []
  if (chosenKey && (list.length === 0 || list.some((photo) => photo?.key === chosenKey))) return chosenKey
  return list[0]?.key || ''
}
