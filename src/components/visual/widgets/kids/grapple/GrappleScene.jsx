import { useRef, useState } from 'react'
import { sceneSvg, stepBox } from '../../../../../lib/grapple/scene.js'
import { frameFor } from '../../../../../lib/grapple/rig.js'

const W = 600, H = 400
const HOME = { az: -65, el: 22 }

// The picture: two posable figures on a mat. Drag sideways to walk around
// them; Top view looks straight down; See through fades one body so the
// other shows behind it. Up and down swipes still scroll.
export default function GrappleScene({ step, steps, view, showMarks = true, label, box, stepKey = 0 }) {
  const home = { ...HOME, ...view }
  const [turn, setTurn] = useState(0)
  const [top, setTop] = useState(false)
  const [ghost, setGhost] = useState(undefined) // undefined: the step decides
  const [wideAt, setWideAt] = useState(null) // the step whose close-up was zoomed out
  const wide = wideAt === stepKey
  const drag = useRef(null)
  const all = (steps || [step]).filter(Boolean)
  const two = all.some(s => s.figures?.red)
  const seeThrough = ghost === undefined ? step.ghost || null : ghost
  const now = { az: home.az + turn, el: top ? 82 : home.el }
  const svg = sceneSvg(step, { view: now, steps: all, frame: frameFor(all), width: W, height: H, marks: showMarks, ghost: seeThrough,
    box: wide ? stepBox({ ...step, zoom: null }, all, now) : box && turn === 0 && !top ? box : undefined })

  const down = e => { drag.current = { x: e.clientX, turn }; e.currentTarget.setPointerCapture?.(e.pointerId) }
  const moveTo = e => { if (drag.current) setTurn(drag.current.turn - (e.clientX - drag.current.x) * 0.6) }
  const up = () => { drag.current = null }

  return <div className="w-full">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label || 'Jiu jitsu picture'} data-testid="grapple-scene"
      className="w-full cursor-grab rounded-3xl border-2 border-slate-200 bg-white active:cursor-grabbing"
      style={{ touchAction: 'pan-y' }} onPointerDown={down} onPointerMove={moveTo} onPointerUp={up} onPointerCancel={up}
      dangerouslySetInnerHTML={{ __html: svg }} />
    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-base font-bold text-slate-500">
      <span className="flex items-center gap-3">
        <span className="flex items-center gap-1"><i className="inline-block h-4 w-4 rounded-full" style={{ background: '#4A90F7' }} /> You</span>
        {two && <span className="flex items-center gap-1"><i className="inline-block h-4 w-4 rounded-full" style={{ background: '#F25C5C' }} /> Partner</span>}
      </span>
      <span className="flex items-center gap-2">
        <span className="hidden sm:inline">Drag to turn</span>
        <button type="button" onClick={() => setTop(t => !t)} aria-pressed={top} style={{ touchAction: 'manipulation' }}
          className={`min-h-11 rounded-full border-2 px-4 ${top ? 'border-sky-500 bg-sky-100 text-sky-900' : 'border-slate-200 bg-white text-slate-700'}`}>{top ? 'Side view' : 'Top view'}</button>
        {step.zoom && <button type="button" onClick={() => setWideAt(wide ? null : stepKey)} aria-pressed={wide} style={{ touchAction: 'manipulation' }} data-testid="grapple-zoom"
          className="min-h-11 rounded-full border-2 border-slate-200 bg-white px-4 text-slate-700">{wide ? 'Close up' : 'Zoom out'}</button>}
        {two && <button type="button" onClick={() => setGhost(seeThrough === 'red' ? 'blue' : seeThrough === 'blue' ? null : 'red')} aria-pressed={Boolean(seeThrough)} style={{ touchAction: 'manipulation' }}
          className={`min-h-11 rounded-full border-2 px-4 ${seeThrough ? 'border-sky-500 bg-sky-100 text-sky-900' : 'border-slate-200 bg-white text-slate-700'}`} data-testid="grapple-ghost">
          {seeThrough === 'red' ? 'See through: partner' : seeThrough === 'blue' ? 'See through: you' : 'See through'}</button>}
        {(turn !== 0 || top || ghost !== undefined || wide) && <button type="button" onClick={() => { setTurn(0); setTop(false); setGhost(undefined); setWideAt(null) }} style={{ touchAction: 'manipulation' }}
          className="min-h-11 rounded-full border-2 border-slate-200 bg-white px-4 text-slate-700">Reset</button>}
      </span>
    </div>
  </div>
}

export function Marks({ marks }) {
  if (!marks?.length) return null
  return <ol className="flex w-full flex-col gap-2" data-testid="grapple-marks">
    {marks.map((mark, i) => <li key={i} className="flex items-start gap-3 text-xl font-bold leading-snug text-slate-800">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-slate-800 bg-yellow-300 text-lg font-black">{i + 1}</span>
      <span>{mark.label}</span>
    </li>)}
  </ol>
}
