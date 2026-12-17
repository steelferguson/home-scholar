import { useState } from 'react'
import { Polygon, Solid } from '../../../../skill/displays/Shapes'
import {
  initBuild, tapDot, undoDot, corners, nameOf, gridSize, POLYGON_NAMES, GALLERY, SOLIDS, SOLID_IDS,
  FIGURES, initCompose, placePiece, toggleApart, composeSentence, plural,
} from './shapeBuilder'
import { tapProps } from '../tap'
import { KidButton, Sentence, WidgetBox } from '../ui'

const LINE = '#134e4a'
const PIECE_COLORS = ['#fdba74', '#7dd3fc', '#86efac', '#f9a8d4', '#fde047', '#c4b5fd']

export default function ShapeBuilder(props) {
  switch (props.mode) {
    case 'polygons': return <PolygonGallery {...props} />
    case 'solids': return <SolidGallery {...props} />
    case 'compose': return <Compose {...props} />
    default: return <Build {...props} />
  }
}

const PROBLEM = {
  flat: 'Those dots make a straight line, not a shape. Tap Undo.',
  crossed: 'The sides cross each other. Tap Undo and try another way.',
  used: 'That dot is already a corner. Tap the first dot to close the shape.',
}

// Tap dots to make corners, then tap the first dot to close the shape.
function Build({ cols: c, rows: r, onState }) {
  const { cols, rows } = gridSize({ cols: c, rows: r })
  const GAP = 60, PAD = 30
  const [state, setState] = useState(initBuild)
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.(next)
  }
  const pt = ([x, y]) => [PAD + x * GAP, PAD + y * GAP]
  const pts = state.points.map(pt)
  const real = state.closed ? corners(state.points) : []
  const name = state.closed ? nameOf(state.points) : null
  const W = PAD * 2 + (cols - 1) * GAP, H = PAD * 2 + (rows - 1) * GAP
  return <WidgetBox>
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" style={{ maxWidth: Math.min(440, W * 1.3) }} data-testid="shape-build" data-closed={state.closed ? 'yes' : 'no'} data-sides={real.length}>
      <rect x={4} y={4} width={W - 8} height={H - 8} rx={16} fill="#f0f9ff" />
      {state.closed
        ? <polygon points={pts.map(p => p.join(',')).join(' ')} fill="#a5f3fc" stroke={LINE} strokeWidth={5} strokeLinejoin="round" />
        : pts.length > 1 && <polyline points={pts.map(p => p.join(',')).join(' ')} fill="none" stroke={LINE} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />}
      {Array.from({ length: rows * cols }, (_, i) => {
        const dot = [i % cols, Math.floor(i / cols)]
        const [x, y] = pt(dot)
        const idx = state.points.findIndex(p => p[0] === dot[0] && p[1] === dot[1])
        const isCorner = state.closed && real.some(p => p[0] === dot[0] && p[1] === dot[1])
        const first = idx === 0 && !state.closed && state.points.length >= 3
        return <g key={i} data-dot={`${dot[0]},${dot[1]}`} {...tapProps(() => update(tapDot(state, dot)), { label: `dot ${i + 1}`, disabled: state.closed })}>
          <circle cx={x} cy={y} r={27} fill="transparent" />
          {first && <circle cx={x} cy={y} r={20} fill="none" stroke="#16a34a" strokeWidth={4} className="animate-pulse" />}
          <circle cx={x} cy={y} r={idx >= 0 || isCorner ? 11 : 8} fill={isCorner ? '#dc2626' : idx >= 0 ? LINE : '#94a3b8'} />
        </g>
      })}
    </svg>
    <div className="flex gap-3">
      <KidButton onClick={() => update(undoDot(state))} disabled={!state.points.length}>↶ Undo</KidButton>
      <KidButton onClick={() => update(initBuild())} disabled={!state.points.length}>Start over</KidButton>
    </div>
    <div aria-live="polite" className="min-h-12 text-center">
      {state.problem && <p className="text-lg font-bold text-amber-800">{PROBLEM[state.problem]}</p>}
      {!state.problem && !state.closed && <p className="text-lg font-bold text-slate-500">{state.points.length >= 3 ? 'Tap the first dot (green ring) to close the shape.' : 'Tap dots to make the corners.'}</p>}
      {state.closed && <Sentence tone="win" testId="shape-name">{`${real.length} sides, ${real.length} vertices: ${name}`}</Sentence>}
    </div>
  </WidgetBox>
}

// Named polygons to tap. The one he taps shows big with its sides counted.
function PolygonGallery({ sides = GALLERY, onState }) {
  const [state, setState] = useState({ pick: null, seen: [] })
  const choose = n => {
    const next = { pick: n, seen: state.seen.includes(n) ? state.seen : [...state.seen, n] }
    setState(next)
    onState?.(next)
  }
  return <WidgetBox>
    <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Shapes">
      {sides.map(n => <button key={n} type="button" onClick={() => choose(n)} aria-label={`${n} sides`} data-sides={n} style={{ touchAction: 'manipulation' }}
        className={`flex h-20 w-20 items-center justify-center rounded-2xl border-4 bg-white active:translate-y-1 ${state.pick === n ? 'border-sky-500' : state.seen.includes(n) ? 'border-emerald-300' : 'border-slate-200'}`}>
        <Polygon sides={n} small />
      </button>)}
    </div>
    <div className="flex min-h-72 flex-col items-center justify-start" aria-live="polite" data-testid="polygon-pick">
      {state.pick
        ? <>
          <Sentence tone="win">{`${POLYGON_NAMES[state.pick]}: ${state.pick} sides, ${state.pick} vertices`}</Sentence>
          <Polygon sides={state.pick} />
        </>
        : <p className="text-xl font-bold text-slate-400">Tap a shape</p>}
    </div>
  </WidgetBox>
}

