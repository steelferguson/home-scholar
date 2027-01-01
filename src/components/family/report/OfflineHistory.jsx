import { useEffect, useRef, useState } from 'react'
import { useFamily } from '../../../hooks/useFamily'
import { shortDate } from '../../../lib/report'

const checked = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Chicago', dateStyle: 'medium', timeStyle: 'short',
})

// Keep evidence out of the report payload, print tree and persistent storage.
// Unmount the whole panel when leaving this week, child or page.
export default function OfflineHistory({ client, profileId, start }) {
  const [open, setOpen] = useState(false)
  return <section className="rp-block rp-history rp-noprint" aria-label="Offline work">
    <div className="rp-row">
      <h4>Offline work</h4>
      <button type="button" className="rp-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide history' : 'Review history'}
      </button>
    </div>
    {open && <PrivateNotes client={client} profileId={profileId} start={start} close={setOpen} />}
  </section>
}

function PrivateNotes({ client, profileId, start, close }) {
  const { store } = useFamily()
  const [rows, setRows] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const active = useRef(false)

  useEffect(() => {
    active.current = true
    const hide = () => {
      active.current = false
      close(false)
    }
    const onChange = () => { if (document.hidden) hide() }
    const timer = setTimeout(hide, 60000)
    document.addEventListener('visibilitychange', onChange)
    window.addEventListener('pagehide', hide)
    return () => {
      active.current = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onChange)
      window.removeEventListener('pagehide', hide)
    }
  }, [close])

  const show = async event => {
    event.preventDefault()
    if (busy) return
    const input = event.currentTarget.elements.password
    const password = input.value
    input.value = ''
    setBusy(true)
    setError('')
    try {
      await store.unlock(password)
      if (!active.current || document.hidden) return
      const result = await client.rpc('offline_decisions_for_week', { p_profile_id: profileId, p_week_start: start })
      if (result.error || !Array.isArray(result.data)) throw new Error()
      if (active.current && !document.hidden) setRows(result.data)
    } catch {
      setError('Could not open history. Check your parent password and connection.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <p className="rp-muted">Parent notes stay out of printed reports. This panel closes after one minute or when you leave.</p>
    {!rows ? <form onSubmit={show}>
      <label>Parent password<input name="password" type="password" autoComplete="off" required disabled={busy} /></label>
      <button type="submit" disabled={busy} className="rp-btn is-primary">{busy ? 'Checking…' : 'Show history'}</button>
      {error && <p role="alert">{error}</p>}
    </form> : rows.length === 0 ? <p role="status">No parent reviews for this week.</p>
      : <ul className="rp-list">{rows.map((row, index) => <li key={index}>
        <b>{shortDate(row.school_day)} · Step {row.slot} · {row.label}</b>
        {row.title !== row.label && <p>{row.title}</p>}
        <p>{row.decision === 'approve' ? 'Parent verified' : 'Asked to try again'} · <time dateTime={row.checked_at}>{checked.format(new Date(row.checked_at))}</time></p>
        {row.note && <p className="rp-private-note">{row.note}</p>}
      </li>)}</ul>}
  </>
}
