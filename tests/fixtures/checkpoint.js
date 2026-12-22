// Offline mirror of the child side of scripts/setup_checkpoints.sql: resume,
// save and finish a check-up run. Runs live in localStorage
// fixture:checkpoint_runs. The parent side (checkpoint_runs_for,
// apply_placement) is not mirrored here.
const key = 'fixture:checkpoint_runs'
const load = () => { try { return JSON.parse(localStorage.getItem(key)) || [] } catch { return [] } }

// Returns { data } or { error } like supabase.rpc, or undefined for other RPCs.
export function checkpointRpc(name, args) {
  if (!['checkpoint_resume', 'checkpoint_save', 'checkpoint_finish'].includes(name)) return undefined
  const runs = load()
  const open = runs.find(r => r.profile_id === args.p_profile_id && !r.finished_at && (args.p_run_id ? r.id === args.p_run_id : r.lesson_id === args.p_lesson_id))
  if (name === 'checkpoint_resume') return { data: open ? [{ id: open.id, results: open.results, started_at: open.started_at }] : [] }
  let run = open
  if (name === 'checkpoint_save') {
    if (args.p_run_id && !run) return { error: { message: 'Check-up unavailable' } }
    if (!run) { run = { id: crypto.randomUUID(), profile_id: args.p_profile_id, lesson_id: args.p_lesson_id, started_at: new Date().toISOString(), finished_at: null }; runs.push(run) }
    run.results = args.p_results
  } else {
    if (!run) return { error: { message: 'Check-up unavailable' } }
    Object.assign(run, { results: args.p_results, outcome: args.p_outcome, finished_at: new Date().toISOString() })
  }
  localStorage.setItem(key, JSON.stringify(runs))
  return { data: run.id }
}
