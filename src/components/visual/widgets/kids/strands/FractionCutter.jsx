import { useState } from 'react'
import { initCutter, cut, tapPart, describe, shadedCount, fractionWords, initSort, sortItem, partsOf, unitName, CUTS } from './fractionCutter'
import { tapProps } from '../tap'
import { KidButton, Sentence, WidgetBox } from '../ui'

// Same colors as the practice fractions (displays/Fraction).
const FILL = '#f97316', EMPTY = '#fff', LINE = '#134e4a'

// Shape geometry. Each returns the viewBox and one path or rect per part.
// sizes: shares of the whole (equal parts unless a non-example says otherwise).
function partShapes(shape, sizes) {
  if (shape === 'circle') {
    const r = 46, c = 50
    if (sizes.length === 1) return { box: '0 0 100 100', parts: [{ circle: true, cx: c, cy: c, r }] }
    let a = -Math.PI / 2
    return {
      box: '0 0 100 100',
      parts: sizes.map(s => {
        const a0 = a, a1 = a + s * 2 * Math.PI
        a = a1
        const large = s > 0.5 ? 1 : 0
        return { d: `M${c} ${c} L${c + r * Math.cos(a0)} ${c + r * Math.sin(a0)} A${r} ${r} 0 ${large} 1 ${c + r * Math.cos(a1)} ${c + r * Math.sin(a1)} Z` }
      }),
    }
  }
  const [w, h] = shape === 'square' ? [92, 92] : shape === 'bar' ? [200, 44] : [140, 70]
  const equal = sizes.every(s => Math.abs(s - sizes[0]) < 1e-9)
  const n = sizes.length
  // Equal parts lay out like the practice pictures: square fourths 2 by 2,
  // rectangle eighths 4 by 2; everything else in strips.
  if (equal && shape !== 'bar' && (n === 8 || (n === 4 && shape === 'square'))) {
    const [cols, rows] = n === 8 ? [4, 2] : [2, 2]
    return { box: `-4 -4 ${w + 8} ${h + 8}`, parts: Array.from({ length: n }, (_, i) => ({ x: (i % cols) * w / cols, y: Math.floor(i / cols) * h / rows, w: w / cols, h: h / rows })) }
  }
  let x = 0
  return { box: `-4 -4 ${w + 8} ${h + 8}`, parts: sizes.map(s => { const p = { x, y: 0, w: s * w, h }; x += s * w; return p }) }
}

function PartsPicture({ shape, sizes, shaded = [], onTap, size, testId, offset = 0 }) {
  const { box, parts } = partShapes(shape, sizes)
  return <svg viewBox={box} className={size} data-testid={testId}>
    {parts.map((p, i) => {
      const fill = shaded[i] ? FILL : EMPTY
      const tap = onTap ? tapProps(() => onTap(i + offset), { label: `${shaded[i] ? 'unshade' : 'shade'} part ${i + 1}` }) : {}
      const common = { fill, stroke: LINE, strokeWidth: 3, strokeLinejoin: 'round', 'data-part': i + offset, 'data-shaded': shaded[i] ? 'yes' : 'no' }
      if (p.circle) return <circle key={i} cx={p.cx} cy={p.cy} r={p.r} {...common} {...tap} />
      if (p.d) return <path key={i} d={p.d} {...common} {...tap} />
      return <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} {...common} {...tap} />
    })}
  </svg>
}

const SIZE = {
  circle: 'w-44 h-44 sm:w-52 sm:h-52',
  square: 'w-40 h-40 sm:w-48 sm:h-48',
  rect: 'w-64 h-32 sm:w-80 sm:h-40',
  bar: 'w-full max-w-md h-auto',
}
const SIZE_TWO = { circle: 'w-36 h-36 sm:w-44 sm:h-44', square: 'w-32 h-32 sm:w-40 sm:h-40', rect: 'w-40 h-20 sm:w-56 sm:h-28', bar: 'w-full max-w-sm h-auto' }

export default function FractionCutter(props) {
  if (props.mode === 'equal') return <EqualSort {...props} />
  if (props.mode === 'sizes') return <Sizes {...props} />
  return <Cutter {...props} />
}

