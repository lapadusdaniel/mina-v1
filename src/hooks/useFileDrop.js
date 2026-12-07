import { useEffect, useRef, useState } from 'react'

// Files dragged from Finder/Explorer and dropped on a page the browser does not
// expect them on are opened by the browser itself, one tab per file. This hook
// stops that while it is mounted and, when onFiles is given, hands the dropped
// images over (for example to upload them).
// Returns true while files are being dragged over the page.

function draggingFiles(event) {
  return Array.from(event.dataTransfer?.types || []).includes('Files')
}

export function imageFilesFrom(fileList) {
  return Array.from(fileList || []).filter((file) => String(file?.type || '').startsWith('image/'))
}

export function useFileDrop({ onFiles, enabled = true } = {}) {
  const [dragActive, setDragActive] = useState(false)
  const depthRef = useRef(0)
  const onFilesRef = useRef(onFiles)

  useEffect(() => {
    onFilesRef.current = onFiles
  }, [onFiles])

  useEffect(() => {
    if (!enabled) return undefined
    const tracksDrag = () => typeof onFilesRef.current === 'function'

    const handleDragEnter = (event) => {
      if (!draggingFiles(event)) return
      event.preventDefault()
      depthRef.current += 1
      if (tracksDrag()) setDragActive(true)
    }
    const handleDragOver = (event) => {
      if (!draggingFiles(event)) return
      event.preventDefault()
      // Leave dropEffect alone when only guarding, so other drop zones on the
      // page (cover picker, new gallery form) keep working.
      if (tracksDrag() && event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    }
    const handleDragLeave = (event) => {
      if (!draggingFiles(event)) return
      depthRef.current = Math.max(0, depthRef.current - 1)
      if (depthRef.current === 0) setDragActive(false)
    }
    const handleDrop = (event) => {
      if (!draggingFiles(event)) return
      event.preventDefault()
      depthRef.current = 0
      setDragActive(false)
      const images = imageFilesFrom(event.dataTransfer?.files)
      if (images.length && tracksDrag()) onFilesRef.current(images)
    }

    document.addEventListener('dragenter', handleDragEnter)
    document.addEventListener('dragover', handleDragOver)
    document.addEventListener('dragleave', handleDragLeave)
    document.addEventListener('drop', handleDrop)
    return () => {
      document.removeEventListener('dragenter', handleDragEnter)
      document.removeEventListener('dragover', handleDragOver)
      document.removeEventListener('dragleave', handleDragLeave)
      document.removeEventListener('drop', handleDrop)
      depthRef.current = 0
      setDragActive(false)
    }
  }, [enabled])

  return dragActive
}
