import { lazy, Suspense, useEffect, useState } from 'react'
import { tt } from './i18n'
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import './App.css'
import Login from './components/login.jsx'
import Register from './components/Register.jsx'
import { getAppServices } from './core/bootstrap/appBootstrap'
import { useTheme } from './hooks/useTheme'
import Termeni from './pages/Termeni'
import Confidentialitate from './pages/Confidentialitate'
import Refund from './pages/Refund'
import VerifyEmail from './pages/VerifyEmail'
import AnalyticsConsent from './components/AnalyticsConsent'
import { ANALYTICS_CONSENT_EVENT, trackEvent, trackPageView } from './services/analytics'

const Dashboard = lazy(() => import('./components/Dashboard.jsx'))
const ClientGallery = lazy(() => import('./components/ClientGallery.jsx'))
const PhotographerSite = lazy(() => import('./components/PhotographerSite.jsx'))
const LandingPage = lazy(() => import('./components/LandingPage.jsx'))
const LocalizedLanding = lazy(() => import('./pages/LocalizedLanding.jsx'))
const AdminPanel = lazy(() => import('./components/AdminPanel.jsx'))
const PhotographerCard = lazy(() => import('./pages/PhotographerCard.jsx'))

const authService = getAppServices().auth
const sitesService = getAppServices().sites
const galleriesService = getAppServices().galleries

function FullscreenLoader() {
  return (
    <div style={{
      height: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
    }}>
      <span style={{
  fontFamily: "'Cormorant Garamond', Georgia, serif",
  fontWeight: 300,
  fontSize: '2.2rem',
  letterSpacing: '0.15em',
  color: '#1d1d1f',
  fontStyle: 'normal',
  textDecoration: 'none'
}}>MINA</span>
    </div>
  )
}

// ── SlugRouter ────────────────────────────────
// Verifică în Firestore dacă slug-ul aparține unui site de fotograf
// sau unei galerii client. Loading state cu logo pulsând.
function SlugRouter() {
  const { slug } = useParams()
  const [target, setTarget] = useState(null) // 'site' | 'gallery' | 'notfound'

  useEffect(() => {
    if (!slug) { setTarget('notfound'); return }
    let cancelled = false

    const check = async () => {
      try {
        const resolved = await sitesService.resolveSlugTarget(slug)
        if (!cancelled) setTarget(resolved)
      } catch (err) {
        console.error('SlugRouter error:', err)
        if (!cancelled) setTarget('notfound')
      }
    }

    check()
    return () => { cancelled = true }
  }, [slug])

  if (target === null) {
    return (
      <div style={{
        height: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#fff',
        fontFamily: "'DM Serif Display', Georgia, serif",
      }}>
        <style>{`
          @keyframes minaLogoPulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.25; }
          }
        `}</style>
        <p style={{
          margin: 0,
          animation: 'minaLogoPulse 1.8s ease-in-out infinite',
        }}>
          <span style={{
  fontFamily: "'Cormorant Garamond', Georgia, serif",
  fontWeight: 300,
  fontSize: '2.2rem',
  letterSpacing: '0.15em',
  color: '#1d1d1f',
  fontStyle: 'normal',
  textDecoration: 'none'
}}>MINA</span>
        </p>
      </div>
    )
  }

  if (target === 'site') return <PhotographerSite />
  if (target === 'gallery') return <ClientGallery />
  return <Navigate to="/" replace />
}

function GallerySlugRouter() {
  const { slug } = useParams()
  const [resolvedGalleryId, setResolvedGalleryId] = useState(null)
  const [loadingSlug, setLoadingSlug] = useState(true)

  useEffect(() => {
    let cancelled = false

    const resolveGallerySlug = async () => {
      if (!slug) {
        if (!cancelled) setLoadingSlug(false)
        return
      }

      try {
        const galleryId = await galleriesService.getGalleryIdBySlug(slug)
        if (!cancelled) setResolvedGalleryId(galleryId || null)
      } catch (error) {
        console.error('GallerySlugRouter error:', error)
        if (!cancelled) setResolvedGalleryId(null)
      } finally {
        if (!cancelled) setLoadingSlug(false)
      }
    }

    resolveGallerySlug()
    return () => { cancelled = true }
  }, [slug])

  if (loadingSlug) return <FullscreenLoader />
  if (!resolvedGalleryId) return <Navigate to="/" replace />
  return <ClientGallery resolvedGalleryId={resolvedGalleryId} />
}

