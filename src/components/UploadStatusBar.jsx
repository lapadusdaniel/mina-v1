import { tt } from '../i18n'
import './UploadStatusBar.css'

// Upload progress on the pages outside a gallery (list, Brand, Account).
// Inside a gallery the detailed panel of GalleryDetailView is shown instead.
export default function UploadStatusBar({ galleryName, uploadedCount, totalCount, progress, onOpen, onStop }) {
  return (
    <div className="upload-status-bar" role="status">
      <p className="upload-status-bar__label">{tt('gallery.upload_into', { name: galleryName })}</p>
      <p className="upload-status-bar__count">{tt('gallery.upload_count', { done: uploadedCount, total: totalCount })}</p>
      <div className="upload-status-bar__track">
        <div className="upload-status-bar__fill" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
      </div>
      <div className="upload-status-bar__actions">
        <button type="button" onClick={onOpen}>{tt('dash.upload_open_gallery')}</button>
        <button type="button" onClick={onStop}>{tt('gallery.upload_stop')}</button>
      </div>
    </div>
  )
}
