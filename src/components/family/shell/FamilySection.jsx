import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useFamily } from '../../../hooks/useFamily'
import { stop } from '../../../lib/playbackStore'
import { useAction } from './useAction'
import SoundSettings from './SoundSettings'
import LessonAccess from './LessonAccess'

// `adder` replaces the add-child form (a public account's PublicFamily passes
// its own, or null for none).
export default function FamilySection({ onSignOut, adder }) {
  const { profiles, store, isFamily } = useFamily()
  const { busy, error, run } = useAction()
  const [name, setName] = useState('')
  const navigate = useNavigate()
  return <>
    <p>Choose who will use this iPad. Kids can switch between child profiles themselves.</p>
    {error && <p role="alert">{error}</p>}
    <div className="family-profiles">{profiles.map(profile => <button key={profile.id} disabled={busy} onClick={() => run(() => {
      stop(); store.select(profile.id); navigate('/', { replace: true })
    })}>{profile.name}<span>{profile.role === 'parent' ? 'Parent' : 'Child'}</span></button>)}</div>
    {adder === undefined ? <form className="login-form" onSubmit={event => { event.preventDefault(); run(async () => { await store.create(name); setName('') }) }}>
      <label htmlFor="child-name">Nickname</label><input id="child-name" maxLength={60} required value={name} onChange={event => setName(event.target.value)} />
      <button disabled={busy}>Add child</button>
    </form> : adder}
    {!profiles.some(p => p.role === 'parent') && <button disabled={busy} onClick={() => run(() => store.create('Parent', 'parent'))}>Create parent profile</button>}
    <SoundSettings />
    {isFamily && <LessonAccess />}
    <button className="quiet-button" disabled={busy} onClick={() => run(async () => { if (!store.getSnapshot().unlocked) throw new Error('Parent sign-in required.'); await onSignOut() })}>Sign out of family account</button>
  </>
}
