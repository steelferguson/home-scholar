import { useRef, useState, useMemo } from 'react'
import confetti from 'canvas-confetti'
import { useLessonContent } from '../../hooks/useLessonContent'
import { useKeepLesson, useSavedLesson } from '../../hooks/useLessonMemory'
import { fingerprint } from '../../lib/lessonMemory'
import EarnedBanner from '../wallet/EarnedBanner'
import WelcomeBack from '../kid/WelcomeBack'
import { answerDigits, buildFamilySet, buildSet, createSession, factsFor, gridKindFor, questionParts, restoreSession, strategyHint, toQuestion } from '../../lib/mathFacts'
import Keypad from './Keypad'
import FactGrid from './FactGrid'
import FactBlocks, { BlockSteps } from './FactBlocks'
import { canShowBlocks } from '../../lib/factExamples'
import { feelAnswer, feel } from '../../lib/feedback'
import SoundToggle from '../kid/SoundToggle'

const shell = 'min-h-screen bg-gradient-to-b from-emerald-400 to-teal-700 text-white flex flex-col'
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

// Full-screen kids practice: intro -> 20 typed answers -> results.
// Wrong answers show the right one and come back at the end of the set.
// No database here: MathPractice passes stats and the save step in, and the
// content preview passes in-memory ones.
//   stats: { ready, stats, record(summary) }
//   finishRound(attemptId) -> earned banner data (wallet or plan step)
//   waitsForSave: the results screen holds until finishRound answers
//   completes: call onComplete after saving; canReplay: show Play again
//   onResults(summary, content): optional, called once when a set is finished
//   factGrid: false hides the fact grid even when content asks for it
//   memoryKey: where to keep an unfinished set (lib/lessonMemory.js); none = not kept
export default function MathSet({ memoryKey = null, lesson, stats, finishRound, waitsForSave, completes = true, canReplay = true, onExit, onComplete, factGrid = true, onResults }) {
  const { content, error } = useLessonContent(lesson.content_url)
  const attempt = useRef(null)
  const shownAt = useRef(0) // when the current question appeared; feeds the quiet speed measure
  const [earned, setEarned] = useState(null)
  const [earnError, setEarnError] = useState(null)
  const [round, setRound] = useState(0)
  const [screen, setScreen] = useState('intro') // intro | practice | results
  const [typed, setTyped] = useState('')
  const [feedback, setFeedback] = useState(null) // wrong answer: { fact, typed }
  const [flash, setFlash] = useState(false) // brief "Yes!" after a correct answer; typing continues
  const [, setTick] = useState(0) // the session object mutates; bump to re-render
  const [summary, setSummary] = useState(null)
  const facts = useMemo(() => (content ? factsFor(content) : null), [content])
  const blocks = useMemo(() => canShowBlocks(facts), [facts])
  const saved = useSavedLesson(memoryKey)
  const [settled, setSettled] = useState(false) // this set is saved and paid
  const session = useMemo(() => {
    if (!facts || !stats.ready) return null
    const kept = round === 0 && saved?.fits === fingerprint(content) ? restoreSession(facts, saved.session) : null
    if (kept) return kept
    const size = content.questions || 20
    const set = content.strategy === 'fact_family' ? buildFamilySet(facts, stats.stats, size) : buildSet(facts, stats.stats, size)
    return createSession(set.map(fact => toQuestion(fact, content.form)))
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facts, stats.ready, round])
  const digits = useMemo(() => (facts ? answerDigits(facts, content.form) : 2), [facts, content])
  const showClock = () => { shownAt.current = now() }

  useKeepLesson(memoryKey, () => {
    if (!session || screen === 'intro') return undefined
    if (settled) return null
    return { fits: fingerprint(content), session: session.snapshot(), sent: screen === 'results' }
  }, { onReturn: showClock })

  // again: he finished this set before, only the save was missing.
  const finish = async (again = false) => {
    const result = session.summary()
    if (!again) feel('complete') // he heard it the first time
    setSummary(result); setScreen('results'); setEarned(null); setEarnError(null)
    confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 } })
    if (!again) onResults?.(result, content) // once per set (skill progress); saving below may be retried
    await saveResult(result)
  }
  const saveResult = async result => {
    setEarnError(null)
    attempt.current ??= crypto.randomUUID()
    try { setEarned(await finishRound(attempt.current)) } catch { setEarnError('Couldn’t save this step.'); return }
    setSettled(true)
    try { await stats.record(result) } catch { /* stats only steer the next set */ }
    try { if (completes) await onComplete() } catch { /* progress notice shows the failure */ }
  }
  const submit = () => {
    if (typed === '' || feedback) return
    const outcome = { ...session.answer(typed, Math.round(now() - shownAt.current)), typed }
    feelAnswer(outcome.correct)
    setTyped('')
    if (outcome.correct) {
      // Move on at once so the next taps are never dropped; the flash is only a cheer.
      setTick(t => t + 1); setFlash(true); showClock()
      setTimeout(() => setFlash(false), 500)
      if (session.done) finish()
    } else { setFlash(false); setFeedback(outcome) }
  }
  const next = () => { setFeedback(null); setTick(t => t + 1); showClock() }
  const start = () => { setScreen('practice'); showClock() }
  const startOver = () => { session.restart(); start() }
  const playAgain = () => { attempt.current = null; setSettled(false); setSummary(null); setTyped(''); setFeedback(null); setRound(r => r + 1); start() }

  const pending = waitsForSave && screen === 'results' && !earned && !earnError
  if (error) return <div className={`${shell} items-center justify-center gap-4`}>
    <p className="text-2xl font-bold">Oops! This practice wouldn&apos;t load.</p>
    <button disabled={pending} onClick={onExit} className="bg-white text-teal-800 font-bold rounded-full px-6 py-2">Go back</button>
  </div>
  if (!session) return <div className={`${shell} items-center justify-center`}><div className="text-3xl animate-bounce">🔢 Loading...</div></div>

  // Studying a fact never starts the clock or touches an unfinished attempt.
  const study = screen === 'intro' && blocks && !session.started
  const header = <div className="flex items-center justify-between px-4 py-3">
    <button disabled={pending} onClick={onExit} aria-label="Exit" className="bg-white/20 hover:bg-white/30 rounded-full w-12 h-12 text-xl font-bold">✕</button>
    {screen === 'practice' && <div className="flex-1 mx-4 h-4 bg-white/20 rounded-full overflow-hidden" role="progressbar" aria-label="Questions answered" aria-valuenow={session.answered} aria-valuemin={0} aria-valuemax={session.total}>
      <div className="h-full bg-yellow-300 transition-all" style={{ width: `${session.answered / session.total * 100}%` }} />
    </div>}
    {screen === 'practice' && <span className="text-lg font-bold tabular-nums">{session.answered} / {session.total}</span>}
    {(study || screen === 'practice') && <SoundToggle onDark className="ml-3" />}
  </div>

  if (screen === 'intro') return <div className={study ? 'fb-intro' : shell}>{header}
    <div className={study ? 'fb-main' : 'flex-1 flex flex-col items-center justify-center gap-6 px-6 text-center'}>
      {!study && <p className="text-6xl">🔢</p>}
      <h1 className="text-4xl font-extrabold">{lesson.title}</h1>
      {session.started
        ? <WelcomeBack at={session.answered + 1} total={session.total} finished={session.done} onKeep={session.done ? () => finish(saved.sent) : start} onStartOver={startOver} />
        : <>
          {study && <FactBlocks facts={facts} />}
          <p className={study ? 'fb-instructions' : 'text-xl opacity-90'}>{session.total} questions. {content.form === 'missing' ? 'Find the missing number' : 'Type each answer'}, then press ✓.</p>
          <button onClick={start} className="bg-yellow-300 text-teal-900 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg">Start</button>
        </>}
    </div>
  </div>

  const grid = factGrid && content.grid
  if (screen === 'results') return <div className={shell}>{header}
    <div className={`flex-1 flex flex-col items-center justify-center px-6 text-center ${grid ? 'gap-4 pb-8' : 'gap-6'}`}>
      <p className={grid ? 'text-5xl' : 'text-6xl'}>{summary.firstTry === summary.total ? '🌟' : '🎉'}</p>
      <h1 className="text-4xl font-extrabold">Set complete!</h1>
      <p className="text-2xl">{summary.firstTry} of {summary.total} right the first time</p>
      <EarnedBanner earned={earned} error={earnError} className="text-yellow-300" />
      {pending && <p role="status">Saving your set…</p>}
      {earnError && waitsForSave && <button onClick={() => saveResult(summary)}>Retry save</button>}
      <div className="flex gap-4">
        {canReplay && <button disabled={pending} onClick={playAgain} className="bg-yellow-300 text-teal-900 text-xl font-extrabold rounded-full px-8 py-3 shadow-lg">Play again</button>}
        <button disabled={pending} onClick={onExit} className="bg-white/20 text-xl font-bold rounded-full px-8 py-3">Done</button>
      </div>
      {grid && <div className="w-full max-w-md bg-teal-900/30 rounded-3xl p-3 sm:p-4 mt-2">
        <FactGrid kind={gridKindFor(content)} stats={stats.stats} highlight={new Set(Object.keys(summary.results))} title="Your fact grid" />
      </div>}
    </div>
  </div>

  const wrong = Boolean(feedback && !feedback.correct)
  const display = wrong ? feedback.fact : session.current
  if (!display) return null // the last answer just landed; results are on their way
  const { parts, blank } = questionParts(display)
  const hint = wrong ? strategyHint(display.fact || display, content.strategy) : null
  // Long questions (10 × 10 = 100, or a wrong answer shown beside the right
  // one) step down a size on phones so they never run off the screen.
  const length = parts.join('').length + (wrong ? String(feedback.typed).length : 0)
  // Each character takes about one font size of width, so a phone fits about 370 / length px.
  const compact = length > 6
  const big = length > 10 ? 'text-3xl sm:text-7xl gap-2 sm:gap-4' : length > 7 ? 'text-4xl sm:text-7xl gap-2 sm:gap-4' : compact ? 'text-5xl sm:text-7xl gap-3 sm:gap-4' : 'text-6xl sm:text-7xl gap-4'
  const pad = compact ? 'px-3 sm:px-4' : 'px-4'
  return <div className={shell}>{header}
    <div className="flex-1 flex flex-col items-center justify-center gap-4 px-4">
      {/* Wrong: the child's answer in red with a line through it, the right one bright yellow. */}
      <div className={`${big} font-extrabold tabular-nums flex items-center ${flash ? 'text-yellow-300' : ''}`} aria-live="polite">
        {parts.map((part, i) => i !== blank ? <span key={i}>{part}</span> : [
          wrong && <span key="w" className={`text-red-400 line-through decoration-8 bg-red-950/40 rounded-2xl ${pad}`} data-testid="wrong">{feedback.typed}</span>,
          <span key="a" className={`min-w-[2ch] text-center rounded-2xl ${pad} ${wrong ? 'bg-yellow-300 text-teal-900 ring-8 ring-yellow-200/60' : 'bg-white/20'}`} data-testid="answer">{wrong ? feedback.fact.answer : (typed || '\u00a0')}</span>,
        ])}
      </div>
      {content.dots && <Dots a={display.a} b={display.b} />}
      <p className={`text-2xl font-bold min-h-8 text-center ${wrong ? 'text-red-300' : ''}`}>{wrong ? `Not quite. It’s ${feedback.fact.answer}. You’ll see this one again.` : flash ? 'Yes!' : '\u00a0'}</p>
      {hint && <p className="text-xl sm:text-2xl font-bold text-center text-balance bg-white/15 rounded-2xl px-5 py-3 max-w-md" data-testid="hint">💡 {hint}</p>}
      {wrong && blocks && <details className="w-full max-w-lg text-center">
        <summary className="cursor-pointer text-xl font-bold py-3">Show with blocks</summary>
        <div className="fb-card"><BlockSteps fact={display.fact || display} /></div>
      </details>}
      {wrong
        ? <button onClick={next} className="bg-yellow-300 text-teal-900 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg">Got it</button>
        : <Keypad value={typed} onChange={setTyped} onSubmit={submit} maxLength={digits} />}
    </div>
  </div>
}

// Counting help for the youngest: one dot per unit, the two numbers in two colors.
function Dots({ a, b }) {
  const row = (n, color) => <span className="flex gap-1">{Array.from({ length: n }, (_, i) => <span key={i} className={`w-6 h-6 rounded-full ${color}`} />)}</span>
  return <div className="flex items-center gap-4 min-h-6" data-testid="dots" aria-hidden="true">{row(a, 'bg-yellow-300')}<span className="text-2xl font-bold">+</span>{row(b, 'bg-sky-300')}</div>
}
