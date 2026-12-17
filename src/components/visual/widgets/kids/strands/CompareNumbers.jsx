import { useState } from 'react'
import { initCompare, pick, answerFor, firstDifferentPlace, placesFor, SYMBOL_WORDS } from './compareNumbers'
import { fmt, placeDigits } from '../../../../../lib/mathgen/item.js'
import { BlocksPicture } from './PlaceValueChart'
import { Sentence, WidgetBox } from '../ui'

const PLACE_TEXT = { thousands: 'text-violet-800', hundreds: 'text-sky-800', tens: 'text-emerald-800', ones: 'text-amber-800' }

// One number with each digit colored by its place, and a ring on the place
// that decides the comparison.
function Digits({ n, places, mark }) {
  const d = placeDigits(n)
  const shown = places.filter((p, i) => d[p] > 0 || i === places.length - 1 || places.slice(0, i).some(q => d[q] > 0))
  return <span className="inline-flex tabular-nums">
    {shown.map(p => <span key={p} data-mark={p === mark ? 'yes' : 'no'}
      className={`${PLACE_TEXT[p]} rounded-lg px-0.5 ${p === mark ? 'bg-yellow-200 ring-4 ring-yellow-400' : ''}`}>
      {d[p]}{p === 'thousands' && <span className="text-slate-400">,</span>}
    </span>)}
  </span>
}

// The symbol drawn open toward the bigger number (a plain wedge, no animal).
function SymbolArt({ symbol, size = 56 }) {
  const s = size
  if (symbol === '=') return <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true"><g stroke="#0f172a" strokeWidth="5" strokeLinecap="round"><line x1="6" y1="14" x2="34" y2="14" /><line x1="6" y1="26" x2="34" y2="26" /></g></svg>
  if (symbol === '?') return <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true"><rect x="3" y="3" width="34" height="34" rx="8" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="3" strokeDasharray="5 4" /><text x="20" y="21" textAnchor="middle" dominantBaseline="central" fontSize="24" fontWeight="900" fill="#64748b">?</text></svg>
  const open = symbol === '<' ? 'right' : 'left'
  const pts = open === 'right' ? '34,6 8,20 34,34' : '6,6 32,20 6,34'
  return <svg viewBox="0 0 40 40" width={s} height={s} aria-hidden="true">
    <polyline points={pts} fill="none" stroke="#0f172a" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}

// Two numbers. He taps <, = or >. A wrong tap wiggles and lights up the first
// place (from the left) where the digits differ; that place decides it.
export default function CompareNumbers({ a = 0, b = 0, showBlocks = true, highlight = 'after', onState }) {
  const [state, setState] = useState(initCompare)
  const [shake, setShake] = useState(null)
  const answer = answerFor(a, b)
  const places = placesFor(a, b)
  const decides = firstDifferentPlace(a, b)
  const reveal = highlight === 'always' || state.solved || state.wrong.length > 0
  const mark = reveal ? decides : null
  const choose = symbol => {
    const next = pick(state, symbol, { a, b })
    if (next === state) return
    setState(next)
    setShake(next.solved ? null : symbol)
    onState?.(next)
  }
  const blocks = showBlocks && Math.max(a, b) < 1000
  return <WidgetBox>
    <div className="flex items-center justify-center gap-2 text-5xl font-black sm:gap-4 sm:text-6xl" data-testid="compare-numbers" data-solved={state.solved ? 'yes' : 'no'}>
      <Digits n={a} places={places} mark={mark} />
      <SymbolArt symbol={state.solved ? answer : '?'} />
      <Digits n={b} places={places} mark={mark} />
    </div>
    <div className="grid w-full grid-cols-3 gap-2 sm:gap-3" role="group" aria-label="Pick a symbol">
      {['<', '=', '>'].map(sym => {
        const wrong = state.wrong.includes(sym)
        const right = state.solved && sym === answer
        return <button key={sym} type="button" data-symbol={sym} onClick={() => choose(sym)} disabled={state.solved && !right}
          aria-label={SYMBOL_WORDS[sym]} style={{ touchAction: 'manipulation' }}
          className={`flex min-h-20 flex-col items-center justify-center rounded-2xl border-4 px-1 py-1 transition active:translate-y-1
            ${right ? 'border-emerald-500 bg-emerald-100' : wrong ? 'border-slate-200 bg-slate-100 opacity-50' : 'border-sky-200 bg-white shadow-[0_4px_0_#BAE6FD]'}
            ${shake === sym ? 'animate-shake' : ''}`}>
          <SymbolArt symbol={sym} size={40} />
          <span className="text-sm font-bold leading-tight text-slate-600">{SYMBOL_WORDS[sym]}</span>
        </button>
      })}
    </div>
    <div aria-live="polite" className="min-h-8 text-center text-lg font-bold">
      {state.solved && <Sentence tone="win" testId="compare-sentence">{`${fmt(a)} ${answer} ${fmt(b)}`}</Sentence>}
      {state.solved && answer !== '=' && <p className="mt-1 text-emerald-800">The open side faces the bigger number.</p>}
      {!state.solved && state.wrong.length > 0 && decides && <p className="text-amber-800">Look at the {decides} place first.</p>}
    </div>
    {blocks && <div className="grid w-full gap-2 sm:grid-cols-2">
      {[a, b].map((n, i) => <div key={i} className="flex flex-col items-center gap-1 rounded-2xl bg-slate-50 p-2">
        <span className="text-xl font-black tabular-nums text-slate-700">{fmt(n)}</span>
        <BlocksPicture n={n} />
      </div>)}
    </div>}
  </WidgetBox>
}