// Cut the shape into 2, 4 or 8 equal parts; tap parts to shade them.
function Cutter({ shape = 'circle', parts = 1, wholes = 1, shaded = 0, cuts = CUTS, cutting = true, shading = true, showWords = true, onState }) {
  const [state, setState] = useState(() => initCutter({ parts, wholes, shaded }))
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.(next)
  }
  const sizes = Array(state.parts).fill(1 / state.parts)
  const two = state.wholes > 1
  return <WidgetBox>
    <div className={`flex w-full flex-wrap items-center justify-center gap-4 ${shape === 'bar' ? 'flex-col' : ''}`} data-testid="fraction-cutter" data-parts={state.parts} data-shaded={shadedCount(state)}>
      {Array.from({ length: state.wholes }, (_, w) => <PartsPicture key={`${w}-${state.parts}`} shape={shape} sizes={sizes}
        shaded={state.shaded.slice(w * state.parts, (w + 1) * state.parts)} offset={w * state.parts}
        onTap={shading && state.parts > 1 ? i => update(tapPart(state, i)) : undefined}
        size={two ? SIZE_TWO[shape] : SIZE[shape]} testId={`fraction-whole-${w + 1}`} />)}
    </div>
    {cutting && <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Cut into equal parts">
      {cuts.map(n => <KidButton key={n} tone={state.parts === n ? 'picked' : 'calm'} onClick={() => update(cut(state, n))} data-cut={n}>✂ {n} parts</KidButton>)}
    </div>}
    {showWords && <div aria-live="polite" className="text-center">
      {state.parts > 1 && <p className="text-lg font-bold text-slate-500">{state.parts} equal parts: {unitName(state.parts, 2)}</p>}
      {state.parts > 1 && shading && <Sentence tone={shadedCount(state) ? 'win' : 'plain'} testId="fraction-words">{shadedCount(state) ? describe(state) : 'Tap parts to color them'}</Sentence>}
    </div>}
  </WidgetBox>
}

// One shape at a time: equal parts, or not? Non-examples look almost right.
function EqualSort({ items = [], onState }) {
  const [state, setState] = useState(initSort)
  const [shake, setShake] = useState(0)
  const answer = saysEqual => {
    const next = sortItem(state, items, saysEqual)
    if (next.lastWrong) setShake(s => s + 1)
    setState(next)
    onState?.(next)
  }
  const item = items[Math.min(state.index, items.length - 1)]
  return <WidgetBox>
    <p className="text-lg font-bold text-slate-500" data-testid="equal-progress">{state.done ? 'All sorted!' : `Shape ${state.index + 1} of ${items.length}`}</p>
    {item && !state.done && <div key={`${state.index}-${shake}`} className={state.lastWrong ? 'animate-shake' : ''}>
      <PartsPicture shape={item.shape ?? 'rect'} sizes={partsOf(item)} size={SIZE[item.shape ?? 'rect']} testId="equal-item" />
    </div>}
    {!state.done && <div className="grid w-full max-w-sm grid-cols-2 gap-3">
      <KidButton tone="green" onClick={() => answer(true)} data-answer="equal">Equal parts</KidButton>
      <KidButton tone="go" onClick={() => answer(false)} data-answer="not-equal">Not equal</KidButton>
    </div>}
    <div aria-live="polite" className="min-h-8 text-center text-lg font-bold">
      {state.lastWrong && <p className="text-amber-800">Look again: are all the parts the same size?</p>}
      {state.done && <Sentence tone="win">Equal parts are all the same size.</Sentence>}
    </div>
  </WidgetBox>
}

// Halves, fourths and eighths of the same bar: more parts, smaller parts.
function Sizes({ rows = [2, 4, 8] }) {
  return <WidgetBox>
    <div className="flex w-full flex-col gap-2" data-testid="fraction-sizes">
      {rows.map(n => <div key={n} className="flex flex-col items-center">
        <PartsPicture shape="bar" sizes={Array(n).fill(1 / n)} shaded={[true]} size="w-full max-w-md h-auto" />
        <span className="text-xl font-extrabold text-slate-700">{fractionWords(1, n)}</span>
      </div>)}
    </div>
  </WidgetBox>
}
