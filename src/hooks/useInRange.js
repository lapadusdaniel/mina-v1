import { useEffect, useState } from 'react'

// True while the element is within `rootMargin` of the screen, false again once
// it is far away. The client gallery uses it so a phone only keeps the photos
// around the one being looked at: a wedding of 1700 photos kept in memory
// makes Safari on iPhone close the page.
export function useInRange(ref, { rootMargin = '1500px 0px' } = {}) {
  const [inRange, setInRange] = useState(false)

  useEffect(() => {
    const element = ref.current
    if (!element) return undefined
    if (typeof IntersectionObserver === 'undefined') {
      setInRange(true)
      return undefined
    }
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1]
      if (entry) setInRange(entry.isIntersecting)
    }, { rootMargin })
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, rootMargin])

  return inRange
}
