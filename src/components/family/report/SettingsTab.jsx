import { useState } from 'react'
import { loadSettings, saveSettings, useLoad } from './reportApi'
import { LoadState } from './Common'

const BUDGETS = [null, 30, 45, 60, 75, 90, 120]
const GRADES = [0, 1, 2, 3, 4, 5]
const gradeName = g => (g === 0 ? 'Kindergarten' : `Grade ${g}`)

// Per-child settings kept in child_settings (scripts/setup_reports.sql).
export default function SettingsTab({ client, child }) {
  const load = useLoad(() => loadSettings(client, child.id), child.id)
  return <div data-testid="report-settings">
    <h3 className="rp-weektitle">{child.name}’s settings</h3>
    <LoadState load={load}>{settings => <SettingsForm client={client} child={child} initial={settings} />}</LoadState>
  </div>
}

function SettingsForm({ client, child, initial }) {
  const [draft, setDraft] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(null)
  const [error, setError] = useState(null)
  const set = changes => { setDraft({ ...draft, ...changes }); setMessage(null) }
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)
  const save = async event => {
    event.preventDefault()
    setBusy(true); setError(null); setMessage(null)
    try {
      const patch = Object.fromEntries(Object.entries(draft).filter(([k, v]) => saved[k] !== v))
      const result = await saveSettings(client, child.id, patch)
      if (result.missing) throw new Error('Settings need the database update (scripts/setup_reports.sql).')
      setSaved(result.data); setDraft(result.data); setMessage('Saved.')
    } catch (err) { setError(err.message || 'Could not save. Please try again.') } finally { setBusy(false) }
  }
  return <form className="rp-settings" onSubmit={save}>
    <div className="rp-setting">
      <label className="rp-check"><input type="checkbox" checked={Boolean(draft.timer_visible)} onChange={event => set({ timer_visible: event.target.checked })} /> Show a timer</label>
      <p>Off by default: practice is timed quietly so the speed measure works without a clock ticking at {child.name}.</p>
    </div>
    <div className="rp-setting">
      <label htmlFor="rp-budget">Daily app time</label>
      <select id="rp-budget" value={draft.daily_minutes_budget ?? ''} onChange={event => set({ daily_minutes_budget: event.target.value === '' ? null : Number(event.target.value) })}>
        {BUDGETS.map(b => <option key={b ?? 'none'} value={b ?? ''}>{b == null ? 'No limit' : `About ${b} minutes`}</option>)}
        {draft.daily_minutes_budget != null && !BUDGETS.includes(draft.daily_minutes_budget) && <option value={draft.daily_minutes_budget}>About {draft.daily_minutes_budget} minutes</option>}
      </select>
      <p>After about this much app work in a day, {child.name} sees a friendly “That is enough screen time for today” card. Nothing locks. The plan aims for 45 to 60 minutes.</p>
    </div>
    <div className="rp-setting">
      <label className="rp-check"><input type="checkbox" checked={Boolean(draft.any_order)} onChange={event => set({ any_order: event.target.checked })} /> Steps in any order</label>
      <p>Off: today’s plan opens one step at a time, in order. On: {child.name} can pick any step. Same switch as in the daily plan editor.</p>
    </div>
    <div className="rp-setting">
      <label htmlFor="rp-grade">Grade</label>
      <select id="rp-grade" value={draft.grade ?? 2} onChange={event => set({ grade: Number(event.target.value) })}>
        {GRADES.map(g => <option key={g} value={g}>{gradeName(g)}</option>)}
      </select>
      <p>The grade {child.name} is working at. Stored for reports and later content choices; it does not change today’s plan.</p>
    </div>
    <div className="rp-actions">
      <button className="rp-btn is-primary" disabled={busy || !dirty}>{busy ? 'Saving…' : 'Save settings'}</button>
      {message && <span role="status" className="rp-muted">{message}</span>}
    </div>
    {error && <p role="alert" className="rp-note">{error}</p>}
  </form>
}
