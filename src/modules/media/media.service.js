import {
  createGalleryShareToken,
  deleteGalleryFolder,
  deletePoza,
  getBrandingUrl,
  getPozaBlob,
  getPozaUrl,
  getPozaUrlOriginal,
  listPoze,
  uploadPoza,
  uploadToPath,
} from '../../r2'
import { deletePhotosInGroups, requestBulkDelete } from './bulk-delete'

export function createMediaModule() {
  return {
    async listGalleryPhotos(galleryId, _ownerUid) {
      return listPoze(galleryId)
    },

    async getPhotoUrl(photoKey, type = 'original') {
      return getPozaUrl(photoKey, type)
    },

    async getOriginalPhotoUrl(photoKey) {
      return getPozaUrlOriginal(photoKey)
    },

    async getPhotoBlob(photoKey, type = 'original', options = {}) {
      return getPozaBlob(photoKey, type, '', options)
    },

    async getBrandingAsset(path) {
      return getBrandingUrl(path)
    },

    async uploadPhoto(file, galleryId, _ownerUid, onProgress, targetPath, idToken) {
      return uploadPoza(file, galleryId, '', onProgress, targetPath, idToken)
    },

    async uploadFileToPath(file, path, onProgress, idToken) {
      return uploadToPath(file, path, onProgress, idToken)
    },

    async deletePhoto(photoKey, idToken) {
      return deletePoza(photoKey, idToken)
    },

    /** Deletes many photos of one gallery; returns { deleted, failed } (photo keys). */
    async deletePhotos(galleryId, photoKeys, { getIdToken, onDeleted } = {}) {
      return deletePhotosInGroups(photoKeys, {
        getIdToken,
        deleteGroup: (keys, idToken) => requestBulkDelete({ galleryId, keys, idToken }),
        deleteOne: deletePoza,
        onDeleted,
      })
    },

    async deleteGalleryAssets(galleryId, idToken, _ownerUid = '') {
      return deleteGalleryFolder(galleryId, idToken)
    },

    async createSecureShareToken(galleryId, idToken, ttlHours = 720) {
      return createGalleryShareToken(galleryId, idToken, ttlHours)
    },
  }
}
