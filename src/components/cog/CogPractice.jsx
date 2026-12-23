import { useEffect, useMemo, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import { useKeepLesson, useSavedLesson } from '../../hooks/useLessonMemory'
import { fingerprint } from '../../lib/lessonMemory'
import EarnedBanner from '../wallet/EarnedBanner'
import WelcomeBack from '../kid/WelcomeBack'
import { ItemPrompt, ItemChoice } from './ItemView'
import { buildPracticeSet, createCogSession, restoreCogSession, playableSubtests, kidSubtest, kidExplain, cheerFor } from '../../lib/cogPractice'
import { canSpeak, speakEnglish } from '../../lib/speech'
import { feelAnswer, feel } from '../../lib/feedback'
import SoundToggle from '../kid/SoundToggle'

const shell = 'min-h-screen bg-gradient-to-b from-sky-500 to-indigo-700 text-white flex flex-col'
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
const newSeed = () => Math.floor(Math.random() * 1000000)

// Mind Quest: a short set of reasoning puzzles from the lib/cog engine.
// intro -> one puzzle at a time -> results. A miss shows the right answer and
// why, and brings back a fresh puzzle of the same kind at the end. No visible
// timer; the seconds are kept quietly for the level rules.
// Presentational: no Supabase here, so /preview.html can render it.
//
// Props:
//   content      the cog_practice JSON
//   levels       { subtest: level } stored for this child (used when the
//                lesson gives no level); null means level 1
//   onExit()     leave the lesson
//   onFinish(summary, { again }) -> Promise<earned | null>  pay and save; throw to offer a retry
//                again: he finished before and only paying was missing, so do not record twice
//   waitForSave  block leaving while onFinish runs (daily plan, free choice)
//   allowReplay  offer "Play again" on the results screen
//   memoryKey    where to keep an unfinished set (lib/lessonMemory.js); none = not kept
//   seed         fixed seed for the first set (tests); random when omitted
export default function CogPractice({ content, levels: storedLevels = null, onExit, onFinish, waitForSave = false, allowReplay = true, seed: firstSeed, memoryKey = null }) {
  const saved = useSavedLesson(memoryKey)
  const [fits] = useState(() => fingerprint(content))
  // The set he left: the same seed and levels deal the same puzzles.
  const [kept] = useState(() => {
    if (saved?.fits !== fits || !Number.isInteger(saved.seed)) return null
    try { return restoreCogSession(buildPracticeSet(content, { levels: saved.levels, seed: saved.seed }), saved.session, { seed: saved.seed }) } catch { return null }
  })
  const [seed, setSeed] = useState(() => (kept ? saved.seed : firstSeed ?? newSeed()))
  const [replayed, setReplayed] = useState(false)
  const levels = kept && !replayed ? saved.levels : storedLevels
  const session = useMemo(
    () => (kept && !replayed ? kept : createCogSession(buildPracticeSet(content, { levels, seed }), { seed })),
    [content, levels, seed, kept, replayed],
  )
  const [screen, setScreen] = useState('intro') // intro | play | results
  const [picked, setPicked] = useState(null) // the choice tapped for this puzzle
  const [outcome, setOutcome] = useState(null) // { correct, answer, extra }
  const [, setTick] = useState(0)
  const [summary, setSummary] = useState(null)
  const [save, setSave] = useState({ status: 'idle', earned: null })
  const shownAt = useRef(0)
  const feedbackRef = useRef(null)

  useEffect(() => { window.scrollTo(0, 0) }, [screen, session.index])
  // The feedback sits under the answers; bring it (and Next) into view.
  useEffect(() => { if (outcome) feedbackRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }) }, [outcome])

  useKeepLesson(memoryKey, () => {
    if (screen === 'intro') return undefined
    if (save.status === 'done') return null
    return { fits, seed, levels, session: session.snapshot(Boolean(outcome)), sent: screen === 'results' }
  }, { onReturn: () => { shownAt.current = now() } })

  const finish = async (result, again = false) => {
    setSave({ status: 'saving', earned: null })
    try { setSave({ status: 'done', earned: await onFinish?.(result, { again }) ?? null }) }
    catch { setSave({ status: 'error', earned: null }) }
  }

  const start = () => { setScreen('play'); shownAt.current = now() }

  const choose = i => {
    if (outcome) return
    const before = session.total
    const out = session.answer(i, Math.round((now() - shownAt.current) / 1000))
    setPicked(i)
    feelAnswer(out.correct)
    setOutcome({ ...out, extra: session.total > before })
    if (out.correct) confetti({ particleCount: 40, spread: 60, origin: { y: 0.7 } })
  }

  const next = () => {
    session.next()
    setPicked(null); setOutcome(null); setTick(t => t + 1)
    shownAt.current = now()
    if (session.done) toResults()
  }
  const toResults = (again = false) => {
    const result = session.summary()
    setSummary(result); setScreen('results')
    if (!again) feel('complete') // he heard it the first time
    confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 } })
    finish(result, again)
  }
  const startOver = () => { session.restart(); start() }

  const replay = () => {
    setSummary(null); setSave({ status: 'idle', earned: null })
    setPicked(null); setOutcome(null)
    setReplayed(true); setSeed(newSeed()); setScreen('intro')
  }

  const pending = waitForSave && save.status === 'saving'
  const exitButton = <button type="button" disabled={pending} onClick={onExit} aria-label="Exit" className="shrink-0 bg-white/20 hover:bg-white/30 rounded-full w-12 h-12 text-xl font-bold">✕</button>
  const kinds = playableSubtests(content.subtests)

  if (screen === 'intro') return <div className={shell}>
    <div className="flex items-center px-4 py-3">{exitButton}</div>
    <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center pb-10">
      <p className="text-6xl" aria-hidden="true">🧠</p>
      <h1 className="text-4xl font-extrabold">{content.title || 'Mind Quest'}</h1>
      {session.started && <WelcomeBack what="puzzle" at={session.index + 1} total={session.total} finished={session.done} onKeep={() => (session.done ? toResults(saved.sent) : start())} onStartOver={startOver} />}
      {!session.started && <>
      <p className="text-xl opacity-90">{session.total} puzzles. Take your time and look closely.</p>
      <ul className="flex flex-wrap justify-center gap-2 max-w-md">
        {kinds.map(s => <li key={s} className="rounded-full bg-white/15 px-4 py-2 text-lg font-bold"><span aria-hidden="true">{kidSubtest(s).icon}</span> {kidSubtest(s).name}</li>)}
      </ul>
      <button type="button" onClick={start} className="bg-yellow-300 text-indigo-950 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg">Start</button>
      </>}
    </div>
  </div>

  if (screen === 'results') return <div className={shell}>
    <div className="flex items-center px-4 py-3">{exitButton}</div>
    <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center pb-10">
      <p className="text-6xl" aria-hidden="true">{summary.correct === summary.answered ? '🌟' : '🎉'}</p>
      <h1 className="text-4xl font-extrabold">{cheerFor(summary)}</h1>
      {summary.correct / summary.answered < 0.6 && <p className="text-xl opacity-90">Puzzles get easier the more you try.</p>}
      <p className="text-2xl" data-testid="cog-score">{summary.correct} of {summary.answered} puzzles right</p>
      <ul className="flex flex-wrap justify-center gap-2 max-w-md">
        {Object.entries(summary.bySubtest).map(([s, r]) => <li key={s} className="rounded-full bg-white/15 px-4 py-1.5 text-base font-bold">
          <span aria-hidden="true">{kidSubtest(s).icon}</span> {kidSubtest(s).name}: {r.correct}/{r.total}
        </li>)}
      </ul>
      <EarnedBanner earned={save.earned} error={save.status === 'error' ? 'Couldn’t save this step.' : null} className="text-yellow-300" />
      {pending && <p role="status">Saving your puzzles…</p>}
      {save.status === 'error' && <button type="button" onClick={() => finish(summary)} className="bg-white text-indigo-900 font-bold rounded-full px-6 py-2">Retry save</button>}
      <div className="flex flex-wrap justify-center gap-4">
        {allowReplay && <button type="button" disabled={pending} onClick={replay} className="bg-yellow-300 text-indigo-950 text-xl font-extrabold rounded-full px-8 py-3 shadow-lg">Play again</button>}
        <button type="button" disabled={pending} onClick={onExit} className="bg-white/20 text-xl font-bold rounded-full px-8 py-3">Done</button>
      </div>
    </div>
  </div>

  const item = session.current
  if (!item) return null
  const kind = kidSubtest(item.subtest)
  const textChoices = item.choices[0]?.kind === 'text'
  const explain = kidExplain(item.explain)

  return <div className={shell}>
    <div className="flex items-center gap-3 px-4 py-3">
      {exitButton}
      <div className="flex-1 h-4 bg-white/20 rounded-full overflow-hidden" role="progressbar" aria-label="Puzzles done" aria-valuenow={session.index} aria-valuemin={0} aria-valuemax={session.total}>
        <div className="h-full bg-yellow-300 transition-all" style={{ width: `${session.index / session.total * 100}%` }} />
      </div>
      <span className="text-lg font-bold tabular-nums">{session.index + 1} / {session.total}</span>
      <SoundToggle onDark />
    </div>

    <main key={`${seed}-${session.index}`} className="flex-1 w-full max-w-2xl mx-auto px-4 pb-10 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <p className="text-3xl" aria-hidden="true">{kind.icon}</p>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight" data-testid="cog-kind">{kind.name}</h1>
          <p className="text-base sm:text-lg opacity-90 leading-snug">{session.isExtra ? 'One more like it. ' : ''}{kind.how}</p>
        </div>
        {canSpeak() && <button type="button" onClick={() => speakEnglish(kind.how)} aria-label="Hear how it works"
          className="shrink-0 flex h-12 w-12 items-center justify-center rounded-full bg-white/20 text-2xl">🔊</button>}
      </div>

      <div className="rounded-3xl bg-white text-slate-800 p-4 sm:p-6 shadow-xl flex justify-center overflow-x-auto" data-testid="cog-prompt">
        <div className={item.prompt.kind === 'figure_group' ? 'max-sm:[zoom:0.78]' : ''}><ItemPrompt prompt={item.prompt} /></div>
      </div>

      <div className={`grid gap-3 ${textChoices ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-4'}`} role="group" aria-label="Answers">
        {item.choices.map((choice, i) => {
          const isRight = outcome && i === item.answer
          const isWrongPick = outcome && !outcome.correct && i === picked
          return <button key={i} type="button" onClick={() => choose(i)} aria-disabled={Boolean(outcome)} data-testid="cog-choice"
            aria-label={choice.kind === 'text' ? choice.text : `Answer ${i + 1}`}
            className={`min-h-20 rounded-2xl border-4 bg-white px-3 py-3 flex items-center justify-center text-slate-800 shadow-[0_5px_0_rgba(30,27,75,0.35)] transition
              ${isRight ? 'border-emerald-400 ring-4 ring-emerald-300 bg-emerald-50' : isWrongPick ? 'border-amber-400 opacity-70 animate-shake' : outcome ? 'border-transparent opacity-60' : 'border-transparent active:translate-y-1 active:shadow-none'}`}>
            <span className={textChoices ? '*:text-2xl *:sm:text-3xl *:font-bold' : '[zoom:1.3]'}><ItemChoice choice={choice} /></span>
          </button>
        })}
      </div>

      {outcome && <div ref={feedbackRef} className="rounded-2xl bg-white text-slate-900 p-5 flex flex-col gap-3 shadow-xl scroll-mb-4" role="status">
        <p className="text-2xl font-extrabold">{outcome.correct ? <span className="text-emerald-700">Yes! 🎉</span> : 'Not quite. The right answer is in green.'}</p>
        {explain && <p className="text-lg leading-snug"><span className="font-bold">Why: </span>{explain}</p>}
        {outcome.extra && <p className="text-base text-indigo-800 font-semibold">You will get another one like it at the end.</p>}
        <div className="text-center pt-1">
          <button type="button" onClick={next} autoFocus className="bg-yellow-300 text-indigo-950 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg">Next</button>
        </div>
      </div>}
    </main>
  </div>
}
