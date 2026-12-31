import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FamilyContext } from '../../../hooks/useFamily'
import { useLessonContent } from '../../../hooks/useLessonContent'
import { DEFAULT_COIN_PER_CORRECT } from '../../game/constants'

const VisualLessonPlayer = lazy(() => import('../../visual/VisualLessonPlayer'))
const QuestionRound = lazy(() => import('../../game/QuestionRound'))
const MathSet = lazy(() => import('../../math/MathSet'))
const ReadingPassage = lazy(() => import('../../reading/ReadingPassage'))
const WritingPrompt = lazy(() => import('../../writing/WritingPrompt'))
const SkillPractice = lazy(() => import('../../skill/SkillPractice'))
const CogPractice = lazy(() => import('../../cog/CogPractice'))
const HandwritingLesson = lazy(() => import('../../handwriting/HandwritingLesson'))
const TypingPractice = lazy(() => import('../../typing/TypingPractice'))
const WordWork = lazy(() => import('../../words/WordWork'))
const Checkpoint = lazy(() => import('../../checkpoint/Checkpoint'))

const PLAYERS = { reading_passage: ReadingPassage, writing_prompt: WritingPrompt, skill_practice: SkillPractice, cog_practice: CogPractice, typing_practice: TypingPractice, word_work: WordWork }
const nothing = async () => null
const NO_STATS = { ready: true, stats: {}, record: nothing }

// The real lesson players, full screen, with every save, payment and skill
// report left out: the players take those as props (the *Lesson.jsx wrappers
// supply them for a child), and the family context is emptied so the visual
// player, which looks the child up itself, has no child to report for. Drawn
// on document.body, away from the parent page's own button styles.
export default function LessonPreview({ lesson, onClose }) {
  const closeRef = useRef(null)
  useEffect(() => {
    const before = document.body.style.overflow
    const opener = document.activeElement
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    const key = event => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => {
      document.body.style.overflow = before
      window.removeEventListener('keydown', key)
      window.speechSynthesis?.cancel()
      opener?.focus?.()
    }
  }, [onClose])
  return createPortal(<FamilyContext.Provider value={null}>
    <div className="pg-preview" role="dialog" aria-modal="true" aria-label={`Preview: ${lesson.title}`} data-testid="lesson-preview">
      <div className="pg-preview-bar"><span><b>Parent preview.</b> Nothing here is saved, paid or counted.</span>
        <button ref={closeRef} type="button" onClick={onClose}>Close preview</button></div>
      <div className="pg-stage"><Suspense fallback={<p className="pg-preview-note" role="status">Loading the lesson…</p>}><Player lesson={lesson} onClose={onClose} /></Suspense></div>
    </div>
  </FamilyContext.Provider>, document.body)
}

function Player({ lesson, onClose }) {
  const { content, error } = useLessonContent(lesson.url)
  const [score, setScore] = useState(null)
  if (error) return <p className="pg-preview-note" role="alert">This lesson did not load. Close the preview and try again.</p>
  if (!content) return <p className="pg-preview-note" role="status">Loading the lesson…</p>
  const asLesson = { id: `preview-${lesson.id}`, title: lesson.title, content_url: lesson.url }
  if (content.type === 'handwriting') return <HandwritingLesson key={lesson.id} lesson={asLesson} onExit={onClose} />
  if (content.type === 'visual') return <VisualLessonPlayer lesson={asLesson} savedStep={0} isCompleted={false} onSaveStep={nothing} onMarkComplete={nothing} onExit={onClose} />
  if (content.type === 'math_practice') return <MathSet lesson={asLesson} stats={NO_STATS} finishRound={nothing} onComplete={nothing} onExit={onClose} />
  if (content.type === 'checkpoint') return <Checkpoint definition={content} title={lesson.title} initialResults={null} onSave={nothing} onFinish={nothing} onExit={onClose} />
  if (content.type === 'quiz_game') return <div className="min-h-screen bg-gradient-to-b from-sky-400 to-indigo-600 pt-6">
    {score ? <div className="px-6 pt-16 text-center text-white"><p className="mb-2 text-4xl font-black">Round done!</p><p className="text-2xl">{score}</p>
      <button type="button" onClick={onClose} className="mt-8 rounded-full bg-yellow-400 px-8 py-3 text-xl font-black text-yellow-900">Close preview</button></div>
      : <QuestionRound questions={content.questions} coinPerCorrect={content.coin_per_correct ?? DEFAULT_COIN_PER_CORRECT} lang={content.lang} onRoundEnd={(correct, total) => setScore(`${correct} of ${total} first try`)} />}
  </div>
  const Kid = PLAYERS[content.type]
  return Kid ? <Kid content={content} title={lesson.title} onFinish={nothing} onExit={onClose} />
    : <p className="pg-preview-note">There is no preview for this kind of lesson yet.</p>
}
