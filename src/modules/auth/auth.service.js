import {
  createUserWithEmailAndPassword,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload as reloadFirebaseUser,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { getLocale } from '../../i18n/locale.js'

function normalizeUser(firebaseUser, profileData) {
  if (!firebaseUser) return null
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    emailVerified: firebaseUser.emailVerified === true,
    name:
      profileData?.name ||
      firebaseUser.displayName ||
      (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'Utilizator'),
    brandName: profileData?.brandName || '',
    plan: profileData?.plan || undefined,
    role: profileData?.role || 'user',
    isAdmin: profileData?.isAdmin === true,
  }
}

function buildDefaultProfile(firebaseUser) {
  const fallbackName = firebaseUser?.displayName
    || (firebaseUser?.email ? firebaseUser.email.split('@')[0] : 'Utilizator')

  return {
    name: fallbackName || 'Utilizator',
    brandName: '',
    email: firebaseUser?.email || '',
    createdAt: new Date().toISOString(),
    plan: 'Free',
    role: 'user',
    isAdmin: false,
    status: 'active',
    language: getLocale().lang,
  }
}

async function ensureUserProfileDoc(db, firebaseUser) {
  if (!firebaseUser?.uid) return null
  const ref = doc(db, 'users', firebaseUser.uid)
  const snap = await getDoc(ref)
  if (snap.exists()) {
    const data = snap.data() || {}
    // Emails are sent in the account's language, so keep it in step with the UI.
    // A visit to /en or /ro sets the language of that visit only, not the account's.
    const { lang, source } = getLocale()
    if (source !== 'page' && data.language !== lang) {
      setDoc(ref, { language: lang }, { merge: true }).catch(() => {})
    }
    return data
  }

  const payload = buildDefaultProfile(firebaseUser)
  await setDoc(ref, payload, { merge: true })
  return payload
}

export function createAuthModule({ auth, db, functions }) {
  const sendBrandedVerificationEmail = httpsCallable(functions, 'sendBrandedVerificationEmail')

  return {
    auth,
    db,
    async getCurrentIdToken(forceRefresh = false) {
      if (!auth.currentUser) return null
      return auth.currentUser.getIdToken(forceRefresh)
    },

    async getCurrentUser() {
      const current = auth.currentUser
      if (!current) return null
      const profile = await ensureUserProfileDoc(db, current)
      return normalizeUser(current, profile)
    },

    async refreshCurrentUser() {
      const current = auth.currentUser
      if (!current) return null
      await reloadFirebaseUser(current)
      await current.getIdToken(true)
      const profile = await ensureUserProfileDoc(db, current)
      return normalizeUser(current, profile)
    },

    async sendVerificationEmail() {
      const current = auth.currentUser
      if (!current) throw new Error('Trebuie să fii autentificat.')
      if (current.emailVerified) return { alreadyVerified: true }
      const response = await sendBrandedVerificationEmail()
      return response.data || { sent: true }
    },

    watchSession(onChange) {
      return onAuthStateChanged(auth, async (firebaseUser) => {
        if (!firebaseUser) {
          onChange(null)
          return
        }
        try {
          const profile = await ensureUserProfileDoc(db, firebaseUser)
          onChange(normalizeUser(firebaseUser, profile))
        } catch {
          onChange(normalizeUser(firebaseUser, null))
        }
      })
    },

    async loginWithEmail({ email, password }) {
      const userCredential = await signInWithEmailAndPassword(auth, email, password)
      const profile = await ensureUserProfileDoc(db, userCredential.user)
      return normalizeUser(userCredential.user, profile)
    },

    async registerWithEmail({ name, brandName, email, password }) {
      const userCredential = await createUserWithEmailAndPassword(auth, email, password)
      const uid = userCredential.user.uid

      await updateProfile(userCredential.user, { displayName: name })

      await setDoc(doc(db, 'users', uid), {
        name,
        brandName,
        email,
        createdAt: new Date().toISOString(),
        plan: 'Free',
        role: 'user',
        isAdmin: false,
        status: 'active',
        language: getLocale().lang,
      })

      await setDoc(doc(db, 'setariFotografi', uid), {
        brandName,
        logo: '',
        website: '',
        telefon: '',
        descriere: '',
        categorii: ['Nunți', 'Botezuri', 'Corporate', 'Portret'],
        createdAt: new Date().toISOString(),
      })

      try {
        await sendBrandedVerificationEmail()
      } catch (error) {
        console.warn('Nu am putut trimite automat emailul de verificare:', error)
      }

      return normalizeUser(userCredential.user, {
        name,
        brandName,
        plan: 'Free',
        role: 'user',
        isAdmin: false,
      })
    },

    // "Continue with Google". A first sign-in makes the same account as the
    // form does (Free plan, language); the e-mail comes already confirmed.
    // If the browser blocks the Google window, the page goes to Google and
    // comes back signed in (the session watcher picks it up).
    async signInWithGoogle() {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      let credential
      try {
        credential = await signInWithPopup(auth, provider)
      } catch (error) {
        if (error?.code === 'auth/popup-blocked' || error?.code === 'auth/operation-not-supported-in-this-environment') {
          await signInWithRedirect(auth, provider)
          return { redirecting: true }
        }
        throw error
      }
      const firebaseUser = credential.user
      const isNew = getAdditionalUserInfo(credential)?.isNewUser === true
      const profile = await ensureUserProfileDoc(db, firebaseUser)
      if (isNew) {
        await setDoc(doc(db, 'setariFotografi', firebaseUser.uid), {
          brandName: '',
          logo: '',
          website: '',
          telefon: '',
          descriere: '',
          categorii: ['Nunți', 'Botezuri', 'Corporate', 'Portret'],
          createdAt: new Date().toISOString(),
        }, { merge: true }).catch(() => {})
      }
      return { user: normalizeUser(firebaseUser, profile), isNew }
    },

    async logout() {
      await signOut(auth)
    },
  }
}
