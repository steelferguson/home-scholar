import { useEffect, useRef, useState } from 'react'
import { chicagoDate } from '../../../lib/engagement'
import { todayPlan } from './needs'
import { HOME_BASE, sendPlan } from './planTransfer'

export default function HomeBase({ rows, today }) {
  const pending = useRef(null)
  const [status, setStatus] = useState('')
  useEffect(() => () => pending.current?.(), [])
  const connected = window.opener && !window.opener.closed
  function share(child, steps, queue) {
    pending.current?.()
    if (today !== chicagoDate()) {
      setStatus('The date changed. Refresh today’s plan first.')
      return
    }
    pending.current = sendPlan(window, child, today, steps, queue)
    setStatus(pending.current
      ? 'Waiting for Home Base. If this stays open, return to Home Base and try again.'
      : 'Could not reach Home Base. Open Home Base and start again.')
  }

  return <section className="pd-card pd-share" aria-labelledby="share-plan">
    <h2 id="share-plan">Today in Home Base</h2>
    {!connected ? <p>Open Home Scholar from Home Base to send a plan.</p>
      : !rows.length ? <p>Only children with a daily plan can share steps.</p>
        : <>
          <p>Choose a plan to send for review. Home Base will receive the child’s name, today’s date, lesson labels, titles and progress.</p>
          {rows.map(({ child, week, offline }) => {
            const { steps } = todayPlan(week.data, today)
            if (week.status !== 'ready') return <p key={child.id}>Could not load {child.name}’s plan. Try Refresh.</p>
            if (!steps.length) return <p key={child.id}>Once {child.name} opens Home Scholar today, tap Refresh to see the plan here.</p>
            if (offline.status !== 'ready' && steps.some(step => step.kind === 'offline' && step.status === 'todo')) {
              return <p key={child.id}>Could not check {child.name}’s offline work. Try Refresh before sharing.</p>
            }
            return <button type="button" className="pd-button is-primary" key={child.id} onClick={() => share(child, steps, offline.data)}>
              Send {child.name}’s plan <span aria-hidden="true">{steps.length} {steps.length === 1 ? 'step' : 'steps'}</span>
            </button>
          })}
        </>}
    {status && <p role="status">{status}</p>}
    {(!connected || status) && <a className="pd-button" href={`${HOME_BASE}/app/school`} rel="noreferrer">Open Home Base</a>}
  </section>
}
