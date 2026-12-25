import { useState } from 'react'
import { isPair, promptFor } from '../../../lib/practice'
import { smallBurst, useShake } from './helpers'
import { Prompt, Explain, Hint, CardFace } from './shared'
import { feelAnswer } from '../../../lib/feedback'

// match-up: words on the left, meanings or pictures on the right (mixed up).
// Tap a word, then its partner. A wrong partner shakes and counts as a miss.
export default function MatchUp({ question, onMiss, onDone }) {
  const pairs = question.pairs || []
  const [rightOrder] = useState(() => shuffle(pairs.map((_, i) => i)))
  const [selected, setSelected] = useState(null)
  const [matched, setMatched] = useState([])
  const [mistakes, setMistakes] = useState(0)
  const [shaking, shake] = useShake()
  const finished = pairs.length > 0 && matched.length === pairs.length

  const pickRight = index => {
    if (finished || matched.includes(index)) return
    if (selected === null) { shake(`r${index}`); return }
    if (isPair(selected, index)) {
      const next = [...matched, index]
      setMatched(next); setSelected(null)
      if (next.length === pairs.length) smallBurst()
    } else { shake(`r${index}`); setMistakes(n => n + 1); onMiss?.(); feelAnswer(false) }
  }

  return <div className="max-w-xl mx-auto">
    <Prompt>{promptFor(question)}</Prompt>
    <div className="grid grid-cols-2 gap-3">
      <div className="grid gap-3 content-start">
        {pairs.map((pair, i) => {
          const done = matched.includes(i)
          return <button key={i} type="button" onClick={() => { if (!done) setSelected(i) }} aria-pressed={selected === i} aria-disabled={done}
            className={`rounded-2xl px-2 py-3 min-h-16 shadow flex items-center justify-center gap-2 text-center transition ${
              done ? 'bg-green-300 text-green-900' : selected === i ? 'bg-indigo-700 text-white scale-105 ring-4 ring-yellow-300' : 'bg-white text-indigo-900 hover:scale-105'}`}>
            <CardFace card={pair.left} small />
          </button>
        })}
      </div>
      <div className="grid gap-3 content-start">
        {rightOrder.map(index => {
          const done = matched.includes(index)
          return <button key={index} type="button" onClick={() => pickRight(index)} aria-disabled={done}
            className={`rounded-2xl px-2 py-3 min-h-16 shadow flex items-center justify-center gap-2 text-center transition ${
              done ? 'bg-green-300 text-green-900' : shaking === `r${index}` ? 'bg-red-200 text-indigo-900 animate-shake' : 'bg-amber-50 text-stone-900 hover:scale-105'}`}>
            <CardFace card={pairs[index].right} small />
          </button>
        })}
      </div>
    </div>
    {!finished && <Hint>{selected === null ? 'Tap a card on the left first.' : mistakes ? 'Not a match. Try another one.' : null}</Hint>}
    {finished && <Explain good={mistakes === 0} why={question.why || (mistakes === 0 ? 'Every pair matches.' : 'Every pair matches now.')} onNext={() => onDone(mistakes === 0)} />}
  </div>
}

function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
