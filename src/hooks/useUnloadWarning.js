import { useEffect } from 'react'

// While `active` (photos uploading), closing or reloading the page asks first.
// The browser shows its own text; it cannot be customised.
export function useUnloadWarning(active) {
  useEffect(() => {
    if (!active) return undefined
    const handler = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [active])
}
