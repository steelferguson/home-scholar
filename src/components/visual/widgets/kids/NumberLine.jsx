import { useEffect, useRef, useState } from 'react'
import { initNumberLine, hop, hopTo, undo, hopLabel, jumpButtons, sentence, ticks } from './numberLine'
import { tapProps } from './tap'
import { KidButton, Sentence, WidgetBox } from './ui'

const PAD = 28
const MIN_SPACING = 24 // 0 to 20 fits an iPad without scrolling
const LINE_Y = 150

// A frog hops along a number line. Each hop is drawn as an arc with its
// size. Modes: hop (add, take away), count-up (find the difference),
// skip (equal hops). Wide ranges scroll sideways and follow the frog.
export default function NumberLine({
  min = 0, max = 20, start = 0, mode = 'hop', jumps = [1], step = 2, direction = 'forward',
  target, tickEvery = 1, labelEvery, showSentence = true, tapToHop, onState,
}) {
  const [state, setState] = useState(() => initNumberLine({ start }))
  const [width, setWidth] = useState(340)
  const boxRef = useRef(null)
  const range = { min, max }
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.(next)
  }

  useEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const units = (max - min) / tickEvery
  const spacing = Math.max(MIN_SPACING, (width - PAD * 2) / units) / tickEvery
  const svgW = Math.round((max - min) * spacing + PAD * 2)
  const xOf = v => PAD + (v - min) * spacing

  // Keep the frog in view when the line is wider than the screen
  useEffect(() => {
    const el = boxRef.current
    if (!el || svgW <= el.clientWidth) return
    el.scrollTo?.({ left: xOf(state.pos) - el.clientWidth / 2, behavior: 'smooth' })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.pos, svgW])

  const canTapTicks = (tapToHop ?? mode !== 'skip')
  const buttons = jumpButtons({ mode, jumps, step, direction })
  const said = showSentence ? sentence(state, { mode, start, step }) : null
  const reached = target !== undefined && state.pos === target
  const moved = state.pos - start

  return <WidgetBox>
    <div ref={boxRef} className="w-full overflow-x-auto rounded-2xl bg-sky-50 border-2 border-sky-100" data-testid="number-line">
      <svg width={svgW} height={200} viewBox={`0 0 ${svgW} 200`} className="block">
        <line x1={PAD - 14} y1={LINE_Y} x2={svgW - PAD + 14} y2={LINE_Y} stroke="#334155" strokeWidth={4} strokeLinecap="round" />
        {ticks({ min, max, tickEvery, labelEvery }).map(t => {
          const x = xOf(t.value)
          const landed = mode === 'skip' && (t.value === start || state.hops.some(h => h.to === t.value))
          return <g key={t.value} data-tick={t.value} {...tapProps(() => update(hopTo(state, t.value, range)), { label: `hop to ${t.value}`, disabled: !canTapTicks })}>
            <rect x={x - spacing * tickEvery / 2} y={LINE_Y - 30} width={spacing * tickEvery} height={70} fill="transparent" />
            <line x1={x} y1={LINE_Y - (t.label ? 12 : 7)} x2={x} y2={LINE_Y + (t.label ? 12 : 7)} stroke="#334155" strokeWidth={t.label ? 3 : 2} />
            {landed && <circle cx={x} cy={LINE_Y} r={9} fill="#FB923C" stroke="#C2410C" strokeWidth={2} />}
            {t.label && <text x={x} y={LINE_Y + 34} textAnchor="middle" fontSize={17} fontWeight={800} fill={t.value === state.pos ? '#0369A1' : '#334155'}>{t.value}</text>}
          </g>
        })}
        {target !== undefined && <g aria-label={`target ${target}`}>
          <line x1={xOf(target)} y1={LINE_Y} x2={xOf(target)} y2={LINE_Y - 46} stroke="#7F1D1D" strokeWidth={3} />
          <polygon points={`${xOf(target)},${LINE_Y - 46} ${xOf(target) + 22},${LINE_Y - 39} ${xOf(target)},${LINE_Y - 32}`} fill="#EF4444" />
        </g>}
        {state.hops.map((h, i) => {
          const x1 = xOf(h.from), x2 = xOf(h.to)
          const lift = Math.min(78, 22 + Math.abs(x2 - x1) * 0.35)
          const mid = (x1 + x2) / 2
          const forward = h.to > h.from
          // short hops sit close together: lift every other label so they never overlap
          const raise = Math.abs(x2 - x1) < 44 && i % 2 ? 26 : 0
          return <g key={i} className="kid-arc">
            <path d={`M${x1} ${LINE_Y - 6} Q ${mid} ${LINE_Y - 6 - lift * 2} ${x2} ${LINE_Y - 6}`} fill="none" stroke={forward ? '#0284C7' : '#EA580C'} strokeWidth={4} strokeLinecap="round" strokeDasharray={forward ? undefined : '8 6'} />
            <rect x={mid - 20} y={LINE_Y - 8 - lift - 22 - raise} width={40} height={24} rx={8} fill="white" stroke={forward ? '#0284C7' : '#EA580C'} strokeWidth={2} />
            <text x={mid} y={LINE_Y - 8 - lift - 4 - raise} textAnchor="middle" fontSize={16} fontWeight={900} fill={forward ? '#0369A1' : '#C2410C'}>{hopLabel(h)}</text>
          </g>
        })}
        <Frog x={xOf(state.pos)} y={LINE_Y - 22} />
      </svg>
    </div>
    <div className="flex flex-wrap justify-center gap-3">
      {buttons.map(d => <KidButton key={d} tone={d > 0 ? 'blue' : 'go'} onClick={() => update(hop(state, d, range))} disabled={hop(state, d, range) === state} aria-label={d > 0 ? `hop forward ${d}` : `hop back ${-d}`} className="min-w-20 text-2xl">
        {d > 0 ? `+${d}` : `−${-d}`}
      </KidButton>)}
      <KidButton onClick={() => update(undo(state))} disabled={!state.hops.length} aria-label="undo hop">↩ Undo</KidButton>
    </div>
    {mode === 'count-up' && state.hops.length > 0 && <p className="text-xl font-bold text-slate-600">You hopped <span className="text-sky-700 text-2xl font-black">{moved}</span>{reached ? '!' : ' so far'}</p>}
    <Sentence tone={reached ? 'win' : 'plain'} testId="number-line-sentence">{said}</Sentence>
  </WidgetBox>
}

// A friendly green frog, centered on (x, y), sitting on the line.
function Frog({ x, y }) {
  return <g style={{ transform: `translate(${x}px, ${y}px)`, transition: 'transform 380ms cubic-bezier(.3,1.4,.5,1)' }} data-testid="frog" pointerEvents="none">
    <ellipse cx={0} cy={6} rx={18} ry={14} fill="#4ADE80" stroke="#15803D" strokeWidth={3} />
    <circle cx={-8} cy={-8} r={7} fill="#4ADE80" stroke="#15803D" strokeWidth={3} />
    <circle cx={8} cy={-8} r={7} fill="#4ADE80" stroke="#15803D" strokeWidth={3} />
    <circle cx={-8} cy={-8} r={3} fill="#0F172A" />
    <circle cx={8} cy={-8} r={3} fill="#0F172A" />
    <path d="M-7 8 Q 0 14 7 8" stroke="#15803D" strokeWidth={2.5} fill="none" strokeLinecap="round" />
  </g>
}
