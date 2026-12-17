import { useEffect, useState } from 'react'
import { phraseFor } from '../../lib/checkpointPhrases'

const STATE_LABEL = { mastered: 'Mastered', practicing: 'Practicing', learning: 'Start from the beginning' }
const RATING_LABEL = { fast: 'Accurate and fast', slow: 'Accurate but slow', needs_work: 'Needs work' }
const isMissing = error => Boolean(error) && (['42883', '42P01', 'PGRST202', 'PGRST205'].includes(error.code) || /does not exist|could not find the function|schema cache/i.test(error.message || ''))
// Parent wording ("two-digit addition with regrouping"), else the map's kid name.
const skillName = s => { const p = phraseFor(s.skill); return p !== s.skill ? p.charAt(0).toUpperCase() + p.slice(1) : s.name || s.skill }
const when = iso => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
}

// Parent page section: each child's check-up runs (placement and the six-week
// checkpoints), what they found in plain language, the suggested starting
// points, and a button that applies them. Mount it only while parent
// controls are unlocked. `client` is the Supabase client, passed in so
// /preview.html can render this with an in-memory stand-in. Fails soft when
// scripts/setup_checkpoints.sql has not been run.
export default function CheckpointResults({ client, profiles }) {
  const ids = profiles.map(p => p.id).join(',')
  const [state, setState] = useState({ loading: true, runs: {}, missing: false, error: null })
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let stale = false
    const load = async () => {
      const runs = {}
      let missing = false
      for (const id of ids ? ids.split(',') : []) {
        const { data, error } = await client.rpc('checkpoint_runs_for', { p_profile_id: id })
        if (error) { if (isMissing(error)) { missing = true; break } throw error }
        runs[id] = data || []
      }
      return { runs, missing }
    }
    load().then(r => { if (!stale) setState({ loading: false, error: null, ...r }) })
      .catch(() => { if (!stale) setState({ loading: false, runs: {}, missing: false, error: 'Could not load check-up results.' }) })
    return () => { stale = true }
  }, [client, ids, reload])

  if (!profiles.length) return null
  if (state.missing) return <section className="grid gap-2" aria-labelledby="checkups-heading">
    <h2 id="checkups-heading" className="text-[22px] font-semibold">Check-ups</h2>
    <p className="text-sm text-stone-600">Check-up results will appear here once <code>scripts/setup_checkpoints.sql</code> has been run.</p>
  </section>
  return <section className="grid gap-3.5" aria-labelledby="checkups-heading" data-testid="checkpoint-results">
    <h2 id="checkups-heading" className="text-[22px] font-semibold">Check-ups</h2>
    <p>The getting started check and the six-week check-ups show where each lesson path should start. Nothing changes until you apply the starting points.</p>
    {state.loading && <p role="status">Loading check-ups…</p>}
    {state.error && <p role="alert">{state.error} <button onClick={() => { setState(s => ({ ...s, loading: true })); setReload(n => n + 1) }}>Try again</button></p>}
    {!state.loading && !state.error && profiles.map(child => {
      const runs = state.runs[child.id] || []
      return <fieldset key={child.id} className="grid gap-3 p-3 border border-[#d1d2d4] rounded-xl">
        <legend className="px-1.5 font-semibold">{child.name}</legend>
        {runs.length === 0 && <p className="text-stone-600 px-1.5">No check-ups yet. The Getting Started Check-up is in the Check-ups course.</p>}
        {runs.map(run => <RunCard key={run.id} run={run} client={client} onApplied={() => setReload(n => n + 1)} />)}
      </fieldset>
    })}
  </section>
}

function RunCard({ run, client, onApplied }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(null)
  const o = run.outcome
  const title = run.lesson_title || o?.title || 'Check-up'
  if (!run.finished_at || !o) return <article className="rounded-xl bg-white p-3 shadow-sm border border-stone-200" data-testid="checkpoint-run">
    <div className="flex items-baseline gap-2"><h3 className="flex-1 text-lg font-semibold">{title}</h3><small className="text-stone-500">{when(run.started_at)}</small></div>
    <p className="text-stone-600">In progress. It picks up where it stopped next time it is opened.</p>
  </article>
  const apply = async () => {
    setBusy(true); setError(null)
    try {
      const { data, error: rpcError } = await client.rpc('apply_placement', { p_run_id: run.id })
      if (rpcError) throw rpcError
      setDone((data || []).filter(r => r.changed).length)
      onApplied()
    } catch (err) { setError(err.message || 'Could not apply. Please try again.') }
    finally { setBusy(false) }
  }
  const skills = (o.skills || []).filter(s => s.kind !== 'credited')
  return <article className="grid gap-3 rounded-xl bg-white p-3 shadow-sm border border-stone-200" data-testid="checkpoint-run">
    <div className="flex items-baseline gap-2 flex-wrap">
      <h3 className="flex-1 text-lg font-semibold leading-snug">{title}</h3>
      <small className="text-stone-500">{when(run.finished_at)}</small>
    </div>
    {o.findings?.length > 0 && <ul className="grid gap-1.5 list-disc pl-5" data-testid="findings">
      {o.findings.map((f, i) => <li key={i}>{f}</li>)}
    </ul>}
    {(o.reading || skills.length > 0) && <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse" data-testid="starting-points">
        <caption className="text-left font-semibold pb-1">Suggested starting points</caption>
        <thead><tr className="text-left text-stone-500 border-b border-stone-200"><th className="py-1 pr-2 font-medium">Skill</th><th className="py-1 pr-2 font-medium">Checked</th><th className="py-1 font-medium">Start as</th></tr></thead>
        <tbody>
          {o.reading && <tr className="border-b border-stone-100"><td className="py-1.5 pr-2">Reading passages</td>
            <td className="py-1.5 pr-2 tabular-nums">{o.reading.passages?.map(p => `#${p.lesson}: ${p.first_try}/${p.total}`).join(', ')}</td>
            <td className="py-1.5 font-semibold">Passage {o.reading.start_lesson}</td></tr>}
          {skills.map(s => <tr key={s.skill} className="border-b border-stone-100">
            <td className="py-1.5 pr-2">{skillName(s)}</td>
            <td className="py-1.5 pr-2 tabular-nums">{s.kind === 'ladder' ? `level ${s.level} of ${s.max_level}` : RATING_LABEL[(o.facts || []).find(f => f.skill === s.skill)?.rating] || `${s.correct}/${s.asked}`}</td>
            <td className="py-1.5 font-semibold">{STATE_LABEL[s.state] || s.state}{s.kind === 'ladder' && s.state === 'practicing' ? `, level ${s.start_level}` : ''}</td>
          </tr>)}
        </tbody>
      </table>
    </div>}
    {run.applied
      ? <p className="text-green-800 font-semibold" role="status">Starting points applied{run.applied_at ? ` ${when(run.applied_at)}` : ''}.{done !== null ? ` ${done} ${done === 1 ? 'skill' : 'skills'} moved up.` : ''}</p>
      : <div className="grid gap-2 rounded-lg bg-sky-50 border border-sky-200 p-3">
        <p className="text-sm text-stone-700">Applying marks the skills above as practicing or mastered on the path, so lessons start at the right place{o.reading ? `, and starts the daily Reading step at passage ${o.reading.start_lesson}` : ''}. It only moves skills up, never down. Mastered skills come back for a quick review in 3 days.</p>
        <button disabled={busy} onClick={apply}>{busy ? 'Applying…' : 'Apply these starting points'}</button>
        {error && <p role="alert">{error}</p>}
      </div>}
  </article>
}
