import { useEffect, useMemo, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import { useKeepLesson, useSavedLesson } from '../../hooks/useLessonMemory'
import { fingerprint } from '../../lib/lessonMemory'
import EarnedBanner from '../wallet/EarnedBanner'
import WelcomeBack from '../kid/WelcomeBack'
import SkillDisplay, { AnswerBox, ChoicePicture } from './SkillDisplay'
import { INLINE_ANSWER } from './kinds'
import { NumberPad, TimePad, ChoicePad, ComparePad, OrderPad } from './Inputs'
import { SKILLS, skillLabel, answerLabel } from '../../lib/mathgen/index.js'
import { lessonEntries } from '../../lib/mathgen/lesson.js'
import { buildSkillSet, createSkillSession, restoreSkillSession } from '../../lib/mathgen/session.js'
import { clockText, cents } from '../../lib/mathgen/item.js'
import { canSpeak, speakEnglish } from '../../lib/speech'
import { feelAnswer, feel } from '../../lib/feedback'
import SoundToggle from '../kid/SoundToggle'

const shell = 'min-h-screen bg-gradient-to-b from-emerald-400 to-teal-700 text-white flex flex-col'
const CHEER_MS = 700

// Full-screen skill practice (lesson type `skill_practice`): intro -> a set of
// generated problems -> results. A miss shows the right answer and how, then
// the problem comes back once at the end. Presentational: no Supabase here,
// so /preview.html can render it.
//
// Props:
//   content      the skill_practice JSON ({ skill, level, questions } or { skills: [...] })
//   title        optional heading (defaults to content.title)
//   onExit()     leave the lesson
//   onFinish(summary, { again }) -> Promise<earned | null>  pay and save; throw to offer a retry
//                again: he finished before and only paying was missing, so do not report twice
//   waitForSave  block leaving while onFinish runs (daily plan, free choice)
//   allowReplay  offer "Play again" on the results screen
//   memoryKey    where to keep an unfinished set (lib/lessonMemory.js); none = not kept
//   seedBase     fixes the first round's problems (preview and tests); random otherwise
export default function SkillPractice({ content, title, onExit, onFinish, waitForSave = false, allowReplay = true, seedBase, memoryKey = null }) {
  const saved = useSavedLesson(memoryKey)
  const [fits] = useState(() => fingerprint(content))
  const [round, setRound] = useState(0)
  // The set he left: its seed deals the same problems, then his answers go back in.
  const [kept] = useState(() => (saved?.fits === fits && Number.isInteger(saved.seed) ? restoreSkillSession(buildSkillSet(content, saved.seed), saved.session) : null))
  const [firstSeed] = useState(() => (kept ? saved.seed : Number.isInteger(seedBase) ? seedBase : Math.floor(Math.random() * 1e6)))
  // A fresh set and session per round ("Play again" bumps round).
  const session = useMemo(() => (round === 0 && kept) || createSkillSession(buildSkillSet(content, firstSeed + round)), [content, firstSeed, round, kept])
  const [screen, setScreen] = useState('intro') // intro | practice | results
  const [, setTick] = useState(0) // the session object mutates; bump to re-render
  const [feedback, setFeedback] = useState(null) // { item, correct, willReturn, response }
  const [summary, setSummary] = useState(null)
  const [save, setSave] = useState({ status: 'idle', earned: null })
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const heading = title || content?.title || 'Math Practice'
  const { ready } = lessonEntries(content || {})
  const icon = ready.length === 1 ? SKILLS[ready[0].skill].icon : '🧮'

  useKeepLesson(memoryKey, () => {
    if (!session.total || screen === 'intro') return undefined
    if (save.status === 'done') return null
    return { fits, seed: firstSeed + round, session: session.snapshot(), sent: screen === 'results' }
  })

  const finish = async (result, again = false) => {
    setSave({ status: 'saving', earned: null })
    try { setSave({ status: 'done', earned: (await onFinish?.(result, { again })) ?? null }) }
    catch { setSave({ status: 'error', earned: null }) }
  }
  const advance = () => {
    clearTimeout(timer.current)
    setFeedback(null); setTick((t) => t + 1)
    if (session.done) toResults()
  }
  const toResults = (again = false) => {
    const result = session.summary()
    setSummary(result); setScreen('results')
    if (!again) feel('complete') // he heard it the first time
    confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 } })
    finish(result, again)
  }
  const startOver = () => { session.restart(); setScreen('practice') }
  const respond = (response) => {
    if (feedback || session.done) return
    const outcome = session.answer(response)
    if (!outcome) return
    feelAnswer(outcome.correct)
    setFeedback({ ...outcome, response })
    if (outcome.correct) timer.current = setTimeout(advance, CHEER_MS)
  }
  const replay = () => {
    setSummary(null); setSave({ status: 'idle', earned: null }); setFeedback(null)
    setRound((r) => r + 1); setScreen('practice')
  }

  const pending = waitForSave && save.status === 'saving'
  const exitButton = <button type="button" disabled={pending} onClick={onExit} aria-label="Exit" className="shrink-0 bg-white/20 hover:bg-white/30 rounded-full w-12 h-12 text-xl font-bold">✕</button>

  // Content this build cannot generate (a newer skill id, a bad level): say so kindly.
  if (!session.total) return <div className={shell}>
    <div className="flex items-center px-4 py-3">{exitButton}</div>
    <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center" data-testid="not-ready">
      <p className="text-6xl">🚧</p>
      <h1 className="text-3xl font-extrabold">This practice is not ready yet</h1>
      <p className="text-xl opacity-90 max-w-md">We are still building it. Try a different lesson for now!</p>
      <button type="button" onClick={onExit} className="bg-yellow-300 text-teal-900 text-2xl font-extrabold rounded-full px-10 py-4 shadow-lg">Go back</button>
    </div>
  </div>

  if (screen === 'intro') return <div className={shell}>
    <div className="flex items-center px-4 py-3">{exitButton}</div>
    <div className="flex-1 flex flex-col items-center justify-center gap-6 px-6 text-center">
      <p className="text-6xl" aria-hidden="true">{icon}</p>
      <h1 className="text-4xl font-extrabold">{heading}</h1>
      {session.started
        ? <WelcomeBack at={session.answered + 1} total={session.total} finished={session.done} onKeep={() => (session.done ? toResults(saved.sent) : setScreen('practice'))} onStartOver={startOver} />
        : <>
          <p className="text-xl opacity-90">{session.total} questions. Take your time and check your work.</p>
          <button type="button" onClick={() => setScreen('practice')} className="bg-yellow-300 text-teal-900 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg">Start</button>
        </>}
    </div>
  </div>

  if (screen === 'results') {
    const stars = summary.firstTry === summary.total ? 3 : summary.firstTry >= summary.total * 0.7 ? 2 : 1
    const skills = Object.entries(summary.bySkill)
    return <div className={shell}>
      <div className="flex items-center px-4 py-3">{exitButton}</div>
      <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center pb-10">
        <p className="text-6xl tracking-widest" aria-label={`${stars} of 3 stars`} data-testid="stars">
          {[1, 2, 3].map((n) => <span key={n} className={n <= stars ? '' : 'opacity-30 grayscale'}>⭐</span>)}
        </p>
        <h1 className="text-4xl font-extrabold">Set complete!</h1>
        <p className="text-2xl" data-testid="first-try">{summary.firstTry} of {summary.total} right the first time</p>
        {skills.length > 1 && <ul className="w-full max-w-sm rounded-2xl bg-white/15 p-4 text-left text-lg font-bold space-y-1">
          {skills.map(([skill, s]) => <li key={skill} className="flex justify-between gap-3"><span>{skillLabel(skill)}</span><span className="tabular-nums">{s.firstTry} / {s.total}</span></li>)}
        </ul>}
        <EarnedBanner earned={save.earned} error={save.status === 'error' ? 'Couldn’t save this step.' : null} className="text-yellow-300" />
        {pending && <p role="status">Saving your set…</p>}
        {save.status === 'error' && <button type="button" onClick={() => finish(summary)} className="bg-white text-teal-900 font-bold rounded-full px-6 py-2">Retry save</button>}
        <div className="flex flex-wrap justify-center gap-4">
          {allowReplay && <button type="button" disabled={pending} onClick={replay} className="bg-yellow-300 text-teal-900 text-xl font-extrabold rounded-full px-8 py-3 shadow-lg">Play again</button>}
          <button type="button" disabled={pending} onClick={onExit} className="bg-white/20 text-xl font-bold rounded-full px-8 py-3">Done</button>
        </div>
      </div>
    </div>
  }

  const item = feedback ? feedback.item : session.current
  if (!item) return null
  const progress = session.answered
  return <div className={shell}>
    <div className="flex items-center gap-3 px-4 py-3">
      {exitButton}
      <div className="flex-1 h-4 bg-white/20 rounded-full overflow-hidden" role="progressbar" aria-label="Questions done" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={session.total}>
        <div className="h-full bg-yellow-300 transition-all" style={{ width: `${(progress / session.total) * 100}%` }} />
      </div>
      <span className="text-lg font-bold tabular-nums">{progress} / {session.total}</span>
      <SoundToggle onDark />
    </div>
    {/* Keyed by item id and attempt, so input state never leaks between problems. */}
    <Problem key={`${round}-${item.id}-${session.returning && !feedback ? 'again' : 'first'}`} item={item} feedback={feedback} returning={session.returning && !feedback} onRespond={respond} onNext={advance} />
  </div>
}

