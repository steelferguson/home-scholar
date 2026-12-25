import { useEffect, useRef, useState } from 'react'
import GrappleScene, { Marks } from './GrappleScene'
import { blendPose } from '../../../../../lib/grapple/rig.js'
import { stepBox } from '../../../../../lib/grapple/scene.js'
import { WidgetBox, KidButton } from '../ui'

const MOVE_MS = 800, HOLD_MS = 1300
const ease = t => t * t * (3 - 2 * t)
const posed = pose => Array.isArray(pose?.pelvis) && Array.isArray(pose?.chest)

// A move, one step at a time. Going to the next step glides both figures
// into the new shape; Play runs the whole move from the start.
export default function GrappleMove({ steps: given, view, onState }) {
  const steps = Array.isArray(given) ? given.filter(step => step?.figures) : []
  const [index, setIndex] = useState(0)
  const [glide, setGlide] = useState(null) // { from, t } while the figures move
  const [playing, setPlaying] = useState(false)
  const seen = useRef(new Set([0]))
  const timer = useRef({ raf: 0, wait: 0 })
  const stop = () => { cancelAnimationFrame(timer.current.raf); clearTimeout(timer.current.wait) }
  useEffect(() => stop, [])
  // One picture (or none) has nothing to step through, so it never holds Next.
  const total = steps.length
  useEffect(() => { if (total <= 1) onState?.({ seen: 1, total: 1 }) }, [total]) // eslint-disable-line react-hooks/exhaustive-deps -- report once per content

  // `from` is passed in: a queued step must not read the index of an old render.
  const go = (to, from, thenPlay = false) => {
    stop()
    if (to < 0 || to >= steps.length) { setPlaying(false); return }
    seen.current.add(to)
    setIndex(to)
    onState?.({ seen: seen.current.size, total: steps.length })
    const next = () => { timer.current.wait = setTimeout(() => go(to + 1, to, true), HOLD_MS) }
    // No glide for a child whose device asks for less motion.
    if (from === to || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setGlide(null); if (thenPlay) next(); return }
    let start = null
    const tick = now => {
      start ??= now
      const t = Math.min((now - start) / MOVE_MS, 1)
      setGlide(t < 1 ? { from, t } : null)
      if (t < 1) timer.current.raf = requestAnimationFrame(tick)
      else if (thenPlay && to + 1 < steps.length) next()
      else setPlaying(false)
    }
    setGlide({ from, t: 0 })
    timer.current.raf = requestAnimationFrame(tick)
  }
  const play = () => { setPlaying(true); stop(); setGlide(null); setIndex(0); timer.current.wait = setTimeout(() => go(1, 0, true), 500) }
  const step = by => { setPlaying(false); go(index + by, index) }

  const now = steps[index]
  if (!now) return <p className="rounded-2xl border-2 border-dashed border-slate-300 p-6 text-center text-lg text-slate-500">This picture needs a newer version of the app. Tap Next to keep going.</p>
  const home = now.view || view || {}
  let shown = now, shownView = home, boxAt
  const before = glide && steps[glide.from]
  if (before) {
    const t = ease(glide.t)
    const figures = Object.fromEntries(Object.entries(now.figures).map(([who, pose]) =>
      [who, posed(pose) && posed(before.figures[who]) ? blendPose(before.figures[who], pose, t) : pose]))
    shown = { figures, ghost: now.ghost, zoom: now.zoom, verdict: now.verdict }
    // The camera glides too when a step has its own view...
    const from = { az: -65, el: 22, ...(before.view || view) }, to = { az: -65, el: 22, ...home }
    const swing = ((to.az - from.az + 540) % 360) - 180
    shownView = { az: from.az + swing * t, el: from.el + (to.el - from.el) * t }
    // ...and so does the framing: each step fills the picture on its own.
    // It is worked out for the view really drawn (turned, top, zoomed out),
    // and widened to hold the figures wherever they are mid-move.
    boxAt = (v, wide) => {
      const of = s => stepBox(wide ? { ...s, zoom: null } : s, v)
      const a = of(before), b = of(now), mix = k => a[k] + (b[k] - a[k]) * t
      if (!wide && (before.zoom || now.zoom)) return { x0: mix('x0'), y0: mix('y0'), x1: mix('x1'), y1: mix('y1') }
      const f = stepBox({ figures }, v)
      return { x0: Math.min(mix('x0'), f.x0), y0: Math.min(mix('y0'), f.y0), x1: Math.max(mix('x1'), f.x1), y1: Math.max(mix('y1'), f.y1) }
    }
  }
  const many = steps.length > 1
  return <WidgetBox>
    <GrappleScene step={shown} steps={steps} view={shownView} label={now.title} boxAt={boxAt} stepKey={index} />
    {many && <p className="w-full text-base font-black uppercase tracking-wide text-sky-700" data-testid="grapple-step">Step {index + 1} of {steps.length}</p>}
    {now.title && <h3 className="w-full text-2xl font-black leading-tight text-slate-900 sm:text-3xl">{now.title}</h3>}
    {now.cue && <p className="w-full text-xl font-semibold leading-snug text-slate-700">{now.cue}</p>}
    <Marks marks={now.marks} />
    {many && <div className="mt-1 flex w-full items-center gap-2">
      <KidButton onClick={() => step(-1)} disabled={index === 0} aria-label="Step back">◀</KidButton>
      <KidButton tone="blue" onClick={play} disabled={playing} className="flex-1" data-testid="grapple-play">▶ Play the move</KidButton>
      <KidButton tone="go" onClick={() => step(1)} disabled={index === steps.length - 1} data-testid="grapple-next">Next step ▶</KidButton>
    </div>}
  </WidgetBox>
}
