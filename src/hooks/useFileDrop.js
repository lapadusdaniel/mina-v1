import { useEffect, useRef, useState } from 'react'
import { planDroppedGroups, readEntryTree, takeDroppedEntries } from '../modules/media/dropped-folders.js'

// Files dragged from Finder/Explorer and dropped on a page the browser does not
// expect them on are opened by the browser itself, one tab per file. This hook
// stops that while it is mounted and, when onFiles is given, hands the dropped
// images over (for example to upload them). When onFolders is given too, a drop
// holding folders is read whole and handed over as groups (see dropped-folders.js).
// Returns true while files are being dragged over the page.

function draggingFiles(event) {
  return Array.from(event.dataTransfer?.types || []).includes('Files')
}

export function imageFilesFrom(fileList) {
  return Array.from(fileList || []).filter((file) => String(file?.type || '').startsWith('image/'))
}

export async function readDroppedFolders(entries) {
  const trees = await Promise.all(entries.map((entry) => readEntryTree(entry)))
  const dirs = trees.filter((tree) => !tree.file)
  const looseFiles = trees.map((tree) => tree.file).filter(Boolean)
  return planDroppedGroups(dirs, looseFiles)
}

export function useFileDrop({ onFiles, onFolders, enabled = true } = {}) {
  const [dragActive, setDragActive] = useState(false)
  const depthRef = useRef(0)
  const onFilesRef = useRef(onFiles)
  const onFoldersRef = useRef(onFolders)

  useEffect(() => {
    onFilesRef.current = onFiles
  }, [onFiles])

  useEffect(() => {
    onFoldersRef.current = onFolders
  }, [onFolders])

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
      if (!tracksDrag()) return
      const entries = typeof onFoldersRef.current === 'function'
        ? takeDroppedEntries(event.dataTransfer)
        : null
      if (entries) {
        readDroppedFolders(entries)
          .then((groups) => onFoldersRef.current?.(groups))
          .catch((error) => {
            console.error('Error reading dropped folders:', error)
            onFoldersRef.current?.([])
          })
        return
      }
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
