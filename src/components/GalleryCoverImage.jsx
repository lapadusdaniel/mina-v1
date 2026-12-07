import { useState } from 'react'
import './GalleryCoverImage.css'

// Cover photo of the client gallery, without jumps: a small blurred preview
// fades in first, then the sharp photo fades in on top of it once loaded.
// Nothing changes size, so the picture never "snaps" from blurred to sharp.
export default function GalleryCoverImage({ imageUrl, previewUrl, isPreviewOnly, objectPosition }) {
  const [loadedUrls, setLoadedUrls] = useState(() => new Set())
  const markLoaded = (url) => setLoadedUrls((prev) => {
    if (prev.has(url)) return prev
    const next = new Set(prev)
    next.add(url)
    return next
  })

  const sharpUrl = isPreviewOnly ? null : imageUrl
  const showPreview = Boolean(previewUrl) && previewUrl !== sharpUrl
  const style = objectPosition ? { objectPosition } : undefined

  return (
    <div className="cg-cover-image" aria-hidden="true">
      {showPreview && (
        <img
          key={`preview:${previewUrl}`}
          src={previewUrl}
          alt=""
          className={`cg-cover-image-layer cg-cover-image-layer--preview ${loadedUrls.has(previewUrl) ? 'is-loaded' : ''}`}
          style={style}
          onLoad={() => markLoaded(previewUrl)}
        />
      )}
      {sharpUrl && (
        <img
          key={`sharp:${sharpUrl}`}
          src={sharpUrl}
          alt=""
          fetchPriority="high"
          className={`cg-cover-image-layer ${loadedUrls.has(sharpUrl) ? 'is-loaded' : ''}`}
          style={style}
          onLoad={() => markLoaded(sharpUrl)}
        />
      )}
    </div>
  )
}
