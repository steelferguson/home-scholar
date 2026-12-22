import { useEffect, useMemo, useRef, useState } from 'react'
import { useFreeChoiceFinish } from '../../hooks/useFreeChoiceFinish'
import { useLessonContent } from '../../hooks/useLessonContent'
import { useFamily } from '../../hooks/useFamily'
import { useWordTapLog } from '../../hooks/useWordTapLog'
import { supabase } from '../../supabaseClient'
import { HearWordsContext } from '../kid/hearWords'
import Checkpoint from './Checkpoint'

const shell = 'min-h-screen bg-gradient-to-b from-sky-500 to-indigo-700 text-white flex flex-col items-center justify-center gap-4'

// Lesson.jsx entry for lesson_type 'checkpoint': loads the definition, resumes
// an unfinished run (checkpoint_resume), saves after every answer
// (checkpoint_save) and stores the outcome for the parent (checkpoint_finish).
// A check-up never pays: inside a daily plan it finishes its (unpaid) step;
// otherwise it only marks the lesson done. Saving fails soft while the check
// is under way (missing tables or a dropped network never stop the child);
// only the final save offers a retry.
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

  useEffect(() => {
    let stale = false
    const begin = results => { if (!stale) setStart({ results }) }
    if (!profileId) { begin(null); return }
    supabase.rpc('checkpoint_resume', { p_profile_id: profileId, p_lesson_id: lesson.id })
      .then(({ data, error: rpcError }) => {
        const run = !rpcError && Array.isArray(data) ? data[0] : null
        if (run?.id) runId.current = run.id
        begin(run?.results && typeof run.results === 'object' ? run.results : null)
      }, () => begin(null))
    return () => { stale = true }
  }, [profileId, lesson.id])

  // Saves run one after another so the run is created once.
  const persist = results => {
    if (!profileId) return queue.current
    queue.current = queue.current.then(async () => {
      const { data, error: rpcError } = await supabase.rpc('checkpoint_save', {
        p_profile_id: profileId, p_lesson_id: lesson.id, p_run_id: runId.current, p_results: results,
      })
      if (!rpcError && data) runId.current = data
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
