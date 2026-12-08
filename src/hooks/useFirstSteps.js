import { useCallback, useEffect, useMemo, useState } from 'react'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { getAppServices } from '../core/bootstrap/appBootstrap'
import { computeFirstSteps } from '../modules/onboarding/first-steps'

const STEP_EVENT = 'mina:first-step'

// Saves a step that has no other trace ("preview", "send") or the dismissal.
// Never throws: the checklist must not get in the way of the real action.
export async function markFirstStep(step) {
  const uid = auth.currentUser?.uid
  if (!uid || !['preview', 'send', 'dismissed'].includes(step)) return
  try {
    window.dispatchEvent(new CustomEvent(STEP_EVENT, { detail: { step } }))
    await setDoc(doc(db, 'users', uid), { onboarding: { [`${step}At`]: serverTimestamp() } }, { merge: true })
  } catch (_) {
    // ignore: the step simply stays open
  }
}

export function useFirstSteps({ user, galerii, emailVerified, refreshKey }) {
  const [brand, setBrand] = useState(null)
  const [flags, setFlags] = useState(null)
  const uid = user?.uid || ''

  useEffect(() => {
    if (!uid) return undefined
    let cancelled = false
    const { sites: sitesService } = getAppServices()
    Promise.all([
      sitesService.getCardProfile(uid).catch(() => null),
      sitesService.getProfile(uid).catch(() => null),
      getDoc(doc(db, 'users', uid)).then((snap) => snap.data()?.onboarding || {}).catch(() => ({})),
    ]).then(([card, profile, onboarding]) => {
      if (cancelled) return
      setBrand({
        numeBrand: card?.numeBrand ?? profile?.brandName ?? '',
        logoUrl: card?.logoUrl ?? profile?.logoUrl ?? '',
        whatsapp: card?.whatsapp ?? card?.telefon ?? profile?.whatsappNumber ?? '',
        instagram: card?.instagram ?? profile?.instagramUrl ?? '',
        email: card?.email ?? profile?.emailContact ?? '',
        website: card?.website ?? profile?.websiteUrl ?? '',
      })
      setFlags(onboarding)
    })
    return () => { cancelled = true }
  }, [uid, refreshKey])

  useEffect(() => {
    const onStep = (event) => {
      const step = event?.detail?.step
      if (step) setFlags((prev) => ({ ...(prev || {}), [`${step}At`]: Date.now() }))
    }
    window.addEventListener(STEP_EVENT, onStep)
    return () => window.removeEventListener(STEP_EVENT, onStep)
  }, [])

  const state = useMemo(
    () => computeFirstSteps({ emailVerified, brand: brand || {}, galleries: galerii, flags: flags || {} }),
    [brand, emailVerified, flags, galerii],
  )
  const dismiss = useCallback(() => { void markFirstStep('dismissed') }, [])

  return { ...state, ready: brand !== null && flags !== null, dismiss }
}
