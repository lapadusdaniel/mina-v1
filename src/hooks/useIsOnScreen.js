import { useEffect, useState } from 'react'

// Whether an element is currently on screen. `topOffset` leaves out the part
// of the screen covered by a sticky bar. Pass the element itself (from a
// callback ref) so the observer starts when it mounts.
export function useIsOnScreen(element, { topOffset = 0 } = {}) {
  const [onScreen, setOnScreen] = useState(true)

  useEffect(() => {
    if (!element || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(
      (entries) => setOnScreen(entries.some((entry) => entry.isIntersecting)),
      { rootMargin: `-${Math.max(0, topOffset)}px 0px 0px 0px` },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [element, topOffset])

  return onScreen
}