function Speaker({ text, label = 'Hear it' }) {
  if (!text || !canSpeak()) return null
  return <button type="button" onClick={() => speakEnglish(text)} aria-label={label} data-testid="speak"
    className="shrink-0 w-12 h-12 rounded-full bg-white/25 hover:bg-white/35 text-2xl flex items-center justify-center">🔊</button>
}

// What the child typed or picked, as text for the "wrong" strike-through.
function responseText(item, response) {
  if (response === null || response === undefined) return ''
  if (item.answerType === 'money') return cents(response)
  if (item.answerType === 'time') return clockText(response.hour, response.minute)
  return String(response)
}

// Exported for the checkpoint player, which shows a problem with no feedback
// (feedback stays null) and moves on by itself.
export function Problem({ item, feedback, returning, onRespond, onNext }) {
  const [typed, setTyped] = useState('')
  const [time, setTime] = useState({ hour: '', minute: '', field: 'hour' })
  const state = !feedback ? 'answering' : feedback.correct ? 'right' : 'wrong'
  const story = item.display?.kind === 'story' || item.display?.kind === 'groups'
  const question = story ? item.display.question : item.prompt
  const inline = INLINE_ANSWER.has(item.display?.kind) && item.answerType === 'number'
  const numeric = item.answerType === 'number' || item.answerType === 'money'
  const shownTyped = state === 'answering' ? typed : state === 'right' ? responseText(item, feedback.response) : String(item.answer)
  const slot = inline ? { text: state === 'wrong' ? String(item.answer) : shownTyped, state: state === 'answering' ? 'typing' : state, wrongText: state === 'wrong' ? responseText(item, feedback.response) : null } : null
  const chosen = item.answerType === 'compare' ? (state === 'wrong' ? item.answer : feedback?.response) : null
  const marks = item.answerType === 'choice' && feedback ? { [item.answer]: 'right', ...(feedback.correct ? {} : { [feedback.response]: 'wrong' }) } : {}
  const sayText = item.say || item.prompt
  const picture = item.display && item.display.kind !== 'order' && <div className="w-full rounded-3xl bg-white p-4 sm:p-6 wide:p-4 shadow-xl flex justify-center" data-testid="display" data-kind={item.display.kind}>
    <SkillDisplay display={item.display} slot={slot} chosen={chosen} />
  </div>

  return <main className="flex-1 w-full max-w-2xl mx-auto px-4 pb-6 flex flex-col items-center gap-4 wide:gap-3 wide:pb-3">
    {returning && <p className="rounded-full bg-white/20 px-4 py-1 text-base font-bold" data-testid="again">Try this one again</p>}
    {/* Story problems read in order: the story card, then the question under it. */}
    {story && picture}
    <div className="w-full flex items-start gap-3">
      <h1 className="flex-1 text-2xl sm:text-3xl font-extrabold leading-snug drop-shadow-sm" data-testid="prompt">{question}</h1>
      <Speaker text={sayText} />
    </div>
    {!story && picture}

    {/* Answer box for answers that do not land inside the picture. */}
    {numeric && !inline && <div className="flex items-center gap-3 text-5xl font-extrabold tabular-nums" aria-live="polite">
      {state === 'wrong' && <span className="text-red-200 line-through decoration-4" data-testid="wrong">{responseText(item, feedback.response)}</span>}
      <span data-testid="answer" className={`min-w-[3ch] text-center rounded-2xl px-4 py-1 ${state === 'wrong' ? 'bg-yellow-300 text-teal-900 ring-8 ring-yellow-200/60' : state === 'right' ? 'bg-green-100 text-green-800' : 'bg-white/20'}`}>
        {state === 'wrong' ? item.answer : shownTyped || '\u00a0'}{item.answerType === 'money' && <span className="text-3xl">¢</span>}
      </span>
      {item.unit && <span className="text-2xl font-bold">{item.unit}</span>}
    </div>}

    {state === 'answering' && <>
      {numeric && <NumberPad value={typed} onChange={setTyped} onSubmit={() => onRespond(typed)} />}
      {item.answerType === 'time' && <>
        <p className="text-base font-bold opacity-90">Type the hour, then the minutes.</p>
        <TimePad value={time} onChange={setTime} onSubmit={() => onRespond({ hour: Number(time.hour), minute: Number(time.minute) })} />
      </>}
      {item.answerType === 'choice' && <ChoicePad choices={item.choices} onPick={onRespond} />}
      {item.answerType === 'compare' && <ComparePad onPick={onRespond} />}
      {item.answerType === 'order' && <OrderPad choices={item.choices} first={item.display.first} last={item.display.last} onSubmit={onRespond} />}
    </>}

    {state !== 'answering' && item.answerType === 'choice' && <ChoicePad choices={item.choices} onPick={() => {}} disabled marks={marks} />}
    {state === 'right' && <p className="text-3xl font-extrabold text-yellow-200" role="status">Yes! 🎉</p>}
    {state === 'wrong' && <Feedback item={item} feedback={feedback} onNext={onNext} />}
  </main>
}