// Six solids. Tap one, then reveal its flat faces, edges and vertices.
function SolidGallery({ solids = SOLID_IDS, onState }) {
  const [state, setState] = useState({ pick: null, explored: [] })
  const choose = id => setState(s => ({ ...s, pick: id }))
  const reveal = () => {
    if (!state.pick || state.explored.includes(state.pick)) return
    const next = { ...state, explored: [...state.explored, state.pick] }
    setState(next)
    onState?.(next)
  }
  const s = state.pick && SOLIDS[state.pick]
  const shown = state.pick && state.explored.includes(state.pick)
  return <WidgetBox>
    <div className="grid w-full grid-cols-3 gap-2" role="group" aria-label="Solid shapes">
      {solids.map(id => <button key={id} type="button" onClick={() => choose(id)} data-solid={id} style={{ touchAction: 'manipulation' }}
        className={`min-h-14 rounded-2xl border-4 bg-white px-1 text-lg font-extrabold leading-tight text-slate-700 active:translate-y-1 ${state.pick === id ? 'border-sky-500' : state.explored.includes(id) ? 'border-emerald-300' : 'border-slate-200'}`}>
        {SOLIDS[id].name}
      </button>)}
    </div>
    <div className="flex min-h-64 flex-col items-center justify-center gap-2" data-testid="solid-pick">
      {s ? <>
        <Solid solid={state.pick} />
        <p className="text-3xl font-black text-slate-800">{s.name}</p>
        {!shown && <KidButton tone="go" onClick={reveal}>Count its parts</KidButton>}
        {shown && <div className="grid grid-cols-2 gap-2 text-center text-xl font-extrabold sm:grid-cols-4" aria-live="polite" data-testid="solid-facts">
          <span className="rounded-xl bg-sky-100 px-3 py-2 text-sky-900">{s.faces} flat face{s.faces === 1 ? '' : 's'}</span>
          <span className="rounded-xl bg-emerald-100 px-3 py-2 text-emerald-900">{s.edges} edge{s.edges === 1 ? '' : 's'}</span>
          <span className="rounded-xl bg-rose-100 px-3 py-2 text-rose-900">{s.vertices} {s.vertices === 1 ? 'vertex' : 'vertices'}{state.pick === 'cone' ? ' (the point)' : ''}</span>
          <span className="rounded-xl bg-amber-100 px-3 py-2 text-amber-900">{s.rolls ? 'it rolls' : 'it slides'}</span>
        </div>}
      </> : <p className="text-xl font-bold text-slate-400">Tap a solid</p>}
    </div>
  </WidgetBox>
}

const centroid = pts => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length]

// Fill an outline with smaller shapes, then take it apart and put it back.
function Compose({ figure = 'square-2-triangles', onState }) {
  const f = FIGURES[figure] || FIGURES['square-2-triangles']
  const [state, setState] = useState(initCompose)
  const report = next => { setState(next); onState?.({ ...next, filled: next.placed >= f.pieces.length }) }
  const filled = state.placed >= f.pieces.length
  const mid = centroid(f.outline)
  const said = composeSentence(state, figure)
  return <WidgetBox>
    <svg viewBox="-20 -20 240 240" className="h-auto w-full max-w-xs" data-testid="shape-compose" data-placed={state.placed}>
      <polygon points={f.outline.map(p => p.join(',')).join(' ')} fill="#f8fafc" stroke="#94a3b8" strokeWidth={4} strokeDasharray="10 7" strokeLinejoin="round" />
      {f.pieces.slice(0, state.placed).map((piece, i) => {
        const c = centroid(piece)
        const k = state.apart ? 0.28 : 0
        const dx = (c[0] - mid[0]) * k, dy = (c[1] - mid[1]) * k
        return <polygon key={i} points={piece.map(p => p.join(',')).join(' ')} fill={PIECE_COLORS[i % PIECE_COLORS.length]} stroke={LINE} strokeWidth={4} strokeLinejoin="round"
          style={{ transform: `translate(${dx}px, ${dy}px)`, transition: 'transform 400ms ease-out' }} />
      })}
    </svg>
    <div className="flex flex-wrap justify-center gap-3">
      {!filled && <KidButton tone="go" onClick={() => report(placePiece(state, figure))}>Add a {f.piece}</KidButton>}
      {filled && <KidButton tone="blue" onClick={() => report(toggleApart(state, figure))}>{state.apart ? 'Put it together' : 'Take it apart'}</KidButton>}
    </div>
    <div aria-live="polite" className="min-h-12 text-center">
      {said ? <Sentence tone="win" testId="compose-sentence">{said}</Sentence>
        : <p className="text-lg font-bold text-slate-500">{state.placed} {plural(f.piece, state.placed)} so far</p>}
    </div>
  </WidgetBox>
}
