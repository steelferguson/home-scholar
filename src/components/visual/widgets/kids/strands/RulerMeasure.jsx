import { useEffect, useRef, useState } from 'react'
import Ruler from '../../../../skill/displays/Ruler'
import { initRuler, slide, dropAt, aligned, endMark, inchesToCm, unitWord, CM_PER_INCH } from './rulerMeasure'
import { KidButton, Sentence, WidgetBox } from '../ui'
import { feel } from '../../../../../lib/feedback'

// Same geometry as the practice ruler (displays/Ruler): a 360 wide picture,
// the 0 mark at x = 22 and the last mark at x = 338.
const W = 360, L = 22, R = 338

// The thing being measured, drawn like the practice ruler draws it.
function ObjectArt({ shape = 'pencil', color = '#facc15', x0, x1, y = 8, h = 24 }) {
  const w = x1 - x0, mid = y + h / 2
  if (shape === 'pencil' || shape === 'crayon') {
    const tip = Math.min(18, w * 0.3)
    const back = shape === 'pencil' ? Math.min(10, w * 0.15) : 0
    return <g>
      {back > 0 && <rect x={x0} y={y} width={back} height={h} fill="#f9a8d4" stroke="#831843" strokeWidth="1.2" rx="2" />}
      <rect x={x0 + back} y={y} width={w - back - tip} height={h} fill={color} stroke="#78350f" strokeWidth="1.2" />
      <path d={`M${x1 - tip} ${y} L${x1} ${mid} L${x1 - tip} ${y + h} Z`} fill={shape === 'pencil' ? '#fde68a' : color} stroke="#78350f" strokeWidth="1.2" />
      {shape === 'pencil' && <path d={`M${x1 - tip * 0.35} ${mid - h * 0.17} L${x1} ${mid} L${x1 - tip * 0.35} ${mid + h * 0.17} Z`} fill="#374151" />}
    </g>
  }
  if (shape === 'worm') return <g>
    <rect x={x0} y={y + 2} width={w} height={h - 4} rx={(h - 4) / 2} fill={color} stroke="#9d174d" strokeWidth="1.5" />
    <circle cx={x1 - (h - 4) / 2} cy={mid - 2} r="2.5" fill="#111827" />
  </g>
  if (shape === 'ribbon') return <rect x={x0} y={y + 6} width={w} height={h - 12} fill={color} stroke="#7f1d1d" strokeWidth="1.5" />
  return <rect x={x0} y={y + 2} width={w} height={h - 4} rx="5" fill={color} stroke="#374151" strokeWidth="1.5" />
}

function useDrag(onMove, onDrop) {
  const start = useRef(null)
  return {
    onPointerDown: e => { feel('drag-pick'); start.current = { x: e.clientX, id: e.pointerId, w: e.currentTarget.getBoundingClientRect().width }; e.currentTarget.setPointerCapture?.(e.pointerId) },
    onPointerMove: e => { if (start.current?.id === e.pointerId) onMove((e.clientX - start.current.x) / start.current.w) },
    onPointerUp: e => { if (start.current?.id === e.pointerId) { feel('drag-drop'); onDrop((e.clientX - start.current.x) / start.current.w); start.current = null } },
    onPointerCancel: () => { start.current = null; onMove(0) },
  }
}

// Slide the object (or the ruler) until the object's end sits at 0, then
// read the mark at the other end. Units mode puts the same object on an
// inch ruler and a centimeter ruler to show that smaller units need more.
export default function RulerMeasure(props) {
  return props.mode === 'units' ? <UnitsCompare {...props} /> : <Slider {...props} />
}

