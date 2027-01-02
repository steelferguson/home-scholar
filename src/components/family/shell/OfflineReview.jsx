import { useRef, useState } from 'react'
import { WorksheetLink } from '../Worksheet'
import { useFamily } from '../../../hooks/useFamily'
import { shortDate } from '../../../lib/report'
import { reviewOffline } from './offlineReview.js'
import './offlineReview.css'

const stateText = { pending: 'Reported done', correction: 'Returned for correction', open: 'No report yet' }
const keyOf = step => step.step_id + ':' + step.revision

export default function OfflineReview({ child, client, queue, today, refresh }) {
  const { store } = useFamily()
  const [editing, setEditing] = useState(null)
  const [message, setMessage] = useState(null)
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  const rows = queue.data || []
  const waiting = rows.filter(row => row.review_state === 'pending').length
  if (queue.status !== 'ready') return <p role="alert" className="pd-note">Could not check {child.name}’s offline work. <button className="pd-textbutton" type="button" onClick={refresh}>Try again</button></p>
  if (!rows.length && !message && !editing) return null

  function choose(step, action) {
    setMessage(null)
    setEditing({ key: keyOf(step), action })
  }

  async function submit(event, step) {
    event.preventDefault()
    if (saving.current) return
    saving.current = true
    const { password, note } = event.currentTarget.elements
    const entered = password.value
    password.value = ''
    setMessage(null)
    setBusy(true)
    try {
      const result = await reviewOffline(client, store, child.id, step, editing.action, note.value, entered)
      setEditing(null)
      setMessage({ text: result === 'approved' ? 'Completion recorded.' : 'Correction requested.' })
      refresh()
    } catch (error) {
      setMessage({ error: true, text: error.message })
      if (error.refresh) {
        setEditing(null)
        refresh()
      }
    } finally {
      saving.current = false
      setBusy(false)
    }
  }

  return <section className="pd-card pd-offline" aria-labelledby={'offline-' + child.id}>
    <header>
      <h2 id={'offline-' + child.id}>Offline work for {child.name}</h2>
      {waiting > 0 && <strong role="status">{waiting} ready to review</strong>}
    </header>
    {message && <p role={message.error ? 'alert' : 'status'} className={message.error ? 'pd-note' : 'pd-muted'}>{message.text}</p>}
    {editing && !busy && !rows.some(row => keyOf(row) === editing.key) && <p role="alert">This assignment changed. Check the latest report.</p>}
    {rows.length > 0 && <p className="pd-muted">Check the work together. Only confirm completion after you’ve seen it.</p>}
    {rows.map(step => {
      const pending = step.review_state === 'pending'
      const correcting = editing?.action === 'correction'
      return <div className="pd-offline-row" key={keyOf(step)}>
        <div>
          <p className="pd-muted">{shortDate(step.school_day)}, {step.school_day.slice(0,4)} · {step.label}</p>
          <h3>{step.title || step.label}</h3>
          <WorksheetLink title={step.title} />
          <p className={pending ? 'pd-offline-pending' : 'pd-muted'}>{stateText[step.review_state]}</p>
          {step.review_state === 'correction' && step.school_day < today &&
            <p>Only today’s work can be sent again. Check the corrected work in person, then choose Record completion.</p>}
        </div>
        {editing?.key === keyOf(step) ? <form onSubmit={event => submit(event, step)} autoComplete="off">
          <p>{correcting ? 'Send this back for another try?' : 'Mark this assignment complete?'}</p>
          {correcting && <p>Tell {child.name} what to fix in person. Your note stays private.</p>}
          <label>Private note (optional)<textarea name="note" rows="2" maxLength={500} disabled={busy} /></label>
          <label>Parent password<input name="password" type="password" autoComplete="off" required disabled={busy} /></label>
          <div className="pd-offline-actions">
            <button type="submit" className="pd-button is-primary" disabled={busy}>{busy ? 'Checking…' : correcting ? 'Confirm correction' : 'Confirm completion'}</button>
            <button type="button" className="pd-button" disabled={busy} onClick={() => { setEditing(null); setMessage(null) }}>Cancel</button>
          </div>
        </form> : <div className="pd-offline-actions">
          <button type="button" className="pd-button is-primary" disabled={busy} onClick={() => choose(step,'approve')}>{pending ? 'Approve work' : 'Record completion'}</button>
          {pending && <button type="button" className="pd-button" disabled={busy} onClick={() => choose(step,'correction')}>Return for correction</button>}
        </div>}
      </div>
    })}
  </section>
}
