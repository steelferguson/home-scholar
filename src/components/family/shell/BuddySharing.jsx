import { useState } from 'react'
import { supabase } from '../../../supabaseClient'
import { useFamily } from '../../../hooks/useFamily'
import { useAction } from './useAction'
import { HOME_BASE } from './planTransfer'

export default function BuddySharing({ child }) {
  const { store } = useFamily()
  const { busy, error, run, setError } = useAction()
  const [open, setOpen] = useState(false)
  const [links, setLinks] = useState(null)
  const [editing, setEditing] = useState(null)

  function refresh() {
    setLinks(null)
    setEditing(null)
    run(async () => {
      const { data, error } = await supabase.rpc('buddy_sharing_links', { p_profile_id: child.id })
      if (error || !Array.isArray(data)) throw new Error('Could not load connections. Try again.')
      setLinks(data)
    })
  }

  function save(event, link) {
    event.preventDefault()
    if (busy) return
    const password = new FormData(event.currentTarget).get('password')
    event.currentTarget.reset()
    run(async () => {
      await store.unlock(password)
      const { data, error } = await supabase.rpc('set_buddy_sharing', {
        p_profile_id: child.id, p_link_id: link.id, p_enabled: !link.suits,
      })
      if (error || data !== !link.suits) throw new Error('Could not confirm sharing. Refresh connections and try again.')
      setLinks(current => current.map(item => item.id === link.id ? { ...item, suits: data } : item))
      setEditing(null)
    })
  }

  return <section className="buddy-sharing" aria-label={`Buddy connections for ${child.name}`}>
    <button className="pd-button" type="button" disabled={busy} aria-expanded={open} onClick={() => {
      if (!open) refresh()
      setOpen(!open)
    }}>Buddy suit sharing for {child.name} {open ? '▴' : '▾'}</button>
    {open && <div className="buddy-panel">
      {busy && !links && <p role="status">Checking connections…</p>}
      {links?.length === 0 && <p>No connections yet. <a href={HOME_BASE + '/app/settings/connections'}>Connect in Home Base</a></p>}
      {links?.length > 0 && <p>Share which suits {child.name} earned with Home Base. Turning sharing off keeps suits already in Buddy’s closet.</p>}
      {links?.length > 1 && <p>Choose the connection you recognize by its date and permissions. Leave unfamiliar connections off.</p>}
      {links?.map(link => <div className="buddy-link" key={link.id}>
        <strong role="status" className={link.suits ? 'is-on' : ''}>Suit sharing is {link.suits ? 'on' : 'off'}</strong>
        <small>Connected {new Date(link.created).toLocaleString()}<br />
          {link.history ? 'Full wallet history' : 'Wallet summary'} · Reports {link.reports ? 'on' : 'off'}</small>
        {editing === link.id ? <form className="money-adjust" onSubmit={event => save(event, link)}>
          <label htmlFor={`sharing-${link.id}`}>Parent password for suit sharing</label>
          <input id={`sharing-${link.id}`} name="password" type="password" autoComplete="current-password" required disabled={busy} />
          <button className="pd-button is-primary" disabled={busy}>Confirm sharing {link.suits ? 'off' : 'on'}</button>
          <button type="button" className="pd-button" disabled={busy} onClick={() => { setEditing(null); setError(null) }}>Cancel</button>
        </form> : <button type="button" className="pd-button" disabled={busy || !!editing}
          onClick={() => setEditing(link.id)}>Turn {link.suits ? 'off' : 'on'} suit sharing</button>}
      </div>)}
      {error && <p role="alert">{error}</p>}
      <button type="button" className="pd-button" disabled={busy} onClick={refresh}>Refresh connections</button>
    </div>}
  </section>
}