function Slider({ unit = 'in', max: maxProp, object = {}, start = 2, mode = 'slide-object', editable = true, showReading = true, onState }) {
  const max = maxProp ?? (unit === 'cm' ? 15 : 8)
  const length = object.length ?? 4
  const name = object.name ?? object.shape ?? 'pencil'
  const [state, setState] = useState(() => initRuler({ start }))
  const [drag, setDrag] = useState(0) // live drag, in units
  const unitW = (R - L) / max // viewBox units per ruler unit
  const update = next => { setDrag(0); if (next === state) return; setState(next); onState?.(next) }
  const toUnits = frac => (frac * W) / unitW
  const sign = mode === 'slide-ruler' ? -1 : 1
  const handlers = useDrag(
    frac => setDrag(sign * toUnits(frac)),
    frac => update(dropAt(state, state.offset + sign * toUnits(frac), { max, length })),
  )
  const live = Math.min(Math.max(state.offset + drag, 0), max - length)
  const x = v => L + v * unitW
  // slide-object: the object moves over a still ruler. slide-ruler: the object
  // stays where it started and the ruler moves under it.
  const objAt = mode === 'slide-ruler' ? start : live
  const rulerShift = mode === 'slide-ruler' ? ((start - live) * unitW) / W : 0
  const isAligned = aligned(state) && drag === 0
  const end = endMark(state, length)
  return <WidgetBox>
    <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-sky-50 px-1 pb-1" data-testid="ruler-measure" data-offset={state.offset} data-aligned={isAligned ? 'yes' : 'no'}>
      <svg viewBox={`0 0 ${W} 44`} className="block w-full" style={{ touchAction: 'none' }}>
        <g {...(editable && mode !== 'slide-ruler' ? handlers : {})} style={{ cursor: editable && mode !== 'slide-ruler' ? 'grab' : 'default' }} data-testid="ruler-object">
          <rect x={x(objAt) - 10} y={0} width={length * unitW + 20} height={44} fill="transparent" />
          <ObjectArt shape={object.shape} color={object.color} x0={x(objAt)} x1={x(objAt + length)} />
        </g>
        <line x1={x(objAt)} y1={34} x2={x(objAt)} y2={44} stroke="#64748b" strokeWidth="1.5" strokeDasharray="3 3" />
        <line x1={x(objAt + length)} y1={34} x2={x(objAt + length)} y2={44} stroke="#64748b" strokeWidth="1.5" strokeDasharray="3 3" />
      </svg>
      <div {...(editable && mode === 'slide-ruler' ? handlers : {})} style={{ transform: `translateX(${rulerShift * 100}%)`, touchAction: 'none', cursor: editable && mode === 'slide-ruler' ? 'grab' : 'default', transition: drag ? 'none' : 'transform 200ms ease-out' }} data-testid="ruler-strip">
        <Ruler unit={unit} max={max} objects={[]} />
      </div>
    </div>
    {editable && <div className="flex items-center gap-4">
      <KidButton aria-label={mode === 'slide-ruler' ? 'slide the ruler right' : 'slide left'} onClick={() => update(slide(state, mode === 'slide-ruler' ? 1 : -1, { max, length }))} disabled={mode === 'slide-ruler' ? state.offset >= max - length : state.offset <= 0} className="w-20 px-0"><span className="text-3xl">◀</span></KidButton>
      <span className="text-lg font-bold text-slate-500">slide</span>
      <KidButton aria-label={mode === 'slide-ruler' ? 'slide the ruler left' : 'slide right'} onClick={() => update(slide(state, mode === 'slide-ruler' ? -1 : 1, { max, length }))} disabled={mode === 'slide-ruler' ? state.offset <= 0 : state.offset >= max - length} className="w-20 px-0"><span className="text-3xl">▶</span></KidButton>
    </div>}
    {showReading && <div aria-live="polite" className="min-h-14 text-center">
      {isAligned
        ? <Sentence tone="win" testId="ruler-reading">{`${length} ${unitWord(unit, length)}`}</Sentence>
        : <p className="text-lg font-bold text-amber-800">Line up the end of the {name} with 0. Now it goes from {state.offset} to {end}.</p>}
    </div>}
  </WidgetBox>
}

const STEP_MS = 260

function UnitsCompare({ object = {}, onState }) {
  const inches = object.length ?? 5
  const cm = inches * CM_PER_INCH
  const maxCm = Math.ceil(cm) + 2
  const maxIn = maxCm / CM_PER_INCH // same scale on both rulers
  const [shown, setShown] = useState({ in: 0, cm: 0 })
  const [running, setRunning] = useState(null)
  const [state, setState] = useState({ counted: { in: false, cm: false } })
  const timer = useRef(null)
  const counted = useRef({ in: false, cm: false })
  useEffect(() => () => clearInterval(timer.current), [])
  const target = { in: inches, cm: inchesToCm(inches) }
  const count = u => {
    if (running) return
    setRunning(u)
    setShown(s => ({ ...s, [u]: 0 }))
    let k = 0
    timer.current = setInterval(() => {
      k += 1
      setShown(s => ({ ...s, [u]: k }))
      if (k >= target[u]) {
        clearInterval(timer.current)
        setRunning(null)
        counted.current = { ...counted.current, [u]: true }
        const next = { counted: counted.current }
        setState(next)
        onState?.(next)
      }
    }, STEP_MS)
  }
  const rows = [
    { u: 'in', max: maxIn, label: 'Count inches' },
    { u: 'cm', max: maxCm, label: 'Count centimeters' },
  ]
  const unitW = { in: (R - L) / maxIn, cm: (R - L) / maxCm }
  return <WidgetBox>
    <div className="flex w-full max-w-lg flex-col gap-3" data-testid="ruler-units">
      {rows.map(({ u, max, label }) => {
        const n = shown[u], uw = unitW[u]
        return <div key={u} className="rounded-2xl bg-sky-50 px-1 pb-2">
          <svg viewBox={`0 0 ${W} 40`} className="block w-full">
            <ObjectArt shape={object.shape} color={object.color} x0={L} x1={L + inches * (R - L) / maxIn} />
            <line x1={L + inches * (R - L) / maxIn} y1={32} x2={L + inches * (R - L) / maxIn} y2={40} stroke="#64748b" strokeWidth="1.5" strokeDasharray="3 3" />
          </svg>
          <div className="relative">
            <Ruler unit={u} max={max} objects={[]} />
            <svg viewBox={`0 0 ${W} 64`} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              {Array.from({ length: n }, (_, i) => <rect key={i} x={L + i * uw} y={12} width={uw} height={16} fill={i % 2 ? '#38bdf8' : '#f97316'} opacity="0.55" />)}
            </svg>
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 px-2">
            <KidButton tone="blue" onClick={() => count(u)} disabled={Boolean(running)} className="text-lg">{label}</KidButton>
            <span className="text-2xl font-black tabular-nums text-slate-800" data-testid={`ruler-count-${u}`}>
              {n > 0 ? `${u === 'cm' && state.counted.cm ? 'about ' : ''}${n} ${unitWord(u, n)}` : ''}
            </span>
          </div>
        </div>
      })}
    </div>
    {state.counted.in && state.counted.cm && <Sentence tone="win" testId="ruler-units-sentence">{`${target.in} inches, about ${target.cm} cm`}</Sentence>}
  </WidgetBox>
}
