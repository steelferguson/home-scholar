import { useState } from 'react'
import { isNextInOrder, promptFor } from '../../../lib/practice'
import { smallBurst, useShake } from './helpers'
import { Prompt, Explain, Hint, CardFace } from './shared'
import { feelAnswer } from '../../../lib/feedback'

// put-in-order: the cards are mixed up; tap them in order, first to last.
// A wrong tap shakes and counts as a miss; the card stays to try again.
export default function PutInOrder({ question, onMiss, onDone }) {
  const items = question.items || []
  const [order] = useState(() => mixed(items.length))
  const [placed, setPlaced] = useState(0)
  const [mistakes, setMistakes] = useState(0)
  const [shaking, shake] = useShake()
  const finished = placed >= items.length

  const tap = index => {
    if (finished || index < placed) return
    if (isNextInOrder(placed, index)) {
      const next = placed + 1
      setPlaced(next)
      if (next === items.length) smallBurst()
    } else { shake(index); setMistakes(n => n + 1); onMiss?.(); feelAnswer(false) }
  }

  return <div className="max-w-xl mx-auto">
    <Prompt>{promptFor(question)}</Prompt>
    <ol className="mb-5 grid gap-2" aria-label="Your order">
      {items.map((item, i) => <li key={i} className={`flex items-center gap-3 rounded-2xl px-3 py-2 min-h-14 ${i < placed ? 'bg-green-200 text-green-900 animate-pop' : 'bg-white/25 text-white/70'}`}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-lg font-black text-indigo-800">{i + 1}</span>
        {i < placed ? <span className="flex items-center gap-2"><CardFace card={item} small /></span> : <span className="text-lg font-bold">?</span>}
      </li>)}
    </ol>
    {!finished && <div className="grid grid-cols-2 gap-3">
      {order.filter(index => index >= placed).map(index => <button key={index} type="button" onClick={() => tap(index)}
        className={`rounded-3xl px-3 py-3 shadow-lg flex flex-col items-center gap-1 text-center transition ${
          shaking === index ? 'bg-red-200 text-indigo-900 animate-shake' : 'bg-white text-indigo-900 hover:scale-105 active:scale-95'}`}>
        <CardFace card={items[index]} small />
      </button>)}
    </div>}
    {!finished && <Hint>{mistakes ? 'Not yet. What comes next?' : null}</Hint>}
    {finished && <Explain good={mistakes === 0} why={question.why} onNext={() => onDone(mistakes === 0)} />}
  </div>
}

// A shuffled list of indexes 0..n-1 that is never already in order.
function mixed(n) {
  const a = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return n > 1 && a.every((v, i) => v === i) ? [...a.slice(1), a[0]] : a
}
