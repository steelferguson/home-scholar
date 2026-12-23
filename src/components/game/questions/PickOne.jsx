import { useState } from 'react'
import { isRightPick, promptFor } from '../../../lib/practice'
import { smallBurst, useShake } from './helpers'
import { Prompt, Explain, Hint, Picture, CardFace } from './shared'
import { feelAnswer } from '../../../lib/feedback'

// pick-one: a question (with an optional picture) and two to four picture
// cards. A miss can be tried again, except with two cards, where a second
// try is a giveaway: then the answer and the reason show right away.
export default function PickOne({ question, onMiss, onDone }) {
  const [wrong, setWrong] = useState([])
  const [answered, setAnswered] = useState(false)
  const [shaking, shake] = useShake()
  const choices = question.choices || []
  const two = choices.length === 2
  const good = answered && wrong.length === 0

  const pick = i => {
    if (answered || wrong.includes(i)) return
    if (isRightPick(question, i)) { setAnswered(true); smallBurst() }
    else {
      setWrong(w => [...w, i]); onMiss?.(); shake(i); feelAnswer(false)
      if (two) setAnswered(true)
    }
  }

  return <div className="max-w-xl mx-auto">
    <Prompt>{promptFor(question)}</Prompt>
    <Picture emoji={question.picture} />
    <div className={`grid gap-3 ${choices.length === 3 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'}`}>
      {choices.map((choice, i) => {
        const isWrong = wrong.includes(i)
        const isRight = answered && i === question.answer
        return <button key={i} type="button" onClick={() => pick(i)} aria-disabled={answered || isWrong}
          className={`rounded-3xl px-3 py-4 shadow-lg transition ${choices.length === 3 ? 'flex sm:flex-col items-center gap-3 sm:gap-1 text-left sm:text-center' : 'flex flex-col items-center gap-1 text-center'} ${
            isRight ? 'bg-green-300 text-green-900 animate-pop' :
            shaking === i ? 'bg-red-200 text-indigo-900 animate-shake' :
            isWrong ? 'bg-white/40 text-indigo-900/50' :
            answered ? 'bg-white/60 text-indigo-900/60' : 'bg-white text-indigo-900 hover:scale-105 active:scale-95'}`}>
          <CardFace card={choice} />
        </button>
      })}
    </div>
    {!answered && <Hint>{wrong.length ? 'Not that one. Read the question again, then pick.' : null}</Hint>}
    {answered && <Explain good={good}
      answer={good ? null : [choices[question.answer]?.emoji, choices[question.answer]?.label].filter(Boolean).join(' ')}
      why={question.why} onNext={() => onDone(good)} />}
  </div>
}
