import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router-dom'
import { useFamily } from '../../hooks/useFamily'
import Brand from '../Brand'
import { supabase } from '../../supabaseClient'
import { sendParentPasswordLink } from '../../lib/authStore'
import { useAction } from './shell/useAction'

const ParentShell = lazy(() => import('./shell/ParentShell'))

// The gate for every /parent address: nothing behind it renders until
// `unlocked`, and locking comes back here from any section.
export default function ParentPage({ user, onSignOut }) {
  const { active, unlocked, loading, error: loadError, store } = useFamily()
  const [password, setPassword] = useState('')
  const [emailSent, setEmailSent] = useState(false)
  const { busy, error, run } = useAction()
  if (unlocked && !loading && !loadError) return <Suspense fallback={<div className="login-page" role="status"><p>Opening the parent page…</p></div>}><ParentShell onSignOut={onSignOut} /></Suspense>
  return <main className="login-page"><section className="login-content family-panel">
    <Brand large />
    <h1>Parent access</h1>
    {loading ? <p role="status">Loading your family…</p> : loadError ? <><p role="alert">{loadError}</p><button onClick={() => store.load()}>Try again</button></> : <>
      <p>Enter your family account password to open parent controls.</p>
      <p>Signed in as {user.email}</p>
      <form className="login-form" onSubmit={event => { event.preventDefault(); const entered = password; setPassword(''); run(() => store.unlock(entered)) }}>
        <label htmlFor="parent-password">Parent password</label>
        <input id="parent-password" type="password" autoComplete="off" required value={password} onChange={event => setPassword(event.target.value)} />
        <button disabled={busy}>{busy ? 'Checking…' : 'Unlock parent controls'}</button>
      </form>
      <p>Signed in with Google, or forgot your password? Set a parent password using a link sent to your account’s email.</p>
      <button disabled={busy || emailSent} onClick={() => run(async () => {
        await sendParentPasswordLink(supabase, user.email, window.location.origin)
        setEmailSent(true)
      })}>{emailSent ? 'Email requested' : 'Forgot password? Email me a reset link'}</button>
      {emailSent && <p role="status">Check your account’s email and open the link to set your password. Then return here and enter it to unlock parent controls. If the link has expired, reopen this page to request another.</p>}
    </>}
    {error && <p role="alert">{error}</p>}
    {active && <Link to="/" onClick={() => { if (active.role === 'child') store.lock() }}>Back to {active.name}’s courses</Link>}
  </section></main>
}
