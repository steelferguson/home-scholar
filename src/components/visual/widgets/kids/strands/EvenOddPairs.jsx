import { useState } from 'react'
import { initPairs, pairOne, pairAll, setCount, allPaired, verdict, isEven, maxPairs } from './evenOdd'
import { KID_COLORS } from '../tap'
import { Item, KidButton, Sentence, Stepper, WidgetBox } from '../ui'

const PAIR_W = 34, ROW_H = 84, PER_ROW = 10

// Things stand in two rows, like partners. Each tap of Make a pair boxes up
// the next two; when every one has a partner the number is even, and a
// lonely one left over means odd.
export default function EvenOddPairs({ count = 8, editable = false, min = 1, max = 40, shape = 'circle', onState }) {
  const [state, setState] = useState(() => initPairs({ count }))
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.(next)
  }
  const n = state.count
  const columns = Math.ceil(n / 2) // a pair column, the last may hold the odd one
  const bands = Math.ceil(columns / PER_ROW)
  const perBand = Math.min(columns, PER_ROW)
  const W = perBand * PAIR_W + 8, H = bands * ROW_H + 4
  const done = allPaired(state)
  const odd = !isEven(n)
  return <WidgetBox>
    {editable && <Stepper label="how many" value={n} min={min} max={max} onChange={d => update(setCount(state, d, { min, max }))} />}
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" style={{ maxWidth: Math.max(220, W * 1.4) }} data-testid="even-odd" data-count={n} data-pairs={state.pairs}>
      {Array.from({ length: columns }, (_, c) => {
        const band = Math.floor(c / PER_ROW), col = c % PER_ROW
        const x = 4 + col * PAIR_W + PAIR_W / 2, y0 = 2 + band * ROW_H
        const paired = c < state.pairs
        const lonely = done && odd && c === columns - 1
        const size = c * 2 + 1 < n ? 2 : 1
        return <g key={c} data-pair={c} data-paired={paired ? 'yes' : 'no'}>
          {paired && <rect x={x - PAIR_W / 2 + 2} y={y0 + 2} width={PAIR_W - 4} height={ROW_H - 6} rx={10} fill="#dcfce7" stroke="#16a34a" strokeWidth={2.5} />}
          {lonely && <rect x={x - PAIR_W / 2 + 2} y={y0 + 2} width={PAIR_W - 4} height={ROW_H / 2} rx={10} fill="#fef9c3" stroke="#ca8a04" strokeWidth={3} strokeDasharray="5 4" />}
          <Item shape={shape} x={x} y={y0 + 21} r={13} color={paired ? KID_COLORS.new : KID_COLORS.b} />
          {size === 2 && <Item shape={shape} x={x} y={y0 + 57} r={13} color={paired ? KID_COLORS.new : KID_COLORS.b} />}
        </g>
      })}
    </svg>
    {!done && <div className="flex flex-wrap justify-center gap-3">
      <KidButton tone="go" onClick={() => update(pairOne(state))}>Make a pair</KidButton>
      {state.pairs >= 2 && <KidButton onClick={() => update(pairAll(state))}>Pair them all</KidButton>}
    </div>}
    <div aria-live="polite" className="min-h-14 text-center">
      {done ? <Sentence tone="win" testId="even-odd-verdict">{verdict(state)}</Sentence>
        : <p className="text-lg font-bold text-slate-500">{state.pairs} of {maxPairs(state)} pairs</p>}
    </div>
  </WidgetBox>
}
