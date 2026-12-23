import { useState } from 'react'
import { isRightBin, promptFor } from '../../../lib/grammar'
import { smallBurst, useShake } from './helpers'
import { Prompt, Explain, Hint } from './shared'
import { feelAnswer } from '../../../lib/feedback'

const BIN_COLORS = ['bg-sky-100 border-sky-400', 'bg-orange-100 border-orange-400', 'bg-lime-100 border-lime-500']

// sort-words: one word card at a time; tap the bin it belongs in.
export default function SortWords({ question, onMiss, onDone }) {
  const [order] = useState(() => shuffle(question.items))
  const [placed, setPlaced] = useState([]) // words sorted so far
  const [mistakes, setMistakes] = useState(0)
  const [hint, setHint] = useState(null)
  const [shaking, shake] = useShake()
  const current = order[placed.length]
  const finished = !current

  const drop = bin => {
    if (!current) return
    if (isRightBin(question, current.word, bin)) {
      const next = [...placed, current.word]
      setPlaced(next); setHint(null)
      if (next.length === order.length) smallBurst()
    } else {
      shake(bin)
      feelAnswer(false)
      setMistakes(n => n + 1); onMiss?.()
      setHint(`Not "${bin}". Try another box.`)
    }
  }

  const bins = question.bins || []
  return <div className="max-w-xl mx-auto">
    <Prompt>{promptFor(question)}</Prompt>

    <div className="flex justify-center mb-6 min-h-24">
      {current
        ? <div key={current.word} className="rounded-3xl bg-white px-10 py-5 text-4xl sm:text-5xl font-black text-indigo-900 shadow-xl animate-bounce-in" aria-live="polite">{current.word}</div>
        : <div className="text-white text-3xl font-black self-center">All sorted! ✨</div>}
    </div>

    <div className={`grid gap-3 ${bins.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {bins.map((bin, i) => {
        const words = order.filter(item => item.bin === bin && placed.includes(item.word))
        return <button key={bin} type="button" onClick={() => drop(bin)} aria-disabled={finished}
          className={`rounded-3xl border-4 p-3 min-h-40 flex flex-col items-center gap-2 shadow-lg transition text-left ${BIN_COLORS[i % 3]} ${
            shaking === bin ? 'animate-shake' : finished ? '' : 'active:scale-95 hover:scale-[1.02]'}`}>
          <span className={`${bins.length === 3 ? 'text-lg' : 'text-xl'} sm:text-2xl font-black text-stone-800 text-center leading-tight`}>{bin}</span>
          <span className="flex flex-wrap justify-center gap-1.5">
            {words.map(item => <span key={item.word} className="rounded-xl bg-white px-2.5 py-1 text-lg font-bold text-stone-800 shadow-sm animate-pop">{item.word}</span>)}
          </span>
        </button>
      })}
    </div>

    {!finished && <Hint>{hint}</Hint>}
    {finished && <Explain good why={question.why || (mistakes === 0 ? 'Every word is in the right box.' : 'Every word is in the right box now.')} onNext={() => onDone(mistakes === 0)} />}
  </div>
}

function shuffle(arr) {
  const a = [...(arr || [])]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
