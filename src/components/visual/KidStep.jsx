import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import MathBlock from './MathBlock'
import Keypad from '../math/Keypad'
import ActivityCard from './ActivityCard'
import { WIDGETS } from './widgets'
import HearWord, { GlossaryText } from '../kid/HearWord'
import { useHearWords } from '../kid/hearWords'
import { canSpeak, speakEnglish } from '../../lib/speech'
import { markGlossary } from '../../lib/hardWords'

// Kid theme step renderer: big type, one idea per screen. Steps that hold
// the Next button (quiz, number, widget with a goal) call onSolved() or
// onState(); the player decides when Next unlocks (widgets/kids/goals.js).
// Quiz and number steps also call onAnswer(correct) on every answer; the
// player keeps the first one per step for the skill map.
// Words in the lesson's "glossary" are tappable: hear the word, see what it
// means. In a question he only hears it (the meaning could be the answer).

function MarkedWord({ word, children }) {
  const { glossary } = useHearWords()
  return <HearWord word={word} meaning={glossary?.[word]}>{children}</HearWord>
}
const MARKED = { 'hear-word': MarkedWord }
const MARKED_SOUND_ONLY = { 'hear-word': ({ word, children }) => <HearWord word={word}>{children}</HearWord> }

export function KidMarkdown({ md, soundOnly = false }) {
  const { glossary } = useHearWords()
  if (!md) return null
  return <div className="prose prose-lg max-w-none text-slate-700 sm:prose-xl prose-headings:font-black prose-headings:text-slate-800 prose-headings:mb-3 prose-p:my-2 prose-strong:font-black prose-strong:text-slate-900">
    <ReactMarkdown rehypePlugins={glossary ? [[markGlossary, { glossary }]] : undefined} components={soundOnly ? MARKED_SOUND_ONLY : MARKED}>{md}</ReactMarkdown>
  </div>
}

