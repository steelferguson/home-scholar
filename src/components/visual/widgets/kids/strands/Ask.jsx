import { useState } from 'react'
import { initAsk, answer } from './ask'

// Asks the widget's questions one at a time under its picture. A wrong tap
// dims that choice; a right one moves on. onDone fires after the last one.
export default function Ask({ questions = [], onChange }) {
  const [state, setState] = useState(initAsk)
  const [shake, setShake] = useState(null)
  const choose = i => {
    const next = answer(state, questions, i)
    if (next === state) return
    setShake(next.index === state.index ? i : null)
    setState(next)
    onChange?.(next)
  }
  if (!questions.length) return null
  const q = questions[Math.min(state.index, questions.length - 1)]
  const short = q.choices.every(c => String(c).length <= 12)
  return <div className="w-full rounded-2xl border-2 border-sky-200 bg-sky-50 p-3" data-testid="widget-ask" data-answered={state.answered ? 'yes' : 'no'}>
    {state.answered
      ? <p className="text-center text-xl font-extrabold text-emerald-700">⭐ {questions.length > 1 ? `All ${questions.length} right!` : `Yes! ${questions[0].choices[questions[0].answer]}.`}</p>
      : <>
        <p className="mb-2 text-xl font-extrabold text-slate-800">{questions.length > 1 && <span className="mr-2 text-base text-slate-400">{state.index + 1}/{questions.length}</span>}{q.question}</p>
        <div className={`grid gap-2 ${short ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1'}`}>
          {q.choices.map((c, i) => {
            const wrong = state.wrong.includes(i)
            return <button key={`${state.index}-${i}`} type="button" data-ask-choice={i} onClick={() => choose(i)} style={{ touchAction: 'manipulation' }}
              className={`min-h-14 rounded-2xl border-4 px-3 text-xl font-extrabold transition active:translate-y-1 ${wrong ? 'border-slate-200 bg-slate-100 text-slate-400' : 'border-sky-200 bg-white text-slate-800 shadow-[0_4px_0_#BAE6FD]'} ${shake === i ? 'animate-shake' : ''}`}>{c}</button>
          })}
        </div>
        {state.index > 0 && state.lastRight && <p className="mt-2 text-base font-bold text-emerald-700">Yes! Next question.</p>}
      </>}
  </div>
}
