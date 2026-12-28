import { useEffect, useRef } from 'react'

const FLAG = 'minaOverlay'

// The phone's Back button closes what is open on top (a photo) instead of
// leaving the page.
export function useBackToClose(open, onClose) {
  const onCloseRef = useRef(onClose)
  const openRef = useRef(open)
  const entryRef = useRef(false)
  const leavingRef = useRef(false)

  useEffect(() => { onCloseRef.current = onClose }, [onClose])

  useEffect(() => {
    openRef.current = open
    const addEntry = () => {
      window.history.pushState({ ...window.history.state, [FLAG]: true }, '')
      entryRef.current = true
    }
    if (open && !entryRef.current && !leavingRef.current) addEntry()
    if (!open && entryRef.current) {
      // Closed with X or a swipe: take our own entry out of the history.
      entryRef.current = false
      if (window.history.state?.[FLAG]) {
        leavingRef.current = true
        window.history.back()
      }
    }

    const handlePop = () => {
      if (leavingRef.current) {
        leavingRef.current = false
        if (openRef.current) addEntry()
        return
      }
      if (!entryRef.current) return
      entryRef.current = false
      onCloseRef.current?.()
    }
    window.addEventListener('popstate', handlePop)
    return () => window.removeEventListener('popstate', handlePop)
  }, [open])
}
