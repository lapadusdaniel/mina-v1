import { useCallback, useEffect, useState } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../firebase'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import {
  galleriesToRecategorize,
  normalizeCategoryList,
} from '../modules/galleries/gallery-categories'

// One list per photographer (users/{uid}.galleryCategories), shared by the
// dashboard filter and every gallery settings window through a small in-memory cache.
const CHANGE_EVENT = 'mina:gallery-categories'
const cache = new Map()

async function loadCategories(uid) {
  if (cache.has(uid)) return cache.get(uid)
  const snap = await getDoc(doc(db, 'users', uid))
  const list = normalizeCategoryList(snap.data()?.galleryCategories)
  cache.set(uid, list)
  return list
}

export function useGalleryCategories(uid) {
  const [categories, setCategories] = useState(() => (uid && cache.get(uid)) || normalizeCategoryList(null))

  useEffect(() => {
    if (!uid) return undefined
    let cancelled = false
    loadCategories(uid)
      .then((list) => { if (!cancelled) setCategories(list) })
      .catch(() => {})
    const onChange = (event) => {
      if (event.detail?.uid === uid) setCategories(event.detail.list)
    }
    window.addEventListener(CHANGE_EVENT, onChange)
    return () => {
      cancelled = true
      window.removeEventListener(CHANGE_EVENT, onChange)
    }
  }, [uid])

  const saveCategories = useCallback(async (nextList) => {
    if (!uid) return
    const list = normalizeCategoryList(nextList)
    await setDoc(doc(db, 'users', uid), { galleryCategories: list }, { merge: true })
    cache.set(uid, list)
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: { uid, list } }))
  }, [uid])

  // Rename or removal: the photographer's galleries in that category follow along.
  const recategorizeGalleries = useCallback(async (from, to = '') => {
    if (!uid) return 0
    const { galleries: galleriesService } = getAppServices()
    const owned = await galleriesService.listOwnerGalleries(uid)
    const updates = galleriesToRecategorize(owned, from, to)
    await Promise.all(updates.map(({ id, categoria }) => galleriesService.updateGallery(id, { categoria })))
    return updates.length
  }, [uid])

  return { categories, saveCategories, recategorizeGalleries }
}
