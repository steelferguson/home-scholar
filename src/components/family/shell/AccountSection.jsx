import { useState } from 'react'
import { useFamily } from '../../../hooks/useFamily'
import { stop } from '../../../lib/playbackStore'
import { useAction } from './useAction'

// A public account only: delete the account after the password, or the account
// email when there is no password (familyStore.deleteAccount).
export default function AccountSection() {
  const { store } = useFamily()
  const { busy, error, run, setError } = useAction()
  const [deleting, setDeleting] = useState(false)
  const [entry, setEntry] = useState('')
  return <form className="login-form" aria-label="Your account" onSubmit={event => { event.preventDefault()
    const entered = entry; setEntry(''); run(async () => { stop(); await store.deleteAccount(entered) }) }}>
    {!deleting ? <button type="button" disabled={busy} onClick={() => setDeleting(true)}>Delete account</button> : <>
      <p>This deletes your account, every child and all progress. It cannot be undone.</p>
      <label htmlFor="delete-confirm">{store.noPassword ? 'Type your account email to confirm' : 'Password'}</label>
      <input id="delete-confirm" type={store.noPassword ? 'email' : 'password'} autoComplete="off" required value={entry} onChange={event => setEntry(event.target.value)} />
      <button disabled={busy}>Delete everything</button>
      <button type="button" className="quiet-button" disabled={busy} onClick={() => { setDeleting(false); setEntry(''); setError(null) }}>Cancel</button>
    </>}
    {error && <p role="alert">{error}</p>}
  </form>
}
