import { useCallback, useEffect, useRef, useState } from 'react'
import { deliverPhotoFile, preparePhotoFile } from '../modules/galleries/photo-save'

const CLOSED = { status: 'closed', photoKey: '', file: null }

// Download flow for one photo: choose full quality or phone size, then save.
// On iPhone the photo goes through the share sheet so it lands in Photos.
export function usePhotoSave({ getPhotoBlob, onSaved }) {
  const [state, setState] = useState(CLOSED)
  const abortRef = useRef(null)

  const close = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setState(CLOSED)
  }, [])

  useEffect(() => () => abortRef.current?.abort(), [])

  const open = useCallback((photoKey) => {
    if (!photoKey) return
    abortRef.current?.abort()
    abortRef.current = null
    setState({ status: 'choose', photoKey, file: null })
  }, [])

  const finish = useCallback((result, file, photoKey) => {
    if (result === 'saved') {
      onSaved?.(1, [photoKey])
      setState(CLOSED)
    } else if (result === 'needs-tap') {
      setState({ status: 'ready', photoKey, file })
    } else {
      setState(CLOSED)
    }
  }, [onSaved])

  const choose = useCallback(async (variant) => {
    const photoKey = state.photoKey
    if (!photoKey || state.status !== 'choose') return
    const controller = new AbortController()
    abortRef.current = controller
    setState({ status: 'preparing', photoKey, file: null })
    let file = null
    try {
      file = await preparePhotoFile(getPhotoBlob, photoKey, variant, { signal: controller.signal })
    } catch (error) {
      if (controller.signal.aborted || error?.name === 'AbortError') return
      console.error(error)
      setState({ status: 'error', photoKey, file: null })
      return
    }
    if (controller.signal.aborted) return
    abortRef.current = null
    const result = await deliverPhotoFile(file)
    finish(result, file, photoKey)
  }, [finish, getPhotoBlob, state.photoKey, state.status])

  // Second tap on iPhone: the share sheet must open straight from a tap.
  const saveReady = useCallback(async () => {
    if (state.status !== 'ready' || !state.file) return
    const result = await deliverPhotoFile(state.file)
    finish(result, state.file, state.photoKey)
  }, [finish, state.file, state.photoKey, state.status])

  return { state, open, choose, saveReady, close }
}
