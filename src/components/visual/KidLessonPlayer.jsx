import { useMemo, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import KidStep, { SayButton } from './KidStep'
import { isGated, checkGoal } from './widgets/kids/goals'
import { HearWordsContext } from '../kid/hearWords'
import { speakEnglish } from '../../lib/speech'
import { kidLessonSkillResults } from '../../lib/skillResults'

const DEFAULT_HINT = 'Do the activity first, then tap Next.'

// Full-screen kid presentation of a visual lesson (content "theme": "kid").
// One step per screen, a progress bar, a big Next button that waits for
// steps with a goal, and a celebration at the end. Navigation and progress
// saving stay in VisualLessonPlayer (goTo).
// onSkillResults(results) is called once, on the first Finish of this visit,
// with the first answer on each quiz and number step that carries a skill
// (kidLessonSkillResults). "Look again" and a second Finish do not repeat it.
// glossary: the lesson's { word: meaning } map, tappable in the text;
// onHear(word, meaning) is called when he taps one.
// log is passed to the activity card's science log (InvestigationLog).
export default function KidLessonPlayer({ title, steps, current, goTo, isCompleted, onMarkComplete, onExit, onSkillResults, log, glossary, onHear }) {
  const [met, setMet] = useState(() => new Set())
  const [nudge, setNudge] = useState(0) // bumps when a locked Next is tapped
  const [finished, setFinished] = useState(false)
  const [saving, setSaving] = useState(false)
  const firstTries = useRef({}) // step index -> first answer right?
  const skillsSent = useRef(false)

  const hearWords = useMemo(() => ({ glossary: glossary || null, onHear }), [glossary, onHear])

  const step = steps[current]
  const gated = isGated(step)
  const unlocked = !gated || met.has(current)
  const isLast = current === steps.length - 1
  const hint = step.goal?.hint || (step.type === 'quiz' || step.type === 'number' ? 'Answer the question first.' : DEFAULT_HINT)

  const markMet = i => setMet(prev => (prev.has(i) ? prev : new Set(prev).add(i)))
  const onState = state => { if (step.type === 'widget' && checkGoal(step.widget, step.goal, state)) markMet(current) }
  const next = () => {
    if (!unlocked) { setNudge(n => n + 1); speakEnglish(hint); return }
    setNudge(0)
    if (isLast) {
      setFinished(true)
      if (!skillsSent.current) { skillsSent.current = true; onSkillResults?.(kidLessonSkillResults(steps, firstTries.current)) }
      confetti({ particleCount: 160, spread: 100, origin: { y: 0.6 } })
    } else goTo(current + 1)
  }
  const back = () => { setNudge(0); goTo(current - 1) }
  const done = async () => {
    if (saving) return
    setSaving(true)
    try { if (!isCompleted) await onMarkComplete?.() } finally { setSaving(false) }
    onExit?.()
  }

  const shell = 'kid-lesson fixed inset-0 z-50 overflow-y-auto bg-gradient-to-b from-sky-100 via-amber-50 to-orange-50 text-slate-800'

  if (finished) {
    return <div className={shell} data-testid="kid-celebration">
      <div className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center gap-6 px-6 py-10 text-center">
        <p className="text-8xl animate-bounce-in" aria-hidden="true">⭐</p>
        <h1 className="text-4xl font-black sm:text-5xl">You did it!</h1>
        <p className="text-2xl font-bold text-slate-600">{title}</p>
        <div className="flex flex-wrap justify-center gap-4">
          <button type="button" onClick={() => setFinished(false)} className="min-h-14 rounded-full bg-white px-8 text-xl font-extrabold text-slate-700 shadow-[0_4px_0_#CBD5E1] active:translate-y-1 active:shadow-none">Look again</button>
          <button type="button" onClick={done} disabled={saving} className="min-h-14 rounded-full bg-amber-400 px-10 text-2xl font-black text-amber-950 shadow-[0_5px_0_#B45309] active:translate-y-1 active:shadow-none">{saving ? 'Saving...' : 'All done'}</button>
        </div>
      </div>
    </div>
  }

  return <HearWordsContext.Provider value={hearWords}><div className={shell} data-testid="kid-lesson">
    <div className="mx-auto flex min-h-full max-w-2xl flex-col px-3 pb-4 pt-3 sm:px-6">
      <header className="flex items-center gap-3">
        {onExit && <button type="button" onClick={onExit} aria-label="Exit lesson" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white/80 text-2xl font-bold text-slate-500 shadow">✕</button>}
        <div className="h-5 flex-1 overflow-hidden rounded-full bg-white shadow-inner" role="progressbar" aria-label="Lesson progress" aria-valuenow={current + 1} aria-valuemin={1} aria-valuemax={steps.length}>
          <div className="h-full rounded-full bg-gradient-to-r from-amber-300 to-orange-400 transition-all duration-500" style={{ width: `${((current + 1) / steps.length) * 100}%` }} />
        </div>
        <span className="text-lg font-black tabular-nums text-slate-500">{current + 1}/{steps.length}</span>
      </header>

      <main className="my-3 flex flex-1 flex-col rounded-[2rem] bg-white p-4 shadow-lg sm:p-7">
        {(step.say || (current === 0 && title)) && <div className="mb-2 flex items-start justify-between gap-3">
          {current === 0 && title ? <p className="text-base font-extrabold uppercase tracking-widest text-orange-500">{title}</p> : <span />}
          <SayButton text={step.say} />
        </div>}
        <div className="flex-1" key={current}>
          <KidStep step={step} onState={onState} onSolved={() => markMet(current)} log={log}
            onAnswer={correct => { if (!(current in firstTries.current)) firstTries.current[current] = correct }} />
        </div>
      </main>

      <footer className="sticky bottom-0 -mx-3 bg-gradient-to-t from-orange-50 via-orange-50/95 to-transparent px-3 pb-2 pt-3 sm:-mx-6 sm:px-6">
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
              : `bg-slate-200 text-slate-400 shadow-[0_5px_0_#94A3B8] ${nudge ? 'animate-shake' : ''}`}`}>
            {isLast ? 'Finish ⭐' : 'Next →'}
          </button>
        </div>
      </footer>
    </div>
  </div></HearWordsContext.Provider>
}
