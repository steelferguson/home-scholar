import { useMemo, useRef } from 'react'
import { useFreeChoiceFinish } from '../../hooks/useFreeChoiceFinish'
import { useLessonContent } from '../../hooks/useLessonContent'
import { useFamily } from '../../hooks/useFamily'
import { useWordTapLog } from '../../hooks/useWordTapLog'
import { useWallet } from '../../hooks/useWallet'
import { supabase } from '../../supabaseClient'
import { recordSkillResults } from '../../lib/recordSkills'
import { readingSkillResults } from '../../lib/skills'
import { slipResponse } from '../../lib/readingSlips'
import { attemptMemoryKey } from '../../lib/lessonMemory'
import { HearWordsContext } from '../kid/hearWords'
import ReadingPassage from './ReadingPassage'

const shell = 'min-h-screen bg-gradient-to-b from-violet-500 to-purple-800 text-white flex flex-col items-center justify-center gap-4'

// One row per question: graded results for reports, typed answers for the
// parent to read; a graded miss keeps its kind of slip there instead. Fails soft: a missing table (setup_reading.sql not run yet)
// or a network error never blocks finishing.
async function saveReadingResults(profile, lessonId, attemptId, summary) {
  if (!profile?.id || !summary?.results?.length) return
  const rows = summary.results.map(r => ({
    profile_id: profile.id, lesson_id: lessonId, attempt_id: attemptId,
    question_id: r.id, question_type: r.type, skill: r.skill,
    first_try: r.type === 'short_response' ? null : r.firstTry,
    tries: r.tries,
    response: r.type === 'short_response' ? (r.response || '') : slipResponse(r),
  }))
  try { await supabase.from('reading_responses').insert(rows) } catch { /* optional table */ }
}

// Lesson.jsx entry for lesson_type 'reading_passage': loads the content,
// pays through the same path as the other kid lessons, saves the answers.
export default function ReadingLesson({ lesson, onExit, onComplete, finishPlan, extraPractice }) {
  const { content, error } = useLessonContent(lesson.content_url)
  const { active } = useFamily()
  const onHear = useWordTapLog(active, lesson.id)
  const hearWords = useMemo(() => ({ glossary: content?.glossary || null, onHear }), [content, onHear])
  const wallet = useWallet()
  const freeFinish = useFreeChoiceFinish()
  const attempt = useRef(null)
  const savedFor = useRef(null)
  const skillsSent = useRef(false) // skills count the first finish only: a replay re-reads a known passage

  const onFinish = async (summary, { sent = false, markSent } = {}) => {
    attempt.current ??= crypto.randomUUID()
    if (sent) skillsSent.current = true // an attempt he left after its answers went out
    // Save once per attempt, even if paying needs a retry.
    if (!sent && savedFor.current !== attempt.current) {
      savedFor.current = attempt.current
      await saveReadingResults(active, lesson.id, attempt.current, summary)
      if (!skillsSent.current) { skillsSent.current = true; void recordSkillResults(active?.id, lesson.id, readingSkillResults(summary)) }
      markSent?.()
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
    <p className="text-2xl font-bold">Oops! This story wouldn&apos;t load.</p>
    <button onClick={onExit} className="bg-white text-purple-800 font-bold rounded-full px-6 py-2">Go back</button>
  </div>
  if (!content) return <div className={shell}><div className="text-3xl animate-bounce">📖 Loading...</div></div>

  return <HearWordsContext.Provider value={hearWords}><ReadingPassage content={content} onExit={onExit} onFinish={onFinish}
    memoryKey={attemptMemoryKey(active, lesson.id, { finishPlan, extraPractice })}
    waitForSave={Boolean(finishPlan || freeFinish)} allowReplay={!finishPlan || Boolean(extraPractice)} /></HearWordsContext.Provider>
}
