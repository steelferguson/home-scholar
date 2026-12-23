import { useState } from 'react'
import { splitBlank, isRightChoice, fillBlank, promptFor } from '../../../lib/grammar'
import { smallBurst, useShake } from './helpers'
import { Prompt, Explain, Hint } from './shared'
import { feelAnswer } from '../../../lib/feedback'

// choose-word: a sentence with one blank and two or three words to fill it.
export default function ChooseWord({ question, onMiss, onDone }) {
  const [wrong, setWrong] = useState([])
  const [answered, setAnswered] = useState(false)
  const [shaking, shake] = useShake()
  const [before, after] = splitBlank(question.sentence)

  const pick = i => {
    if (answered) return
    if (isRightChoice(question, i)) { setAnswered(true); smallBurst() }
    else { setWrong(w => [...w, i]); onMiss?.(); shake(i); feelAnswer(false) }
  }

  return <div className="max-w-xl mx-auto">
    <Prompt>{promptFor(question)}</Prompt>
    <p className="rounded-3xl bg-amber-50 px-5 py-6 shadow-xl text-3xl sm:text-4xl font-bold text-stone-900 text-center leading-relaxed">
      {before}
      <span className={`inline-block min-w-24 mx-1 px-3 rounded-xl border-b-4 ${answered ? 'bg-green-200 border-green-500 text-green-900 animate-pop' : 'bg-white border-indigo-400 text-transparent'}`}>
        {answered ? question.choices[question.answer] : '?'}
      </span>
      {after}
    </p>

    <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap justify-center gap-3">
      {question.choices.map((choice, i) => {
        const isWrong = wrong.includes(i)
        const isRight = answered && i === question.answer
        return <button key={choice} type="button" onClick={() => pick(i)} disabled={isWrong} aria-disabled={answered}
          className={`sm:min-w-36 rounded-3xl px-6 py-4 text-3xl font-black shadow-lg transition ${
            isRight ? 'bg-green-300 text-green-900' :
            shaking === i ? 'bg-red-200 text-indigo-900 animate-shake' :
            isWrong ? 'bg-white/40 text-indigo-900/50' :
            answered ? 'bg-white/60 text-indigo-900/60' : 'bg-white text-indigo-900 hover:scale-105 active:scale-95'}`}>
          {choice}
        </button>
      })}
    </div>

    {!answered && <Hint>{wrong.length ? 'Read the whole sentence with that word. Try another.' : null}</Hint>}
    {answered && <Explain good answer={fillBlank(question, question.answer)} why={question.why} onNext={() => onDone(wrong.length === 0)} />}
  </div>
}
