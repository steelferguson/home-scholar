import { useEffect, useMemo, useRef, useState } from 'react'
import { useFreeChoiceFinish } from '../../hooks/useFreeChoiceFinish'
import { useLessonContent } from '../../hooks/useLessonContent'
import { useFamily } from '../../hooks/useFamily'
import { useWordTapLog } from '../../hooks/useWordTapLog'
import { supabase } from '../../supabaseClient'
import { HearWordsContext } from '../kid/hearWords'
import { answersGiven, isComplete } from '../../lib/checkpoint'
import { attemptMemoryKey, fingerprint, forgetLesson, recallLesson, rememberLesson } from '../../lib/lessonMemory'
import Checkpoint from './Checkpoint'

const shell = 'min-h-screen bg-gradient-to-b from-sky-500 to-indigo-700 text-white flex flex-col items-center justify-center gap-4'

// Lesson.jsx entry for lesson_type 'checkpoint': loads the definition, resumes
// an unfinished run (checkpoint_resume), saves after every answer
// (checkpoint_save) and stores the outcome for the parent (checkpoint_finish).
// A check-up never pays: inside a daily plan it finishes its (unpaid) step;
// otherwise it only marks the lesson done. Saving fails soft while the check
// is under way (missing tables or a dropped network never stop the child);
// only the final save offers a retry. Each answer is also kept on this device
// (lib/lessonMemory.js), so one that did not reach the database before the app
// closed is not asked again; the copy with more answers wins.
export default function CheckpointLesson({ lesson, onExit, onComplete, finishPlan }) {
  const { content, error } = useLessonContent(lesson.content_url)
  const { active } = useFamily()
  const freeFinish = useFreeChoiceFinish()
  const onHear = useWordTapLog(active, lesson.id)
  const hearWords = useMemo(() => ({ glossary: null, onHear }), [onHear])
  const profileId = active?.role === 'child' ? active.id : null
  const [start, setStart] = useState(null) // { results } once the resume check is done
  const runId = useRef(null)
  const queue = useRef(Promise.resolve())
  const latest = useRef(null) // the newest answers
  const memoryKey = attemptMemoryKey(active, lesson.id, { finishPlan })
  const fits = content ? fingerprint(content) : null

  useEffect(() => {
    let stale = false
    const begin = results => { if (!stale) setStart({ results }) }
    if (!content) return
    if (!profileId) { begin(null); return }
    const saved = recallLesson(memoryKey)
    const kept = saved?.fits === fits && saved.results?.sections && Number.isInteger(saved.results.seed) ? saved : null
    supabase.rpc('checkpoint_resume', { p_profile_id: profileId, p_lesson_id: lesson.id })
      .then(({ data, error: rpcError }) => {
        const run = !rpcError && Array.isArray(data) ? data[0] : null
        const stored = run?.results && typeof run.results === 'object' ? run.results : null
        if (run?.id) runId.current = run.id
        // No open run: it never reached the database, or it was stored as finished and only the plan step is missing.
        else if (kept && (rpcError || isComplete(content, kept.results))) runId.current = kept.runId
        const ahead = kept && (!stored || (stored.seed === kept.results.seed && answersGiven(kept.results) > answersGiven(stored)))
        begin(ahead ? kept.results : stored)
      }, () => { runId.current = kept?.runId ?? null; begin(kept?.results ?? null) })
    return () => { stale = true }
  }, [profileId, lesson.id, memoryKey, content, fits])

  // Saves run one after another so the run is created once.
  const keep = () => rememberLesson(memoryKey, { fits, results: latest.current, runId: runId.current })
  const persist = results => {
    if (!profileId) return queue.current
    latest.current = results
    keep()
    queue.current = queue.current.then(async () => {
      const { data, error: rpcError } = await supabase.rpc('checkpoint_save', {
        p_profile_id: profileId, p_lesson_id: lesson.id, p_run_id: runId.current, p_results: results,
      })
      if (!rpcError && data && data !== runId.current) { runId.current = data; keep() }
    }).catch(() => {})
    return queue.current
  }

  const onFinish = async (results, outcome) => {
    if (profileId) {
      await persist(results)
      if (!runId.current) throw new Error('Could not save')
      const { error: rpcError } = await supabase.rpc('checkpoint_finish', {
        p_profile_id: profileId, p_run_id: runId.current, p_results: results, p_outcome: outcome,
      })
      if (rpcError && !/unavailable/.test(rpcError.message || '')) throw rpcError
    }
    if (finishPlan) await finishPlan(lesson.id)
    forgetLesson(memoryKey)
    try { if (!freeFinish) await onComplete() } catch { /* progress notice shows the failure */ }
  }

  if (error) return <div className={shell}>
    <p className="text-2xl font-bold">Oops! This check-up wouldn&apos;t load.</p>
    <button onClick={onExit} className="bg-white text-indigo-800 font-bold rounded-full px-6 py-2">Go back</button>
  </div>
  if (!content || !start) return <div className={shell}><div className="text-3xl animate-bounce">🧭 Loading...</div></div>

  return <HearWordsContext.Provider value={hearWords}><Checkpoint definition={content} title={lesson.title} initialResults={start.results}
    onSave={results => { void persist(results) }} onFinish={onFinish} onExit={onExit} /></HearWordsContext.Provider>
}
