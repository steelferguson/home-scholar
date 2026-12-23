import { useState } from 'react'
import { isRightSentenceCall, promptFor } from '../../../lib/grammar'
import { smallBurst } from './helpers'
import { Prompt, Explain } from './shared'
import { feelAnswer } from '../../../lib/feedback'

// sentence-or-not: is this a complete sentence? With two answers a second
// try is a giveaway, so a miss shows the answer and the reason right away.
export default function SentenceOrNot({ question, onMiss, onDone }) {
  const [pick, setPick] = useState(null) // true | false once answered
  const answered = pick !== null
  const good = answered && isRightSentenceCall(question, pick)

  const choose = saysYes => {
    if (answered) return
    setPick(saysYes)
    if (isRightSentenceCall(question, saysYes)) smallBurst()
    else { onMiss?.(); feelAnswer(false) }
  }

  const options = [
    { value: true, label: 'Yes, it is', icon: '✅' },
    { value: false, label: 'No, not yet', icon: '🧩' },
  ]
  return <div className="max-w-xl mx-auto">
    <Prompt>{promptFor(question)}</Prompt>
    <p className="rounded-3xl bg-amber-50 px-5 py-8 shadow-xl text-3xl sm:text-4xl font-bold text-stone-900 text-center leading-snug">{question.text}</p>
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
    {answered && <Explain good={good}
      answer={good ? null : (question.answer ? 'Yes, it is a complete sentence.' : 'No, it is not a complete sentence yet.')}
      why={question.why} onNext={() => onDone(good)} />}
  </div>
}
