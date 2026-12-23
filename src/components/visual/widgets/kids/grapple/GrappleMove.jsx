import { useEffect, useRef, useState } from 'react'
import GrappleScene, { Marks } from './GrappleScene'
import { blendPose } from '../../../../../lib/grapple/rig.js'
import { stepBox } from '../../../../../lib/grapple/scene.js'
import { WidgetBox, KidButton } from '../ui'

const MOVE_MS = 800, HOLD_MS = 1300
const ease = t => t * t * (3 - 2 * t)

// A move, one step at a time. Going to the next step glides both figures
// into the new shape; Play runs the whole move from the start.
export default function GrappleMove({ steps = [], view, onState }) {
  const [index, setIndex] = useState(0)
  const [glide, setGlide] = useState(null) // { from, t } while the figures move
  const [playing, setPlaying] = useState(false)
  const seen = useRef(new Set([0]))
  const timer = useRef({ raf: 0, wait: 0 })
  const stop = () => { cancelAnimationFrame(timer.current.raf); clearTimeout(timer.current.wait) }
  useEffect(() => stop, [])

  const go = (to, thenPlay = false) => {
    stop()
    if (to < 0 || to >= steps.length) { setPlaying(false); return }
    const from = index
    seen.current.add(to)
    setIndex(to)
    onState?.({ seen: seen.current.size, total: steps.length })
    let start = null
    const tick = now => {
      start ??= now
      const t = Math.min((now - start) / MOVE_MS, 1)
      setGlide(t < 1 ? { from, t } : null)
      if (t < 1) timer.current.raf = requestAnimationFrame(tick)
      else if (thenPlay && to + 1 < steps.length) timer.current.wait = setTimeout(() => go(to + 1, true), HOLD_MS)
      else setPlaying(false)
    }
    if (from === to) { setGlide(null); if (thenPlay) timer.current.wait = setTimeout(() => go(to + 1, true), HOLD_MS); return }
    setGlide({ from, t: 0 })
    timer.current.raf = requestAnimationFrame(tick)
  }
  const play = () => { setPlaying(true); stop(); setGlide(null); setIndex(0); timer.current.wait = setTimeout(() => go(1, true), 500) }

  const step = steps[index]
  if (!step) return null
  const home = step.view || view || {}
  let shown = step, shownView = home, box
  if (glide && steps[glide.from]) {
    const t = ease(glide.t)
    const before = steps[glide.from].figures || {}
    const figures = Object.fromEntries(Object.entries(step.figures || {}).map(([who, pose]) =>
      [who, before[who] ? blendPose(before[who], pose, t) : pose]))
    shown = { figures }
    // The camera glides too when a step has its own view.
    const from = { az: -65, el: 22, ...(steps[glide.from].view || view) }, to = { az: -65, el: 22, ...home }
    const swing = ((to.az - from.az + 540) % 360) - 180
    shownView = { az: from.az + swing * t, el: from.el + (to.el - from.el) * t }
    // ...and so does the zoom, between a wide step and a close-up.
    if (steps[glide.from].zoom || step.zoom) {
      const a = stepBox(steps[glide.from], steps, shownView), b = stepBox(step, steps, shownView)
      box = Object.fromEntries(Object.keys(a).map(k => [k, a[k] + (b[k] - a[k]) * t]))
    }
  }
  const many = steps.length > 1
  return <WidgetBox>
    <GrappleScene key={index} step={shown} steps={steps} view={shownView} label={step.title} box={box} />
    {many && <p className="w-full text-base font-black uppercase tracking-wide text-sky-700" data-testid="grapple-step">Step {index + 1} of {steps.length}</p>}
    {step.title && <h3 className="w-full text-2xl font-black leading-tight text-slate-900 sm:text-3xl">{step.title}</h3>}
    {step.cue && <p className="w-full text-xl font-semibold leading-snug text-slate-700">{step.cue}</p>}
    <Marks marks={step.marks} />
    {many && <div className="mt-1 flex w-full items-center gap-2">
      <KidButton onClick={() => { setPlaying(false); go(index - 1) }} disabled={index === 0} aria-label="Step back">◀</KidButton>
      <KidButton tone="blue" onClick={play} disabled={playing} className="flex-1" data-testid="grapple-play">▶ Play the move</KidButton>
      <KidButton tone="go" onClick={() => { setPlaying(false); go(index + 1) }} disabled={index === steps.length - 1} data-testid="grapple-next">Next step ▶</KidButton>
    </div>}
  </WidgetBox>
}