function AuthLayout({ children }) {
  return <div style={{ fontFamily: 'Arial, sans-serif' }}>{children}</div>
}

function ProtectedDashboard({ user, onLogout, initialTab, theme, setTheme }) {
  if (!user) return <Navigate to="/" replace />
  return (
    <div style={{ fontFamily: 'Arial, sans-serif' }}>
      <Dashboard user={user} onLogout={onLogout} initialTab={initialTab} theme={theme} setTheme={setTheme} />
    </div>
  )
}

function App() {
  const [user, setUser] = useState(null)
  const [loadingAuth, setLoadingAuth] = useState(true)
  const navigate = useNavigate()
  const location = useLocation()
  const { theme, setTheme } = useTheme(user?.uid)

  useEffect(() => {
    const unsubscribe = authService.watchSession((sessionUser) => {
      setUser(sessionUser)
      setLoadingAuth(false)
    })
    return () => unsubscribe()
  }, [])

  useEffect(() => {
    trackPageView({ pathname: location.pathname, search: location.search })
  }, [location.pathname, location.search])

  useEffect(() => {
    const trackCurrentPageAfterConsent = (event) => {
      if (event.detail?.granted === true) {
        trackPageView({ pathname: location.pathname, search: location.search })
      }
    }
    window.addEventListener(ANALYTICS_CONSENT_EVENT, trackCurrentPageAfterConsent)
    return () => window.removeEventListener(ANALYTICS_CONSENT_EVENT, trackCurrentPageAfterConsent)
  }, [location.pathname, location.search])

  const handleLogin = (userData) => {
    trackEvent('login', { method: 'email' })
    setUser(userData)
    navigate('/dashboard')
  }
  const handleRegister = (userData) => {
    trackEvent('sign_up', { method: 'email' })
    setUser(userData)
    const registrationParams = new URLSearchParams(window.location.search)
    const selectedPlan = String(registrationParams.get('plan') || '').trim().toLowerCase()
    const selectedCycle = registrationParams.get('cycle') === 'yearly' ? 'yearly' : 'monthly'
    if (selectedPlan && selectedPlan !== 'free') {
      navigate(`/dashboard?tab=abonament&cycle=${selectedCycle}&plan=${encodeURIComponent(selectedPlan)}`)
      return
    }
    navigate('/dashboard')
  }
  const handleLogout = async () => {
    if (!window.confirm(tt('app.confirm_logout'))) return
    try { await authService.logout() } catch (e) { console.error(e) }
    setUser(null)
    navigate('/')
  }

  if (loadingAuth) {
    return (
      <div style={{
        height: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <span style={{
  fontFamily: "'Cormorant Garamond', Georgia, serif",
  fontWeight: 300,
  fontSize: '2.2rem',
  letterSpacing: '0.15em',
  color: '#1d1d1f',
  fontStyle: 'normal',
  textDecoration: 'none'
}}>MINA</span>
      </div>
    )
  }

  return (
    <>
      <Suspense fallback={<FullscreenLoader />}>
        <Routes>
        <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <AuthLayout><Login onLogin={handleLogin} onSwitchToRegister={() => navigate('/register')} /></AuthLayout>} />
        <Route path="/register" element={user ? <Navigate to="/dashboard" replace /> : <AuthLayout><Register onRegister={handleRegister} onSwitchToLogin={() => navigate('/login')} /></AuthLayout>} />
        <Route path="/dashboard" element={<ProtectedDashboard user={user} onLogout={handleLogout} theme={theme} setTheme={setTheme} />} />
        <Route path="/settings" element={<ProtectedDashboard user={user} onLogout={handleLogout} initialTab="setari" theme={theme} setTheme={setTheme} />} />
        <Route path="/admin" element={<AdminPanel user={user} />} />
        <Route path="/termeni" element={<Termeni />} />
        <Route path="/confidentialitate" element={<Confidentialitate />} />
        <Route path="/refund" element={<Refund />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/g/:slug" element={<GallerySlugRouter />} />
        <Route path="/gallery/:id" element={<ClientGallery />} />
        <Route path="/card/:uid" element={<PhotographerCard />} />
        <Route path="/" element={<LandingPage user={user} />} />
        <Route path="/en" element={<LocalizedLanding pageLang="en" user={user} />} />
        <Route path="/ro" element={<LocalizedLanding pageLang="ro" user={user} />} />
        <Route path="/:slug" element={<SlugRouter />} />
        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <AnalyticsConsent />
    </>
  )
}

export default App