export function SayButton({ text }) {
  if (!text || !canSpeak()) return null
  return <button type="button" onClick={() => speakEnglish(text)} aria-label="Hear it"
    style={{ touchAction: 'manipulation' }}
    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-sky-100 text-2xl text-sky-700 shadow-[0_3px_0_#7DD3FC] active:translate-y-0.5 active:shadow-none">🔊</button>
}

// A line of math shown huge ("8 + 5 = 13").
function Big({ text }) {
  if (!text) return null
  return <p className="my-4 text-center text-5xl font-black tabular-nums tracking-wide text-slate-800 sm:text-6xl">{text}</p>
}

export default function KidStep({ step, onState, onSolved, onAnswer, log }) {
  switch (step.type) {
    case 'text':
      return <div className="flex flex-col gap-2">
        <KidMarkdown md={step.md} />
        <Big text={step.big} />
      </div>

    case 'image':
      return <figure className="my-2">
        <img src={step.src} alt={step.caption || ''} className="mx-auto max-h-80 rounded-2xl" />
        {step.caption && <figcaption className="mt-2 text-center text-lg text-slate-600">{step.caption}</figcaption>}
      </figure>

    case 'math':
      return <div><KidMarkdown md={step.md} /><div className="text-2xl"><MathBlock tex={step.tex} caption={step.caption} /></div></div>

    case 'quiz':
      return <KidQuiz step={step} onSolved={onSolved} onAnswer={onAnswer} />

    case 'number':
      return <KidNumber step={step} onSolved={onSolved} onAnswer={onAnswer} />

    case 'widget': {
      const Widget = WIDGETS[step.widget]
      return <div className="flex flex-col gap-3">
        <KidMarkdown md={step.md} />
        <Big text={step.big} />
        {Widget
          ? <Widget {...(step.props || {})} onState={onState} />
          : <p className="rounded-2xl border-2 border-dashed border-slate-300 p-6 text-center text-lg text-slate-500">This activity needs a newer version of the app. Tap Next to keep going.</p>}
      </div>
    }

    case 'activity':
      return <ActivityCard activity={step.activity} log={log} />

    default:
      return <p className="rounded-2xl border-2 border-dashed border-slate-300 p-6 text-center text-lg text-slate-500">This page needs a newer version of the app. Tap Next to keep going.</p>
  }
}

// Multiple choice, kid style: a wrong tap wiggles and is dimmed, a right tap
// turns green and shows the explanation. Next unlocks on the right answer.
function KidQuiz({ step, onSolved, onAnswer }) {
  const choices = Array.isArray(step.choices) ? step.choices : []
  const [wrong, setWrong] = useState([])
  const [last, setLast] = useState(null)
  const [right, setRight] = useState(false)
  const choose = i => {
    if (right) return
    setLast(i)
    onAnswer?.(i === step.answer)
    if (i === step.answer) { setRight(true); onSolved?.() } else if (!wrong.includes(i)) setWrong([...wrong, i])
  }
  const short = choices.every(c => String(c).length <= 12)
  return <div className="flex flex-col gap-4 wide:gap-3">
    <KidMarkdown md={step.md} soundOnly />
    <p className="text-2xl font-extrabold text-slate-800 sm:text-3xl"><GlossaryText text={step.question} look="question" withMeaning={false} /></p>
    <Big text={step.big} />
    <div className={`grid gap-3 ${short ? 'grid-cols-2' : 'grid-cols-1'}`} role="group" aria-label="Answers">
      {choices.map((c, i) => {
        const isRight = right && i === step.answer
        const isWrong = wrong.includes(i)
        return <button key={i} type="button" data-choice={i} onClick={() => choose(i)} disabled={right && !isRight}
          style={{ touchAction: 'manipulation' }}
          className={`min-h-16 rounded-2xl border-4 px-4 py-3 text-2xl font-extrabold transition active:translate-y-1 ${short ? 'text-center' : 'text-left'}
            ${isRight ? 'border-emerald-500 bg-emerald-100 text-emerald-900' : isWrong ? 'border-slate-200 bg-slate-100 text-slate-500 line-through' : 'border-sky-200 bg-white text-slate-800 shadow-[0_4px_0_#BAE6FD]'}
            ${isWrong && last === i ? 'animate-shake' : ''}`}>{c}</button>
      })}
    </div>
    <div aria-live="polite" className="min-h-8 text-xl font-bold">
      {right && <p className="text-emerald-700">Yes! {step.explain}</p>}
      {!right && last !== null && <p className="text-amber-700">Not quite. {step.hint || 'Read it again and try another one.'}</p>}
    </div>
  </div>
}

// Type the number on the big keypad. Two misses show the answer to copy,
// so the step can never lock a child out.
function KidNumber({ step, onSolved, onAnswer }) {
  const [typed, setTyped] = useState('')
  const [misses, setMisses] = useState(0)
  const [right, setRight] = useState(false)
  const [shake, setShake] = useState(0)
  const check = () => {
    if (right || typed === '') return
    onAnswer?.(Number(typed) === step.answer)
    if (Number(typed) === step.answer) { setRight(true); onSolved?.() } else { setMisses(m => m + 1); setShake(s => s + 1); setTyped('') }
  }
  return <div className={`flex flex-col items-center gap-4 ${right ? '' : 'wide:grid wide:grid-cols-2 wide:items-center wide:gap-8'}`}>
    <div className="flex w-full flex-col items-center gap-4">
    <div className="w-full"><KidMarkdown md={step.md} soundOnly /></div>
    <p className="w-full text-2xl font-extrabold text-slate-800 sm:text-3xl"><GlossaryText text={step.question} look="question" withMeaning={false} /></p>
    <Big text={step.big} />
    <div key={shake} className={`flex min-h-20 min-w-32 items-center justify-center rounded-3xl border-4 px-6 text-5xl font-black tabular-nums ${right ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : misses ? 'animate-shake border-amber-400 bg-white text-slate-800' : 'border-sky-300 bg-white text-slate-800'}`} data-testid="number-answer">
      {right ? step.answer : typed || '\u00a0'}
    </div>
    <div aria-live="polite" className="min-h-8 text-center text-xl font-bold">
      {right && <p className="text-emerald-700">Yes! {step.explain}</p>}
      {!right && misses === 1 && <p className="text-amber-700">Not quite. {step.hint || 'Look again and try once more.'}</p>}
      {!right && misses >= 2 && <p className="text-amber-700">It is {step.answer}. Type {step.answer} to go on.</p>}
    </div>
    </div>
    {!right && <Keypad value={typed} onChange={setTyped} onSubmit={check} />}
  </div>
}
