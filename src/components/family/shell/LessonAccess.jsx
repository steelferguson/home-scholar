import { useEffect, useState } from 'react'
import { useFamily } from '../../../hooks/useFamily'
import { supabase } from '../../../supabaseClient'
import { useAction } from './useAction'

async function access(child, action) {
  const { data, error } = await supabase.rpc('lesson_agent_access', { p_profile_id: child.id, p_action: action })
  if (error || !data) throw new Error('Could not check lesson access. Please try again.')
  return data
}

function ChildAccess({ child }) {
  const { store } = useFamily()
  const { busy, error, run, setError } = useAction()
  const [grant, setGrant] = useState(null)
  const [action, setAction] = useState('')
  const [removed, setRemoved] = useState(false)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let active = true
    access(child, 'status').then(data => { if (active) setGrant(data) })
      .catch(() => { if (active) setError('Could not load access. Choose the child again to retry.') })
    return () => { active = false }
  }, [child, setError])

  // Keep the one-time secret out of browser storage and off a shared screen.
  useEffect(() => {
    if (!grant?.token) return
    const hide = () => setGrant(current => ({ ...current, token: null }))
    const timeout = setTimeout(hide, 120000)
    document.addEventListener('visibilitychange', hide)
    return () => { clearTimeout(timeout); document.removeEventListener('visibilitychange', hide) }
  }, [grant])

  function confirm(event) {
    event.preventDefault()
    if (busy) return
    const form = event.currentTarget
    const password = new FormData(form).get('password')
    form.reset()
    run(async () => {
      await store.unlock(password)
      const result = await access(child, action)
      setGrant(result)
      setRemoved(action === 'revoke')
      setCopied(false)
      setAction('')
    })
  }

  const issue = grant?.expiresAt ? 'Replace key' : 'Create key'
  return <>
    {error && <p role="alert">{error}</p>}
    {!grant ? !error && <p role="status">Checking access…</p> : <>
      <p role="status">{grant.expiresAt
        ? `Key for ${child.name} expires ${new Date(grant.expiresAt).toLocaleDateString()}.`
        : removed ? `Access revoked for ${child.name}.` : `No active key for ${child.name}.`}</p>
      {grant.token ? <>
        <p>Save this key in your agent’s secret settings. It disappears when you leave or after two minutes.</p>
        <input aria-label="Lesson API key" readOnly value={grant.token} onFocus={event => event.target.select()} />
        <button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(grant.token); setCopied(true) }
          catch { setError('Select the key and copy it manually.') }
        }}>{copied ? 'Copied' : 'Copy key'}</button>
        <button type="button" onClick={() => setGrant({ ...grant, token: null })}>Hide key</button>
      </> : action ? <form className="grid gap-3" onSubmit={confirm}>
        <p>{action === 'revoke' ? `Agents using this key will lose access to ${child.name}’s lessons immediately.`
          : `Anyone with this key can read ${child.name}’s lesson history and saved plans for 90 days. Any previous key will stop working.`}</p>
        <label htmlFor="lesson-password">Confirm your parent password</label>
        <input id="lesson-password" type="password" name="password" autoComplete="current-password" required disabled={busy} />
        <button type="submit" disabled={busy} className="pd-button is-primary">{action === 'revoke' ? 'Confirm revocation' : `${issue} for ${child.name}`}</button>
        <button type="button" disabled={busy} onClick={() => { setAction(''); setError(null) }}>Cancel</button>
      </form> : <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => setAction('rotate')}>{issue}</button>
        {grant.expiresAt && <button type="button" onClick={() => setAction('revoke')}>Revoke key</button>}
      </div>}
    </>}
  </>
}

export default function LessonAccess() {
  const { profiles } = useFamily()
  const [id, select] = useState('')
  const children = profiles.filter(profile => profile.role === 'child')
  const child = children.find(profile => profile.id === id)
  if (!children.length) return null
  return <section className="pd-card pd-share min-w-0" aria-labelledby="lesson-access-title">
    <h2 id="lesson-access-title">Lesson API access</h2>
    <p>Let an agent read one child’s name, saved plans, completed lessons and skills. It can’t change work or see answers, scores, photos or money.</p>
    <label className="pd-picker"><span>Share lessons for</span>
      <select value={id} onChange={event => select(event.target.value)}>
        <option value="">Choose a child</option>
        {children.map(profile => <option key={profile.id} value={profile.id}>{profile.name}</option>)}
      </select>
    </label>
    {child && <ChildAccess key={child.id} child={child} />}
    <a className="underline" href="/lesson-api.openapi.json" target="_blank" rel="noreferrer">Open API specification</a>
  </section>
}
