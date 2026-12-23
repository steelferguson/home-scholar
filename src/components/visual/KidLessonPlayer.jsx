import { useEffect, useMemo, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import KidStep, { SayButton } from './KidStep'
import { isGated, checkGoal } from './widgets/kids/goals'
import { HearWordsContext } from '../kid/hearWords'
import { speakEnglish } from '../../lib/speech'
import { kidLessonSkillResults } from '../../lib/skillResults'
import { feelAnswer, feel, widgetMoved } from '../../lib/feedback'
import SoundToggle from '../kid/SoundToggle'

const DEFAULT_HINT = 'Do the activity first, then tap Next.'

// First answers and finished steps of a lesson he left part way, kept on the
// device under memoryKey so coming back neither locks a finished step again
// nor loses what he answered. Cleared at Finish.
function recall(key) {
  try { const saved = key && JSON.parse(localStorage.getItem(key)); return saved && typeof saved === 'object' ? saved : {} } catch { return {} }
}
function remember(key, value) {
  if (!key) return
  try { if (value) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key) } catch { /* private mode */ }
}

// Full-screen kid presentation of a visual lesson (content "theme": "kid").
// One step per screen, a progress bar, a big Next button that waits for
// steps with a goal, and a celebration at the end. Navigation and progress
// saving stay in VisualLessonPlayer (goTo).
// onSkillResults(results) is called once, on the first Finish of this visit,
// with the first answer on each quiz and number step that carries a skill
// (kidLessonSkillResults). "Look again" and a second Finish do not repeat it.
// glossary: the lesson's { word: meaning } map, tappable in the text;
// onHear(word, meaning) is called when he taps one.
// onMarkComplete() runs at Finish, so closing the app on the celebration
// screen still counts; it may resolve to false when saving failed, and then
// All done stays put and offers another try.
// log is passed to the activity card's science log (InvestigationLog).
export default function KidLessonPlayer({ title, steps, current, goTo, isCompleted, onMarkComplete, onExit, onSkillResults, log, glossary, onHear, memoryKey }) {
  const [before] = useState(() => recall(memoryKey))
  const [met, setMet] = useState(() => new Set(Array.isArray(before.met) ? before.met : []))
  const [nudge, setNudge] = useState(0) // bumps when a locked Next is tapped
  const [finished, setFinished] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  const top = useRef(null)
  const saveJob = useRef(null) // the save under way, or its result
  const firstTries = useRef(before.tries && typeof before.tries === 'object' ? { ...before.tries } : {}) // step index -> first answer right?
  const skillsSent = useRef(false)

  const hearWords = useMemo(() => ({ glossary: glossary || null, onHear }), [glossary, onHear])

  const step = steps[current]
  const gated = isGated(step)
  const unlocked = !gated || met.has(current)
  const isLast = current === steps.length - 1
  // Lessons without any "say" (reading) never speak, not even a hint.
  const speaks = steps.some(s => s.say)
  // In grammar the sentences are the reading, so its questions are not read to him.
  const say = String(step.skill || '').startsWith('gram.') ? null : step.say
  const hint = step.goal?.hint || (step.type === 'quiz' || step.type === 'number' ? 'Answer the question first.' : DEFAULT_HINT)

  // A new step starts at its top, not where the last one was scrolled to.
  useEffect(() => { top.current?.scrollTo?.(0, 0) }, [current, finished])

  const keep = metNow => remember(memoryKey, { met: [...metNow], tries: firstTries.current })
  const markMet = i => { setNudge(0); if (!met.has(i)) { const next = new Set(met).add(i); setMet(next); keep(next) } }
  const onState = state => { setNudge(0); widgetMoved(state, !met.has(current) && checkGoal(step.widget, step.goal, state)); if (step.type === 'widget' && checkGoal(step.widget, step.goal, state)) markMet(current) }
  const next = () => {
    if (!unlocked) { setNudge(n => n + 1); if (speaks) speakEnglish(hint); return }
    setNudge(0)
    if (isLast) {
      setFinished(true)
      feel('complete')
      remember(memoryKey, null)
      void save()
      if (!skillsSent.current) { skillsSent.current = true; onSkillResults?.(kidLessonSkillResults(steps, firstTries.current)) }
      confetti({ particleCount: 160, spread: 100, origin: { y: 0.6 } })
    } else goTo(current + 1)
  }
  const back = () => { setNudge(0); goTo(current - 1) }
  const save = () => {
    if (isCompleted || !onMarkComplete) return Promise.resolve(true)
    setSaving(true); setSaveFailed(false)
    saveJob.current ??= Promise.resolve(onMarkComplete()).then(ok => ok !== false, () => false).then(ok => {
      setSaving(false)
      if (!ok) { feel('error'); saveJob.current = null; setSaveFailed(true) }
      return ok
    })
    return saveJob.current
  }
  const done = async () => { if (await save()) onExit?.() }

  const shell = 'kid-lesson fixed inset-0 z-50 overflow-y-auto bg-gradient-to-b from-sky-100 via-amber-50 to-orange-50 text-slate-800'

  if (finished) {
    return <div ref={top} className={shell} data-testid="kid-celebration">
      <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center gap-6 px-6 py-10 text-center">
        <p className="text-8xl animate-bounce-in" aria-hidden="true">⭐</p>
        <h1 className="text-4xl font-black sm:text-5xl">You did it!</h1>
        <p className="text-2xl font-bold text-slate-600">{title}</p>
        {saveFailed && <p role="alert" className="text-xl font-bold text-amber-800">That did not save. Check the internet, then tap Try again.</p>}
        <div className="flex flex-wrap justify-center gap-4">
          <button type="button" onClick={() => setFinished(false)} className="min-h-14 rounded-full bg-white px-8 text-xl font-extrabold text-slate-700 shadow-[0_4px_0_#CBD5E1] active:translate-y-1 active:shadow-none">Look again</button>
          <button type="button" onClick={done} disabled={saving} className="min-h-14 rounded-full bg-amber-400 px-10 text-2xl font-black text-amber-950 shadow-[0_5px_0_#B45309] active:translate-y-1 active:shadow-none">{saving ? 'Saving...' : saveFailed ? 'Try again' : 'All done'}</button>
        </div>
      </div>
    </div>
  }

  return <HearWordsContext.Provider value={hearWords}><div ref={top} className={shell} data-testid="kid-lesson">
    <div className="mx-auto flex min-h-full max-w-2xl flex-col px-3 pb-4 pt-3 sm:px-6 wide:max-w-4xl wide:pb-2">
      <header className="flex items-center gap-3">
        {onExit && <button type="button" onClick={onExit} aria-label="Exit lesson" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/80 text-2xl font-bold text-slate-500 shadow">✕</button>}
        <div className="h-5 flex-1 overflow-hidden rounded-full bg-white shadow-inner" role="progressbar" aria-label="Lesson progress" aria-valuenow={current + 1} aria-valuemin={1} aria-valuemax={steps.length}>
          <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-orange-400 transition-all duration-500" style={{ width: `${((current + 1) / steps.length) * 100}%` }} />
        </div>
        <span className="text-lg font-black tabular-nums text-slate-500">{current + 1}/{steps.length}</span>
        <SoundToggle />
      </header>

      <main className="my-3 flex flex-1 flex-col rounded-[2rem] bg-white p-4 shadow-lg sm:p-7 wide:my-2 wide:px-7 wide:py-5">
        {current === 0 && title && <p className="mb-2 text-base font-extrabold uppercase tracking-widest text-orange-700">{title}</p>}
        <div className="flex-1" key={current}>
          {say && <div className="flex justify-end wide:float-right wide:mb-1 wide:ml-3"><SayButton text={say} /></div>}
          <KidStep step={step} onState={onState} onSolved={() => markMet(current)} log={log}
            onAnswer={correct => { feelAnswer(correct); if (!(current in firstTries.current)) firstTries.current[current] = correct; keep(met) }} />
        </div>
      </main>

      <footer className="sticky bottom-0 -mx-3 bg-orange-50 px-3 pb-2 pt-1 shadow-[0_-10px_12px_-4px_rgba(255,247,237,0.95)] sm:-mx-6 sm:px-6">
        <p aria-live="polite" className={`mb-2 min-h-7 text-center text-lg font-bold ${unlocked && gated ? 'text-emerald-700' : 'text-amber-800'}`}>
          {gated && unlocked ? '⭐ Great job!' : nudge > 0 ? hint : '\u00a0'}
        </p>
        <div className="flex items-center gap-3">
          <button type="button" onClick={back} disabled={current === 0} aria-label="Back"
            className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-white text-3xl font-black text-slate-500 shadow-[0_4px_0_#CBD5E1] active:translate-y-1 active:shadow-none disabled:opacity-30">←</button>
          <button type="button" onClick={next} data-testid="kid-next" data-locked={unlocked ? 'no' : 'yes'} aria-disabled={!unlocked}
            style={{ touchAction: 'manipulation' }}
            key={`next-${nudge}`}
            className={`h-16 flex-1 rounded-full text-2xl font-black transition active:translate-y-1 ${unlocked
              ? 'bg-amber-400 text-amber-950 shadow-[0_5px_0_#B45309] active:shadow-none'
              : `bg-slate-200 text-slate-600 shadow-[0_5px_0_#94A3B8] ${nudge ? 'animate-shake' : ''}`}`}>
            {isLast ? 'Finish ⭐' : 'Next →'}
          </button>
        </div>
      </footer>
    </div>
  </div></HearWordsContext.Provider>
}