function Feedback({ item, feedback, onNext }) {
  const label = answerLabel(item)
  const picture = item.answerType === 'choice' && !item.choices[item.answer].text ? item.choices[item.answer].display : null
  return <div className="w-full rounded-2xl bg-white text-stone-900 p-5 flex flex-col gap-3 shadow-xl" role="status" data-testid="feedback">
    <div className="flex items-center gap-3">
      <p className="flex-1 text-xl font-bold">Not quite. {label
        ? <>The answer is <span className="text-green-800 text-2xl font-extrabold" data-testid="right-answer">{label}</span>.</>
        : 'This is the right picture:'}</p>
      {picture && <ChoicePicture display={picture} />}
    </div>
    {item.answerType === 'order' && <AnswerBox slot={{ text: label, state: 'right' }} className="text-2xl font-extrabold" />}
    <div className="flex items-start gap-3 rounded-xl bg-teal-50 border-l-8 border-teal-400 px-4 py-3">
      <p className="flex-1 text-lg leading-relaxed" data-testid="explanation">{item.explanation}</p>
      <button type="button" onClick={() => speakEnglish(item.explanation)} aria-label="Hear how" className={`${canSpeak() ? '' : 'hidden'} shrink-0 w-12 h-12 rounded-full bg-teal-100 text-xl`}>🔊</button>
    </div>
    <p className="text-base font-bold text-teal-800">{feedback.willReturn ? 'You will see this one again at the end.' : 'Good try. On to the next one!'}</p>
    <div className="text-center pt-1">
      <button type="button" onClick={onNext} autoFocus className="bg-yellow-300 text-teal-900 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg">Got it</button>
    </div>
  </div>
}
