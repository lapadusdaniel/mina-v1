import { useEffect, useRef } from 'react'

// While the gallery cover is showing, a scroll down (mouse wheel or trackpad),
// a swipe up on a phone, or the down / Page Down / Space keys open the gallery,
// just like the "Open gallery" button.
const WHEEL_THRESHOLD = 12
const SWIPE_THRESHOLD = 40
const ENTER_KEYS = new Set(['ArrowDown', 'PageDown', ' ', 'Spacebar'])

export function useEnterOnScroll({ active, onEnter }) {
  const onEnterRef = useRef(onEnter)
  useEffect(() => {
    onEnterRef.current = onEnter
  }, [onEnter])

  useEffect(() => {
    if (!active) return undefined
    let entered = false
    let touchStartY = null
    const enter = () => {
      if (entered) return
      entered = true
      onEnterRef.current?.()
    }
    const handleWheel = (event) => {
      if (event.deltaY > WHEEL_THRESHOLD) enter()
    }
    const handleTouchStart = (event) => {
      touchStartY = event.touches?.[0]?.clientY ?? null
    }
    const handleTouchMove = (event) => {
      const y = event.touches?.[0]?.clientY
      if (touchStartY !== null && typeof y === 'number' && touchStartY - y > SWIPE_THRESHOLD) enter()
    }
    const handleKeyDown = (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      const tag = String(event.target?.tagName || '').toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'button' || event.target?.isContentEditable) return
      if (ENTER_KEYS.has(event.key)) {
        event.preventDefault()
        enter()
      }
    }

    window.addEventListener('wheel', handleWheel, { passive: true })
    window.addEventListener('touchstart', handleTouchStart, { passive: true })
    window.addEventListener('touchmove', handleTouchMove, { passive: true })
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('wheel', handleWheel)
      window.removeEventListener('touchstart', handleTouchStart)
      window.removeEventListener('touchmove', handleTouchMove)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [active])
}
