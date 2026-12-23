import { useRef } from 'react'
import { useFreeChoiceFinish } from '../../hooks/useFreeChoiceFinish'
import { useLessonContent } from '../../hooks/useLessonContent'
import { useFamily } from '../../hooks/useFamily'
import { useWallet } from '../../hooks/useWallet'
import { recordSkillResults } from '../../lib/recordSkills'
import { skillPracticeResults } from '../../lib/skillResults'
import { attemptMemoryKey } from '../../lib/lessonMemory'
import SkillPractice from './SkillPractice'

const shell = 'min-h-screen bg-gradient-to-b from-emerald-400 to-teal-700 text-white flex flex-col items-center justify-center gap-4'

// Lesson.jsx entry for lesson_type 'skill_practice': loads the content and
// pays through the same path as the other kid lessons (free choice, then the
// daily plan, then a plain wallet award). Every finished set reports its
// first-try results per skill (sets are generated, so a replay is new work);
// a retried save does not report twice.
export default function SkillPracticeLesson({ lesson, onExit, onComplete, finishPlan, extraPractice }) {
  const { content, error } = useLessonContent(lesson.content_url)
  const { active } = useFamily()
  const wallet = useWallet()
  const freeFinish = useFreeChoiceFinish()
  const attempt = useRef(null)
  const reportedFor = useRef(null)

  const onFinish = async (summary, { again } = {}) => {
    attempt.current ??= crypto.randomUUID()
    if (reportedFor.current !== attempt.current) {
      reportedFor.current = attempt.current
      if (!again) void recordSkillResults(active?.id, lesson.id, skillPracticeResults(summary))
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
    <p className="text-2xl font-bold">Oops! This practice wouldn&apos;t load.</p>
    <button onClick={onExit} className="bg-white text-teal-800 font-bold rounded-full px-6 py-2">Go back</button>
  </div>
  if (!content) return <div className={shell}><div className="text-3xl animate-bounce">🧮 Loading...</div></div>

  return <SkillPractice content={content} title={lesson.title} onExit={onExit} onFinish={onFinish}
    waitForSave={Boolean(finishPlan || freeFinish)} allowReplay={!finishPlan || Boolean(extraPractice)}
    memoryKey={attemptMemoryKey(active, lesson.id, { finishPlan, extraPractice })} />
}
