import { useMemo, useState } from 'react'
import Checkpoint from './Checkpoint'
import CheckpointResults from '../family/CheckpointResults'

// Dev-only (/preview.html): a check-up with its runs kept in memory instead of
// checkpoint_runs, so stopping at a break and opening it again resumes, and the
// parent results (with the Apply button) show the outcome of the runs taken.
const KID = { id: 'preview-kid', name: 'Preview child', role: 'child' }
const store = { runs: [], skills: {}, settings: {} } // lives as long as the page
const RANK = { learning: 0, practicing: 1, mastered: 2 }

const mockClient = {
  rpc: async (name, args) => {
    await new Promise(r => setTimeout(r, 120))
    if (name === 'checkpoint_runs_for') {
      return { data: store.runs.filter(() => args.p_profile_id === KID.id).slice().reverse().map(r => ({ ...r })), error: null }
    }
    if (name === 'apply_placement') {
      const run = store.runs.find(r => r.id === args.p_run_id)
      if (!run?.outcome) return { data: null, error: { message: 'This check-up is not finished yet' } }
      const rows = run.outcome.skills.filter(s => s.state !== 'learning').map(s => {
        const old = store.skills[s.skill] ?? null
        const changed = RANK[s.state] > RANK[old ?? 'learning']
        if (changed) store.skills[s.skill] = s.state
        return { skill_id: s.skill, old_state: old, new_state: changed ? s.state : old ?? 'learning', changed }
      })
      if (run.outcome.reading) store.settings.reading_start = run.outcome.reading.start_lesson
      run.applied = true; run.applied_at = new Date().toISOString()
      return { data: rows, error: null }
    }
    return { data: null, error: { code: '42883', message: 'function does not exist' } }
  },
}

export default function CheckpointPreview({ entry, title, seed, onExit }) {
  const [screen, setScreen] = useState('check') // check | parent
  const [attempt, setAttempt] = useState(0)
  const open = useMemo(() => store.runs.find(r => r.key === entry.key && !r.finished_at) || null, [entry.key, attempt]) // eslint-disable-line react-hooks/exhaustive-deps
  const profiles = useMemo(() => [KID], [])

  if (screen === 'parent') return <div className="min-h-screen bg-gray-50 p-4 sm:p-8">
    <div className="max-w-2xl mx-auto grid gap-4">
      <div className="flex flex-wrap gap-4">
        <button onClick={onExit} className="text-sm text-blue-600 hover:underline">&larr; All lessons</button>
        <button onClick={() => { setAttempt(a => a + 1); setScreen('check') }} className="text-sm text-blue-600 hover:underline" data-testid="take-again">Take the check again</button>
      </div>
      <p className="text-xs text-stone-500">Preview: runs are kept in memory. Applied: {Object.keys(store.skills).length} skills{store.settings.reading_start ? `, reading_start ${store.settings.reading_start}` : ''}.</p>
      {/* Same wrapper classes as the parent page, so buttons look as they do there. */}
      <section className="login-content family-panel"><CheckpointResults client={mockClient} profiles={profiles} /></section>
    </div>
  </div>

  return <Checkpoint key={`${entry.key}-${attempt}`} definition={entry.content} title={title} seed={seed} debug
    initialResults={open?.results || null}
    onSave={results => {
      let run = store.runs.find(r => r.key === entry.key && !r.finished_at)
      if (!run) { run = { id: `run-${store.runs.length + 1}`, key: entry.key, lesson_title: title, started_at: new Date().toISOString(), finished_at: null, outcome: null, applied: false, applied_at: null }; store.runs.push(run) }
      run.results = results
    }}
    onFinish={async (results, outcome) => {
      const run = store.runs.find(r => r.key === entry.key && !r.finished_at)
      if (run) Object.assign(run, { results, outcome, finished_at: new Date().toISOString() })
      window.__lastCheckpointOutcome = outcome
    }}
    onExit={() => (store.runs.some(r => r.key === entry.key && r.finished_at) ? setScreen('parent') : onExit())} />
}
