import { useState } from 'react'
import { initCounters, toggleCross, crossedCount, left, matchNext, allMatched, gap } from './counters'
import { tapProps, KID_COLORS } from './tap'
import { Item, KidButton, Sentence, WidgetBox } from './ui'

const CELL = 56

// Two ways to use counters.
// take-away: tap counters to cross them out; the sentence counts what is left.
// compare: two rows (bars made of squares). Tap Match to pair them up one at
// a time; the extra squares in the longer row light up as the difference.
export default function Counters(props) {
  return props.mode === 'compare' ? <Compare {...props} /> : <TakeAway {...props} />
}

function TakeAway({ total = 10, shape = 'circle', perRow = 5, showSentence = true, onState }) {
  const [state, setState] = useState(() => initCounters({ total }))
  const update = next => { setState(next); onState?.(next) }
  const cols = Math.min(perRow, total)
  const rows = Math.ceil(total / cols)
  const gone = crossedCount(state)
  return <WidgetBox>
    <svg viewBox={`0 0 ${cols * CELL + 8} ${rows * CELL + 8}`} className="w-full" style={{ maxWidth: cols * 76 }} data-testid="counters">
      {state.crossed.map((crossed, i) => {
        const x = 4 + (i % cols) * CELL + CELL / 2, y = 4 + Math.floor(i / cols) * CELL + CELL / 2
        return <g key={i} data-counter={i} data-crossed={crossed ? 'yes' : 'no'} {...tapProps(() => update(toggleCross(state, i)), { label: crossed ? `put back counter ${i + 1}` : `take away counter ${i + 1}` })}>
          <rect x={x - CELL / 2} y={y - CELL / 2} width={CELL} height={CELL} fill="transparent" />
          <Item shape={shape} x={x} y={y} r={22} color={KID_COLORS.a} crossed={crossed} />
        </g>
      })}
    </svg>
    {showSentence && <Sentence testId="counters-sentence">{gone ? `${total} - ${gone} = ${left(state)}` : `${total}`}</Sentence>}
  </WidgetBox>
}

function Compare({ top = 8, bottom = 5, topLabel = '', bottomLabel = '', showSentence = true, onState }) {
  const [state, setState] = useState(() => initCounters({ mode: 'compare' }))
  const done = allMatched(state, top, bottom)
  const match = () => {
    const next = matchNext(state, top, bottom)
    setState(next)
    onState?.({ ...next, top, bottom })
  }
  const longest = Math.max(top, bottom, 1)
  const labelW = topLabel || bottomLabel ? 70 : 0
  const unit = 34
  const width = labelW + longest * unit + 12
  const rowY = [16, 92]
  const diff = gap(top, bottom)
  const big = Math.max(top, bottom), small = Math.min(top, bottom)
  const row = (n, r, color, label) => <g>
    {label && <text x={labelW - 10} y={rowY[r] + 30} textAnchor="end" fontSize={18} fontWeight={800} fill="#334155">{label}</text>}
    {Array.from({ length: n }, (_, i) => {
      const extra = done && i >= small
      return <rect key={i} data-row={r} data-extra={extra ? 'yes' : 'no'} x={labelW + i * unit + 2} y={rowY[r]} width={unit - 4} height={44} rx={6}
        fill={extra ? '#FDE047' : color.fill} stroke={extra ? '#CA8A04' : color.stroke} strokeWidth={extra ? 4 : 2} />
    })}
  </g>
  return <WidgetBox>
    <svg viewBox={`0 0 ${width} ${done && diff ? 190 : 150}`} className="w-full" style={{ maxWidth: Math.max(320, width * 1.2) }} data-testid="compare">
      {row(top, 0, KID_COLORS.b, topLabel)}
      {row(bottom, 1, KID_COLORS.a, bottomLabel)}
      {Array.from({ length: state.matched }, (_, i) => <line key={i} x1={labelW + i * unit + unit / 2} x2={labelW + i * unit + unit / 2} y1={rowY[0] + 44} y2={rowY[1]} stroke="#334155" strokeWidth={3} strokeLinecap="round" />)}
      {done && diff > 0 && <g data-testid="gap">
        <path d={`M${labelW + small * unit + 2} 160 v8 H${labelW + big * unit - 2} v-8`} fill="none" stroke="#CA8A04" strokeWidth={3} />
        <text x={labelW + (small + big) * unit / 2} y={186} textAnchor="middle" fontSize={18} fontWeight={900} fill="#854D0E">{diff} more</text>
      </g>}
    </svg>
    {!done && <KidButton tone="go" onClick={match}>Match one pair</KidButton>}
    {showSentence && done && <Sentence tone="win" testId="compare-sentence">{`${big} - ${small} = ${diff}`}</Sentence>}
  </WidgetBox>
}
