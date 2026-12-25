import { useEffect, useRef, useState } from 'react'
import { useFreeChoiceFinish } from '../../hooks/useFreeChoiceFinish'
import { useLessonContent } from '../../hooks/useLessonContent'
import { useFamily } from '../../hooks/useFamily'
import { useWallet } from '../../hooks/useWallet'
import { supabase } from '../../supabaseClient'
import { applySetResult, normalizeProgress } from '../../lib/cogPractice'
import { attemptMemoryKey } from '../../lib/lessonMemory'
import CogPractice from './CogPractice'

const shell = 'min-h-screen bg-gradient-to-b from-sky-500 to-indigo-700 text-white flex flex-col items-center justify-center gap-4'

// Per-child Mind Quest levels live in cog_progress (scripts/setup_cog.sql).
// Both calls fail soft: a missing table or a network error means level 1 and
// nothing saved, never a blocked lesson.
async function loadCogProgress(profileId) {
  if (!profileId) return null
  try {
    const { data, error } = await supabase.from('cog_progress').select('progress').eq('profile_id', profileId).maybeSingle()
    return error ? null : data?.progress ?? null
  } catch { return null }
}

async function saveCogProgress(profileId, attempts) {
  if (!profileId || !attempts?.length) return
  try {
    const stored = await loadCogProgress(profileId)
    const progress = applySetResult(stored, attempts)
    await supabase.from('cog_progress').upsert({ profile_id: profileId, progress, updated_at: new Date().toISOString() })
  } catch { /* optional table */ }
}

// Lesson.jsx entry for lesson_type 'cog_practice': loads the content and the
// child's stored levels, pays through the same path as the other kid lessons,
// and folds the set into the child's Mind Quest progress.
export default function CogPracticeLesson({ lesson, onExit, onComplete, finishPlan, extraPractice }) {
  const { content, error } = useLessonContent(lesson.content_url)
  const { active } = useFamily()
  const wallet = useWallet()
  const freeFinish = useFreeChoiceFinish()
  const attempt = useRef(null)
  const savedFor = useRef(null)
  const [stored, setStored] = useState({ profileId: undefined, levels: null })

  useEffect(() => {
    let stale = false
    loadCogProgress(active?.id).then(raw => {
      if (!stale) setStored({ profileId: active?.id ?? null, levels: raw ? normalizeProgress(raw).levels : null })
    })
    return () => { stale = true }
  }, [active?.id])

  const onFinish = async (summary, { again } = {}) => {
    attempt.current ??= crypto.randomUUID()
    // Save once per attempt, even if paying needs a retry.
    if (savedFor.current !== attempt.current) {
      savedFor.current = attempt.current
      if (!again) await saveCogProgress(active?.id, summary.attempts)
    }
    let earned
    if (freeFinish) earned = await freeFinish(lesson.id, attempt.current)
    else if (finishPlan) earned = await finishPlan(lesson.id)
    else earned = await wallet.award(active, 'lesson', lesson.id)
    try { if (!freeFinish) await onComplete() } catch { /* progress notice shows the failure */ }
    attempt.current = null // a replay is a new attempt
    return earned
  }

  if (error) return <div className={shell}>
    <p className="text-2xl font-bold">Oops! These puzzles wouldn&apos;t load.</p>
    <button onClick={onExit} className="bg-white text-indigo-800 font-bold rounded-full px-6 py-2">Go back</button>
  </div>
  // A lesson with its own level does not need the stored levels to start.
  const levelsReady = Number.isFinite(content?.level) || stored.profileId === (active?.id ?? null)
  if (!content || !levelsReady) return <div className={shell}><div className="text-3xl animate-bounce">🧠 Loading...</div></div>

  return <CogPractice content={content} levels={stored.levels} onExit={onExit} onFinish={onFinish}
    waitForSave={Boolean(finishPlan || freeFinish)} allowReplay={!finishPlan || Boolean(extraPractice)}
    memoryKey={attemptMemoryKey(active, lesson.id, { finishPlan, extraPractice })} />
}
