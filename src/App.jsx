import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import { useNativeAudioSync } from './hooks/useNativeAudioSync'
import { isNativeShell } from './lib/nativeBridge'
import Login from './pages/Login'
import ChildPlan from './pages/ChildPlan'
import Dashboard from './pages/Dashboard'
import Course from './pages/Course'
import Lesson from './pages/Lesson'
import Path from './pages/Path'
import ProgressProvider from './components/ProgressProvider'
import Brand from './components/Brand'
import FamilyProvider from './components/family/FamilyProvider'
import PasswordSetup from './components/family/PasswordSetup'
import ParentPage from './components/family/ParentPage'
import WalletProvider from './components/wallet/WalletProvider'
import { WalletContext } from './hooks/useWallet'
import { useFamily } from './hooks/useFamily'
import { isPlanned } from './lib/courseAccess'
import { stop } from './lib/playbackStore'

// Shell only: audio keeps playing after you leave the lesson page
const MiniPlayer = lazy(() => import('./components/audio/MiniPlayer'))
// Parent-only printables: behind the same parent lock as the parent page
const Printables = lazy(() => import('./pages/Printables'))

function ParentPrint({ user, onSignOut }) {
  const { unlocked, isFamily } = useFamily()
  if (!unlocked || !isFamily) return <ParentPage user={user} onSignOut={onSignOut} />
  return <Suspense fallback={<p role="status">Loading printables…</p>}><Printables /></Suspense>
}

function NativeAudioSync({ userId }) {
  const retry = useNativeAudioSync(userId)
  return retry ? <div role="alert" className="inline-notice">Your audio lesson is waiting to save. <button onClick={retry}>Retry save</button></div> : null
}

// A public account has no wallet: nothing on its screens loads wallet rows, and
// a parent's finish pays nothing, as award() answers for any non-child.
const NO_WALLET = { award: async () => null }
function FamilyWallet({ userId, children }) {
  const { isFamily } = useFamily()
  if (!isFamily) return <WalletContext.Provider value={NO_WALLET}>{children}</WalletContext.Provider>
  return <WalletProvider userId={userId}>{children}</WalletProvider>
}

function FamilyApp({ user, signOut }) {
  const { active, isFamily, loading, store } = useFamily()
  const planned = isPlanned(active, isFamily)
  const handleSignOut = async () => {
    stop()
    const { error } = await signOut()
    if (error) throw new Error('Could not sign out. Please try again.')
    store.lock()
  }
  if (loading) return <p role="status">Loading your family…</p>
  return <BrowserRouter>
    {!active ? <Routes>
        <Route path="/parent/print" element={<ParentPrint user={user} onSignOut={handleSignOut} />} />
        <Route path="*" element={<ParentPage user={user} onSignOut={handleSignOut} />} />
      </Routes> :
      <ProgressProvider key={active.id} userId={user.id} profileId={active.id}>
        <FamilyWallet userId={user.id}>
        <NativeAudioSync userId={user.id} />
        <Routes>
          <Route path="/parent" element={<ParentPage user={user} onSignOut={handleSignOut} />} />
          <Route path="/parent/print" element={<ParentPrint user={user} onSignOut={handleSignOut} />} />
          <Route path="/" element={planned ? <ChildPlan user={user} /> : <Dashboard user={user} />} />
          <Route path="/path" element={isFamily ? <Path user={user} /> : <Navigate to="/" replace />} />
          <Route path="/course/:slug" element={planned ? <ChildPlan user={user} /> : <Course user={user} />} />
          <Route path="/course/:slug/lesson/:number" element={planned ? <ChildPlan user={user} /> : <Lesson user={user} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        {isNativeShell && <Suspense fallback={null}><MiniPlayer /></Suspense>}
        </FamilyWallet>
      </ProgressProvider>}
  </BrowserRouter>
}

export default function App() {
  const { user, loading, signInWithEmail, signUpWithEmail, signInWithGoogle, sendPasswordResetLink, signOut, recoveryUserId, setRecoveryPassword, cancelRecovery } = useAuth()
  if (loading) return <div className="login-page" role="status"><Brand large /><p>Opening your learning space…</p></div>
  if (recoveryUserId) return <PasswordSetup onSave={setRecoveryPassword} onCancel={cancelRecovery} />
  if (!user) return <Login onEmailSignIn={signInWithEmail} onEmailSignUp={signUpWithEmail} onGoogleSignIn={signInWithGoogle} onForgotPassword={sendPasswordResetLink} />
  return <FamilyProvider key={user.id} user={user}><FamilyApp user={user} signOut={signOut} /></FamilyProvider>
}
