import { useState } from 'react'
import { useFamily } from '../../../hooks/useFamily'
import { stop } from '../../../lib/playbackStore'
import { useAction } from './useAction'

// A public account only: delete the account after the password (familyStore.deleteAccount).
export default function AccountSection() {
  const { store } = useFamily()
  const { busy, error, run, setError } = useAction()
  const [deleting, setDeleting] = useState(false)
  const [password, setPassword] = useState('')
  return <form className="login-form" aria-label="Your account" onSubmit={event => { event.preventDefault()
    const entered = password; setPassword(''); run(async () => { stop(); await store.deleteAccount(entered) }) }}>
    {!deleting ? <button type="button" disabled={busy} onClick={() => setDeleting(true)}>Delete account</button> : <>
      <p>This deletes your account, every child and all progress. It cannot be undone.</p>
      <label htmlFor="delete-password">Password</label>
      <input id="delete-password" type="password" autoComplete="off" required value={password} onChange={event => setPassword(event.target.value)} />
      <p>Signed in with Google? Lock parent controls, then use the password setup link first.</p>
      <button disabled={busy}>Delete everything</button>
      <button type="button" className="quiet-button" disabled={busy} onClick={() => { setDeleting(false); setPassword(''); setError(null) }}>Cancel</button>
    </>}
    {error && <p role="alert">{error}</p>}
  </form>
}
