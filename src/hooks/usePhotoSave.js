import { useCallback, useEffect, useRef, useState } from 'react'
import { deliverPhotoFile, preparePhotoFile } from '../modules/galleries/photo-save'

const CLOSED = { status: 'closed', photoKey: '', file: null, variant: '', quiet: false }
const DONE_NOTICE_MS = 4000

// Download flow for one photo: choose full quality or phone size, then save.
// On iPhone the photo goes through the share sheet so it lands in Photos.
// The first choice is kept for the rest of the visit (until a refresh): later
// photos download straight away, with a small notice offering "Change".
export function usePhotoSave({ getPhotoBlob, onSaved }) {
  const [state, setState] = useState(CLOSED)
  const [rememberedVariant, setRememberedVariant] = useState('')
  const abortRef = useRef(null)
  const noticeTimerRef = useRef(null)

  const clearNoticeTimer = () => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current)
    noticeTimerRef.current = null
  }

  const close = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    clearNoticeTimer()
    setState(CLOSED)
  }, [])

  useEffect(() => () => {
    abortRef.current?.abort()
    clearNoticeTimer()
  }, [])

  const finish = useCallback((result, file, photoKey, variant, quiet) => {
    if (result === 'saved') {
      onSaved?.(1, [photoKey])
      if (quiet) {
        setState({ status: 'done', photoKey, file: null, variant, quiet })
        clearNoticeTimer()
        noticeTimerRef.current = setTimeout(() => {
          noticeTimerRef.current = null
          setState((current) => (current.status === 'done' ? CLOSED : current))
        }, DONE_NOTICE_MS)
      } else {
        setState(CLOSED)
      }
    } else if (result === 'needs-tap') {
      setState({ status: 'ready', photoKey, file, variant, quiet: false })
    } else {
      setState(CLOSED)
    }
  }, [onSaved])

  const run = useCallback(async (photoKey, variant, quiet) => {
    abortRef.current?.abort()
    clearNoticeTimer()
    const controller = new AbortController()
    abortRef.current = controller
    setState({ status: 'preparing', photoKey, file: null, variant, quiet })
    let file = null
    try {
      file = await preparePhotoFile(getPhotoBlob, photoKey, variant, { signal: controller.signal })
    } catch (error) {
      if (controller.signal.aborted || error?.name === 'AbortError') return
      console.error(error)
      setState({ status: 'error', photoKey, file: null, variant, quiet: false })
      return
    }
    if (controller.signal.aborted) return
    abortRef.current = null
    const result = await deliverPhotoFile(file)
    finish(result, file, photoKey, variant, quiet)
  }, [finish, getPhotoBlob])

  const open = useCallback((photoKey) => {
    if (!photoKey) return
    if (rememberedVariant) {
      run(photoKey, rememberedVariant, true)
      return
    }
    abortRef.current?.abort()
    abortRef.current = null
    clearNoticeTimer()
    setState({ status: 'choose', photoKey, file: null, variant: '', quiet: false })
  }, [rememberedVariant, run])

  const choose = useCallback((variant) => {
    const photoKey = state.photoKey
    if (!photoKey || state.status !== 'choose') return
    setRememberedVariant(variant)
    run(photoKey, variant, false)
  }, [run, state.photoKey, state.status])

  // "Change" on the notice: show the choice again for the same photo.
  const change = useCallback(() => {
    const photoKey = state.photoKey
    abortRef.current?.abort()
    abortRef.current = null
    clearNoticeTimer()
    setRememberedVariant('')
    setState(photoKey ? { status: 'choose', photoKey, file: null, variant: '', quiet: false } : CLOSED)
  }, [state.photoKey])

  // Second tap on iPhone: the share sheet must open straight from a tap.
  const saveReady = useCallback(async () => {
    if (state.status !== 'ready' || !state.file) return
    const result = await deliverPhotoFile(state.file)
    finish(result, state.file, state.photoKey, state.variant, false)
  }, [finish, state.file, state.photoKey, state.status, state.variant])

  return { state, open, choose, change, saveReady, close }
}
