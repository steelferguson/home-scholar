import { useState } from 'react'
import { initTenFrame, tapCell, counts, sentence } from './tenFrame'
import { tapProps, KID_COLORS } from './tap'
import { Item, KidButton, Sentence, WidgetBox } from './ui'

const CELL = 64
const PAD = 8

// One or two ten frames. Tap an empty square to put a counter there, tap a
// counter to take it off. Counters placed by the lesson stay put.
export default function TenFrame({ frames, start, fixed = true, add, showSentence = true, showTotal = true, onState }) {
  const [state, setState] = useState(() => initTenFrame({ frames, start, fixed }))
  const defaultColor = add === 'a' || add === 'b' ? add : (start?.a ? 'b' : 'a')
  const [color, setColor] = useState(defaultColor)
  const editable = add !== 'none'
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.(next)
  }
  const n = state.cells.length / 10
  const frameH = 2 * CELL + PAD * 2
  const width = 5 * CELL + PAD * 2
  const height = n * frameH + (n - 1) * 16
  const c = counts(state)
  const said = showSentence ? sentence(state) : null

  return <WidgetBox>
    {editable && add === 'both' && <div className="flex gap-3" role="radiogroup" aria-label="Counter color">
      {['a', 'b'].map(k => <KidButton key={k} role="radio" aria-checked={color === k} tone={color === k ? 'picked' : 'calm'} onClick={() => setColor(k)} className="flex items-center gap-2">
        <svg width="28" height="28" viewBox="-14 -14 28 28" aria-hidden="true"><Item r={13} color={KID_COLORS[k]} /></svg>{KID_COLORS[k].name}
      </KidButton>)}
    </div>}
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full wide:max-h-[44vh]" style={{ maxWidth: 440 }} data-testid="ten-frame">
      {Array.from({ length: n }, (_, f) => <g key={f} transform={`translate(0 ${f * (frameH + 16)})`}>
        <rect x={1} y={1} width={width - 2} height={frameH - 2} rx={14} fill="#FEF3C7" stroke="#92400E" strokeWidth={3} />
        {Array.from({ length: 10 }, (_, k) => {
          const i = f * 10 + k
          const x = PAD + (k % 5) * CELL, y = PAD + Math.floor(k / 5) * CELL
          const cell = state.cells[i]
          const locked = !editable || state.fixed[i]
          return <g key={i} data-cell={i} data-filled={cell ?? ''} {...tapProps(() => update(tapCell(state, i, color)), { label: cell ? `counter ${i + 1}` : `empty square ${i + 1}`, disabled: locked })}>
            <rect x={x + 3} y={y + 3} width={CELL - 6} height={CELL - 6} rx={8} fill="#FFFFFF" stroke="#D6A35C" strokeWidth={2} />
            {cell && <Item x={x + CELL / 2} y={y + CELL / 2} r={24} color={KID_COLORS[cell]} />}
          </g>
        })}
      </g>)}
    </svg>
    {said
      ? <Sentence testId="ten-frame-sentence">{said}</Sentence>
      : showTotal && <Sentence testId="ten-frame-sentence">{c.total}</Sentence>}
  </WidgetBox>
}
