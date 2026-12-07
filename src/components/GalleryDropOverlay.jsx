import { ImagePlus } from 'lucide-react'
import { tt } from '../i18n'
import './GalleryDropOverlay.css'

// Shown while photos are dragged over an open gallery.
export default function GalleryDropOverlay({ visible, folderName, busy }) {
  if (!visible) return null
  return (
    <div className="gallery-drop-overlay" aria-hidden="true">
      <div className="gallery-drop-overlay-card">
        <ImagePlus size={30} strokeWidth={1.3} />
        <p className="gallery-drop-overlay-title">{tt(busy ? 'gallery.drop_busy' : 'gallery.drop_title')}</p>
        {!busy && folderName && (
          <p className="gallery-drop-overlay-sub">{tt('gallery.drop_folder', { name: folderName })}</p>
        )}
      </div>
    </div>
  )
}
