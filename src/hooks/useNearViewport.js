import { useEffect, useState } from 'react'

// True once the element has come within `rootMargin` of the screen, and stays
// true. Used so a gallery of 1700 photos only loads the thumbnails people are
// about to see, instead of all of them at once.
export function useNearViewport(ref, { rootMargin = '800px 0px' } = {}) {
  const [near, setNear] = useState(false)

  useEffect(() => {
    if (near) return undefined
    const element = ref.current
    if (!element) return undefined
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true)
      return undefined
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setNear(true)
        observer.disconnect()
      }
    }, { rootMargin })
    observer.observe(element)
    return () => observer.disconnect()
  }, [near, ref, rootMargin])

  return near
}
