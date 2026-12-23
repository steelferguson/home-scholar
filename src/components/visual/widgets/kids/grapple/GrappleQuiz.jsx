import { useState } from 'react'
import GrappleScene from './GrappleScene'
import { WidgetBox } from '../ui'

// A picture and a question about it. A wrong tap dims; the right one turns
// green and shows why.
export default function GrappleQuiz({ question, choices = [], answer, explain, onState, ...scene }) {
  const [wrong, setWrong] = useState([])
  const [right, setRight] = useState(false)
  const choose = i => {
    if (right) return
    if (i === answer) { setRight(true); onState?.({ solved: true }) } else if (!wrong.includes(i)) { setWrong([...wrong, i]); onState?.({ solved: false }) }
  }
  return <WidgetBox>
    <GrappleScene step={scene} view={scene.view} showMarks={right} />
    <h3 className="w-full text-2xl font-black leading-tight text-slate-900 sm:text-3xl">{question}</h3>
    <div className="grid w-full grid-cols-1 gap-2" role="group" aria-label="Answers">
      {choices.map((choice, i) => <button key={i} type="button" data-choice={i} onClick={() => choose(i)} disabled={right && i !== answer}
        style={{ touchAction: 'manipulation' }}
        className={`min-h-14 rounded-2xl border-4 px-4 py-2 text-left text-xl font-extrabold transition active:translate-y-1
          ${right && i === answer ? 'border-emerald-500 bg-emerald-100 text-emerald-900' : wrong.includes(i) ? 'border-slate-200 bg-slate-100 text-slate-400' : 'border-sky-200 bg-white text-slate-800 shadow-[0_4px_0_#BAE6FD]'}`}>{choice}</button>)}
    </div>
    <p aria-live="polite" className="min-h-8 w-full text-xl font-bold">
      {right ? <span className="text-emerald-700">Yes! {explain}</span> : wrong.length > 0 && <span className="text-amber-700">Not quite. Look again!</span>}
    </p>
  </WidgetBox>
}
