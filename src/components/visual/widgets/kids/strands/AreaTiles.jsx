import { useState } from 'react'
import { initTiles, tapCell, fillRow, tileNumber, count, area, isFull, rowCounts, repeatedAddition } from './areaTiles'
import { tapProps } from '../tap'
import { KidButton, Sentence, WidgetBox } from '../ui'

const CELL = 56

// A rectangle to cover with square tiles. Tap a square to lay a tile (each
// tile shows its count), or Fill a row. When it is covered, rows of the same
// size show as repeated addition: 4 + 4 + 4 = 12.
export default function AreaTiles({ rows = 3, cols = 4, mode = 'tap', rowButton = true, showCount = true, showRows = true, onState }) {
  const [state, setState] = useState(() => initTiles({ rows, cols, filled: mode === 'show' }))
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.(next)
  }
  const w = state.cols * CELL, h = state.rows * CELL
  const full = isFull(state)
  const nextRow = rowCounts(state).findIndex(n => n < state.cols)
  return <WidgetBox>
    <div className="flex items-stretch gap-2">
      <svg viewBox={`-4 -4 ${w + 8} ${h + 8}`} style={{ width: `min(${w * 1.1 + 8}px, ${showRows ? 74 : 88}vw)` }} className="h-auto" data-testid="area-tiles" data-count={count(state)}>
        <rect x={0} y={0} width={w} height={h} fill="#fff" stroke="#134e4a" strokeWidth={4} />
        {Array.from({ length: state.rows * state.cols }, (_, i) => {
          const r = Math.floor(i / state.cols), c = i % state.cols
          const n = tileNumber(state, i)
          const x = c * CELL, y = r * CELL
          return <g key={i} data-cell={i} data-tiled={n ? 'yes' : 'no'} {...(mode === 'tap' ? tapProps(() => update(tapCell(state, i)), { label: n ? `lift tile ${n}` : `lay a tile on row ${r + 1}, square ${c + 1}` }) : {})}>
            <rect x={x + 1} y={y + 1} width={CELL - 2} height={CELL - 2} fill="transparent" stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="4 4" />
            {n > 0 && <g>
              <rect x={x + 3} y={y + 3} width={CELL - 6} height={CELL - 6} rx={6} fill={r % 2 ? '#7dd3fc' : '#fdba74'} stroke={r % 2 ? '#0369a1' : '#c2410c'} strokeWidth={2.5} />
              <text x={x + CELL / 2} y={y + CELL / 2} textAnchor="middle" dominantBaseline="central" fontSize={20} fontWeight={900} fill="#1e293b">{n}</text>
            </g>}
          </g>
        })}
      </svg>
      {showRows && full && <div className="flex flex-col justify-around" aria-label="tiles in each row">
        {rowCounts(state).map((n, i) => <span key={i} className="rounded-lg bg-amber-100 px-2 text-lg font-black tabular-nums text-amber-900">{n}</span>)}
      </div>}
    </div>
    {mode === 'tap' && rowButton && !full && <KidButton tone="go" onClick={() => update(fillRow(state, nextRow))}>Fill a row</KidButton>}
    {showCount && <Sentence tone={full ? 'win' : 'plain'} testId="area-count">{full
      ? `${area(state)} square units`
      : `${count(state)} square${count(state) === 1 ? '' : 's'}`}</Sentence>}
    {showRows && full && <p className="text-center text-2xl font-extrabold tabular-nums text-slate-700" data-testid="area-rows">{state.rows} row{state.rows === 1 ? '' : 's'} of {state.cols}: {repeatedAddition(state)}</p>}
  </WidgetBox>
}
