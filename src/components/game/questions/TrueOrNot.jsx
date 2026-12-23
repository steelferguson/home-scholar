import { useState } from 'react'
import { isRightCall, promptFor } from '../../../lib/practice'
import { smallBurst } from './helpers'
import { Prompt, Explain } from './shared'
import { feelAnswer } from '../../../lib/feedback'

// true-or-not: is this sentence true? Two answers, so a miss shows the
// answer and the reason right away.
export default function TrueOrNot({ question, onMiss, onDone }) {
  const [pick, setPick] = useState(null) // true | false once answered
  const answered = pick !== null
  const good = answered && isRightCall(question, pick)

  const choose = saysTrue => {
    if (answered) return
    setPick(saysTrue)
    if (isRightCall(question, saysTrue)) smallBurst()
    else { onMiss?.(); feelAnswer(false) }
  }

  const options = [
    { value: true, label: 'True', icon: '✅' },
    { value: false, label: 'Not true', icon: '❌' },
  ]
  return <div className="max-w-xl mx-auto">
    <Prompt>{promptFor(question)}</Prompt>
    <div className="rounded-3xl bg-amber-50 px-5 py-6 shadow-xl text-center">
      {question.picture && <p className="text-6xl mb-3" aria-hidden="true">{question.picture}</p>}
      <p className="text-3xl sm:text-4xl font-bold text-stone-900 leading-snug">{question.text}</p>
    </div>
    <div className="mt-6 grid grid-cols-2 gap-3">
      {options.map(option => {
        const isAnswer = answered && option.value === question.answer
        const isMiss = answered && option.value === pick && !good
        return <button key={String(option.value)} type="button" onClick={() => choose(option.value)} aria-disabled={answered}
          className={`rounded-3xl px-3 py-5 shadow-lg text-2xl sm:text-3xl font-black flex flex-col items-center gap-1 transition ${
            isAnswer ? 'bg-green-300 text-green-900 animate-pop' :
            isMiss ? 'bg-red-200 text-indigo-900 animate-shake' :
            answered ? 'bg-white/50 text-indigo-900/60' : 'bg-white text-indigo-900 hover:scale-105 active:scale-95'}`}>
          <span className="text-4xl" aria-hidden="true">{option.icon}</span>{option.label}
        </button>
      })}
    </div>
    {answered && <Explain good={good} answer={good ? null : (question.answer ? 'It is true.' : 'It is not true.')}
      why={question.why} onNext={() => onDone(good)} />}
  </div>
}

