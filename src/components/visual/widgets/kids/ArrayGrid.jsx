import { useEffect, useRef, useState } from 'react'
import { initArray, changeRows, changeCols, rotate, total, skipLabels, sentence } from './arrayGrid'
import { KID_COLORS } from './tap'
import { Item, KidButton, Sentence, Stepper, WidgetBox } from './ui'

const CELL = 44
const TURN_MS = 550

// Rows and columns of dots. Big steppers change the size, Turn it spins the
// array a quarter turn so 3 x 4 becomes 4 x 3 with the same dots.
// Skip-count labels at the end of each row count by the row size.
export default function ArrayGrid({ rows = 3, cols = 4, min = 1, max = 10, editable = true, rotatable = true, skipCount = true, shape = 'circle', showSentence = true, onState }) {
  const [state, setState] = useState(() => initArray({ rows, cols, min, max }))
  const [turning, setTurning] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const update = next => { setState(next); onState?.(next) }
  const turn = () => {
    if (turning) return
    setTurning(true)
    timer.current = setTimeout(() => { setTurning(false); update(rotate(state)) }, TURN_MS)
  }
  const w = state.cols * CELL, h = state.rows * CELL
  const labels = skipLabels(state)
  return <WidgetBox>
    <div className="flex items-stretch justify-center gap-2" data-testid="array-grid" data-rows={state.rows} data-cols={state.cols}>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto" style={{
        width: `min(${Math.min(w * 1.15, 440)}px, ${skipCount ? 72 : 90}vw)`,
        transform: turning ? 'rotate(90deg)' : 'none',
        transition: turning ? `transform ${TURN_MS - 50}ms ease-in-out` : 'none',
      }}>
        {Array.from({ length: state.rows }, (_, r) => <g key={r}>
          <rect x={2} y={r * CELL + 3} width={w - 4} height={CELL - 6} rx={CELL / 2 - 3} fill={r % 2 ? '#F0F9FF' : '#E0F2FE'} />
          {Array.from({ length: state.cols }, (_, c) => <Item key={c} shape={shape} x={c * CELL + CELL / 2} y={r * CELL + CELL / 2} r={16} color={KID_COLORS.b} />)}
        </g>)}
      </svg>
      {skipCount && <div className="flex flex-col justify-around" style={{ opacity: turning ? 0 : 1 }} aria-label="skip count">
        {labels.map((n, i) => <span key={i} className="rounded-lg bg-amber-100 px-2 text-lg font-black tabular-nums text-amber-900">{n}</span>)}
      </div>}
    </div>
    {editable && <div className="flex flex-wrap justify-center gap-6">
      <Stepper label="rows" value={state.rows} min={min} max={max} onChange={d => update(changeRows(state, d, { min, max }))} />
      <Stepper label="in each row" value={state.cols} min={min} max={max} onChange={d => update(changeCols(state, d, { min, max }))} />
    </div>}
    {rotatable && <KidButton tone="go" disabled={turning} onClick={turn}>↻ Turn it</KidButton>}
    {showSentence && <Sentence testId="array-sentence">{sentence(state)}</Sentence>}
    <span className="sr-only">{total(state)} in all</span>
  </WidgetBox>
}
