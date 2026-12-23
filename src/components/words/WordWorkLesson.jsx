import { useRef } from 'react'
import { useFreeChoiceFinish } from '../../hooks/useFreeChoiceFinish'
import { useLessonContent } from '../../hooks/useLessonContent'
import { useSpellingStats } from '../../hooks/useSpellingStats'
import { useFamily } from '../../hooks/useFamily'
import { useWallet } from '../../hooks/useWallet'
import { recordSkillResults } from '../../lib/recordSkills'
import { wordWorkSkillResults } from '../../lib/skillResults'
import { attemptMemoryKey } from '../../lib/lessonMemory'
import WordWork from './WordWork'

const shell = 'min-h-screen bg-gradient-to-b from-orange-400 to-rose-600 text-white flex flex-col items-center justify-center gap-4'

// Lesson.jsx entry for lesson_type 'word_work': loads the content and the
// spelling stats, pays through the same path as the other kid lessons, and
// saves per-word spelling results to flashcard_progress (deck spelling-2).
// The first finish reports first-try results per skill; a replay repeats the
// same activities, so it does not.
export default function WordWorkLesson({ lesson, onExit, onComplete, finishPlan, extraPractice }) {
  const { content, error } = useLessonContent(lesson.content_url)
  const spelling = useSpellingStats()
  const { active } = useFamily()
  const wallet = useWallet()
  const freeFinish = useFreeChoiceFinish()
  const attempt = useRef(null)
  const savedFor = useRef(null)
  const skillsSent = useRef(false)

  const onFinish = async (summary, { again, replay } = {}) => {
    attempt.current ??= crypto.randomUUID()
    // Stats once per attempt, even if paying needs a retry. They only steer
    // which words come up next, so a failure never blocks finishing.
    if (savedFor.current !== attempt.current) {
      savedFor.current = attempt.current
      if (!again && !replay && !skillsSent.current) { skillsSent.current = true; void recordSkillResults(active?.id, lesson.id, wordWorkSkillResults(summary)) }
      if (!again) try { await spelling.record(summary.spelling) } catch { /* optional */ }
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
    <p className="text-2xl font-bold">Oops! This lesson wouldn&apos;t load.</p>
    <button onClick={onExit} className="bg-white text-orange-800 font-bold rounded-full px-6 py-2">Go back</button>
  </div>
  if (!content || !spelling.ready) return <div className={shell}><div className="text-3xl animate-bounce">🔤 Loading...</div></div>

  return <WordWork content={content} stats={spelling.stats} onExit={onExit} onFinish={onFinish}
    waitForSave={Boolean(finishPlan || freeFinish)} allowReplay={!finishPlan || Boolean(extraPractice)}
    memoryKey={attemptMemoryKey(active, lesson.id, { finishPlan, extraPractice })} />
}
