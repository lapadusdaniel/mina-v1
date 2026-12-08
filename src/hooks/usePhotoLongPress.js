import { useEffect, useRef } from 'react'

const HOLD_MS = 550
const MOVE_TOLERANCE_PX = 10

// Holding a finger on the photo in the viewer opens the download sheet
// (instead of the phone's own menu, which would save only the preview size).
export function usePhotoLongPress({ enabled, selector, onLongPress }) {
  const callbackRef = useRef(onLongPress)
  useEffect(() => { callbackRef.current = onLongPress }, [onLongPress])

  useEffect(() => {
    if (!enabled) return undefined
    let timer = null
    let start = null
    let fired = false
    let lastTouchAt = 0

    const cancel = () => {
      if (timer) clearTimeout(timer)
      timer = null
      start = null
    }

    const onTouchStart = (event) => {
      cancel()
      fired = false
      lastTouchAt = Date.now()
      if (event.touches.length !== 1) return
      const target = event.target instanceof Element ? event.target.closest(selector) : null
      if (!target) return
      const touch = event.touches[0]
      start = { x: touch.clientX, y: touch.clientY }
      timer = setTimeout(() => {
        timer = null
        fired = true
        navigator.vibrate?.(12)
        callbackRef.current?.()
      }, HOLD_MS)
    }

    const onTouchMove = (event) => {
      if (!start) return
      const touch = event.touches[0]
      if (event.touches.length !== 1 || !touch
        || Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > MOVE_TOLERANCE_PX) cancel()
    }

    // After a long press, swallow the click/menu the release would trigger.
    const onTouchEnd = (event) => {
      cancel()
      if (fired && event.cancelable) event.preventDefault()
    }
    // Only the phone's long-press menu; a right-click on a computer stays as is.
    const onContextMenu = (event) => {
      if (Date.now() - lastTouchAt > 1500) return
      if (event.target instanceof Element && event.target.closest(selector)) event.preventDefault()
    }

    document.addEventListener('touchstart', onTouchStart, { passive: true })
    document.addEventListener('touchmove', onTouchMove, { passive: true })
    document.addEventListener('touchend', onTouchEnd)
    document.addEventListener('touchcancel', cancel)
    document.addEventListener('contextmenu', onContextMenu)
    return () => {
      cancel()
      document.removeEventListener('touchstart', onTouchStart)
      document.removeEventListener('touchmove', onTouchMove)
      document.removeEventListener('touchend', onTouchEnd)
      document.removeEventListener('touchcancel', cancel)
      document.removeEventListener('contextmenu', onContextMenu)
    }
  }, [enabled, selector])
}
