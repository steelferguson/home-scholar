import { useRef } from 'react'
import { useFreeChoiceFinish } from '../../hooks/useFreeChoiceFinish'
import { useLessonContent } from '../../hooks/useLessonContent'
import { useFamily } from '../../hooks/useFamily'
import { useWallet } from '../../hooks/useWallet'
import { attemptMemoryKey } from '../../lib/lessonMemory'
import TypingPractice from './TypingPractice'

const shell = 'min-h-screen bg-gradient-to-b from-slate-700 to-slate-900 text-white flex flex-col items-center justify-center gap-4'

// Lesson.jsx entry for lesson_type 'typing_practice': loads the content and
// pays through the same path as the other kid lessons. Nothing else is saved.
export default function TypingPracticeLesson({ lesson, onExit, onComplete, finishPlan, extraPractice }) {
  const { content, error } = useLessonContent(lesson.content_url)
  const { active } = useFamily()
  const wallet = useWallet()
  const freeFinish = useFreeChoiceFinish()
  const attempt = useRef(null)

  const onFinish = async () => {
    attempt.current ??= crypto.randomUUID()
    let earned
    if (freeFinish) earned = await freeFinish(lesson.id, attempt.current)
    else if (finishPlan) earned = await finishPlan(lesson.id)
    else earned = await wallet.award(active, 'lesson', lesson.id)
    try { if (!freeFinish) await onComplete() } catch { /* progress notice shows the failure */ }
    attempt.current = null // typing it again is a new attempt
    return earned
  }

  if (error) return <div className={shell}>
    <p className="text-2xl font-bold">Oops! This typing lesson wouldn&apos;t load.</p>
    <button onClick={onExit} className="bg-white text-slate-800 font-bold rounded-full px-6 py-2">Go back</button>
  </div>
  if (!content) return <div className={shell}><div className="text-3xl animate-bounce">⌨️ Loading...</div></div>

  return <TypingPractice content={content} onExit={onExit} onFinish={onFinish}
    waitForSave={Boolean(finishPlan || freeFinish)} allowReplay={!finishPlan || Boolean(extraPractice)}
    memoryKey={attemptMemoryKey(active, lesson.id, { finishPlan, extraPractice })} />
}
