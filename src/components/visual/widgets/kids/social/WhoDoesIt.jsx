import { useState } from 'react'
import { resolve, rightOrder, initMatch, pickLeft, pickRight } from './whoDoesIt'
import { WidgetBox } from '../ui'
import { speakEnglish } from '../../../../../lib/speech'

const PAIR_COLORS = ['bg-amber-100 border-amber-400', 'bg-sky-100 border-sky-400', 'bg-violet-100 border-violet-400', 'bg-emerald-100 border-emerald-400', 'bg-rose-100 border-rose-400', 'bg-lime-100 border-lime-400']

// Match each person on the left to what goes with them on the right: tap
// one on each side. Presets: leaders (mayor, governor, president) and
// helpers (community helpers and what they do), or any pairs.
export default function WhoDoesIt({ set, pairs: customPairs, leftTitle: lt, rightTitle: rt, nest = false, onState }) {
  const { pairs, leftTitle, rightTitle } = resolve({ set, pairs: customPairs, leftTitle: lt, rightTitle: rt })
  const order = rightOrder(pairs)
  const [state, setState] = useState(() => initMatch(pairs.length))
  const [flash, setFlash] = useState(0)
  const done = state.matched.length >= pairs.length

  const update = next => {
    if (next === state) return
    setState(next)
    setFlash(f => f + 1)
    onState?.(next)
    if (next.last?.ok) speakEnglish(`${pairs[next.last.left].left.label}: ${pairs[next.last.left].right.label}`)
    else if (next.last) speakEnglish('Not a match. Try again!')
  }
  const tapL = i => { update(pickLeft(state, i)); if (state.right === null) speakEnglish(pairs[i].left.label) }
  const tapR = j => { update(pickRight(state, j)); if (state.left === null) speakEnglish(pairs[j].right.label) }

  const card = (side, idx, item) => {
    const matchedAt = state.matched.indexOf(idx)
    const picked = (side === 'left' ? state.left : state.right) === idx
    const wrong = state.last && !state.last.ok && state.last[side] === idx
    const look = matchedAt >= 0 ? `${PAIR_COLORS[matchedAt % PAIR_COLORS.length]} text-slate-800` : picked ? 'border-sky-500 bg-sky-50 text-sky-900 shadow-[0_4px_0_#0369A1]' : 'border-slate-200 bg-white text-slate-800 shadow-[0_4px_0_#CBD5E1]'
    const small = item.label.length > 10
    return <button key={`${side}${idx}-${wrong ? flash : 0}`} type="button" data-side={side} data-pair={idx} aria-disabled={matchedAt >= 0}
      onClick={() => { if (matchedAt < 0) (side === 'left' ? tapL(idx) : tapR(idx)) }} style={{ touchAction: 'manipulation' }}
      className={`relative flex min-h-16 w-full items-center gap-1.5 rounded-2xl border-4 px-2 py-1 text-left font-extrabold leading-tight transition ${small ? 'text-base' : 'text-lg'} ${matchedAt >= 0 ? '' : 'active:translate-y-1'} ${look} ${wrong ? 'animate-shake' : ''}`}>
      {item.emoji && <span className="shrink-0 text-2xl" aria-hidden="true">{item.emoji}</span>}
      <span className="min-w-0 flex-1 break-words">{item.label}</span>
      {matchedAt >= 0 && <span className="absolute -right-1.5 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-sm font-black text-white" aria-label="matched">✓</span>}
    </button>
  }

  return <WidgetBox>
    <div className="grid w-full grid-cols-2 gap-2" data-testid="who-does-it">
      <p className="text-center text-base font-black uppercase tracking-wider text-slate-500">{leftTitle}</p>
      <p className="text-center text-base font-black uppercase tracking-wider text-slate-500">{rightTitle}</p>
      <div className="flex flex-col gap-2">{pairs.map((p, i) => card('left', i, p.left))}</div>
      <div className="flex flex-col gap-2">{order.map(j => card('right', j, pairs[j].right))}</div>
    </div>
    <p aria-live="polite" className="min-h-8 text-center text-xl font-bold">
      {done ? <span className="text-emerald-700">⭐ All matched!</span>
        : state.last && !state.last.ok ? <span className="text-amber-700">Not a match. Try again!</span>
          : <span className="text-slate-500">Tap one on each side.</span>}
    </p>
    {nest && done && <div className="w-full max-w-sm animate-bounce-in rounded-3xl border-4 border-sky-400 bg-sky-50 p-3 text-center" data-testid="nest">
      <p className="text-lg font-black text-sky-900">🇺🇸 Country: the United States</p>
      <div className="mt-2 rounded-2xl border-4 border-orange-400 bg-orange-50 p-3">
        <p className="text-lg font-black text-orange-900">⭐ State: Texas</p>
        <div className="mt-2 rounded-xl border-4 border-emerald-400 bg-emerald-50 p-2">
          <p className="text-lg font-black text-emerald-900">🏘️ Your city or town</p>
        </div>
      </div>
    </div>}
  </WidgetBox>
}
