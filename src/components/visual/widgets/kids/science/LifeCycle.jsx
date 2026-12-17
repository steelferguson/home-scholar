import { useId, useState } from 'react'
import { initCycle, placeStage, slotPosition, mixedOrder } from './lifeCycle'
import { CardPicture, SvgPicture } from './Pics'
import { WidgetBox } from '../ui'

const SIZE = 360, C = SIZE / 2, R = 118, SLOT = 52

// A life cycle: stages go around a circle, and the last arrow leads back to
// the first. Tap the stage that comes next; the first is placed already.
export default function LifeCycle({ stages = [], given = 1, title = '', onState }) {
  const [state, setState] = useState(() => initCycle({ given }))
  const [wiggle, setWiggle] = useState(0)
  const marker = useId().replace(/:/g, '')
  const n = stages.length
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.({ ...next, n })
    if (next.wrong !== null && next.tries !== state.tries) setWiggle(w => w + 1)
  }
  const done = state.placed.length === n
  const nextIndex = state.placed.length
  const pool = mixedOrder(n).filter(i => !state.placed.includes(i))
  // Arc from just after slot i to just before slot i + 1, along the ring.
  const gap = (SLOT + 10) / R
  const arc = i => {
    const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / n + gap
    const a1 = -Math.PI / 2 + ((i + 1) * 2 * Math.PI) / n - gap
    const p0 = { x: C + R * Math.cos(a0), y: C + R * Math.sin(a0) }
    const p1 = { x: C + R * Math.cos(a1), y: C + R * Math.sin(a1) }
    return `M${p0.x.toFixed(1)} ${p0.y.toFixed(1)} A${R} ${R} 0 0 1 ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`
  }
  const prompt = done ? 'Then it starts all over again!' : `What comes after the ${stages[nextIndex - 1]?.label ?? 'start'}?`
  const wrongName = state.wrong !== null && !done ? stages[state.wrong]?.label : null

  return <WidgetBox>
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full" style={{ maxWidth: 380 }} data-testid="life-cycle">
      <defs>
        <marker id={marker} viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 Z" fill="#F59E0B" />
        </marker>
      </defs>
      {stages.map((_, i) => {
        const lit = done || i + 1 < state.placed.length
        return <path key={`arc-${i}`} d={arc(i)} fill="none" stroke={lit ? '#F59E0B' : '#E2E8F0'} strokeWidth={7} strokeLinecap="round" markerEnd={lit ? `url(#${marker})` : undefined} />
      })}
      <text x={C} y={C - 4} textAnchor="middle" fontSize={22} fontWeight={900} fill="#334155">{title}</text>
      <text x={C} y={C + 22} textAnchor="middle" fontSize={16} fontWeight={800} fill={done ? '#047857' : '#94A3B8'}>life cycle</text>
      {stages.map((s, i) => {
        const p = slotPosition(i, n, C, C, R)
        const placed = i < state.placed.length
        const isNext = i === nextIndex
        return <g key={i} data-slot={i} data-filled={placed ? 'yes' : 'no'}>
          <circle cx={p.x} cy={p.y} r={SLOT} fill={placed ? '#FFFFFF' : isNext ? '#FFFBEB' : '#F8FAFC'}
            stroke={placed ? '#10B981' : isNext ? '#F59E0B' : '#CBD5E1'} strokeWidth={5} strokeDasharray={placed ? undefined : '10 8'} />
          {placed
            ? <g className="animate-bounce-in" style={{ transformOrigin: `${p.x}px ${p.y}px`, transformBox: 'view-box' }}>
              <SvgPicture card={s} cx={p.x} cy={p.y - 12} size={50} />
              <rect x={p.x - (s.label.length * 5 + 10)} y={p.y + 20} width={s.label.length * 10 + 20} height={26} rx={13} fill="#ECFDF5" stroke="#10B981" strokeWidth={2} />
              <text x={p.x} y={p.y + 39} textAnchor="middle" fontSize={17} fontWeight={800} fill="#065F46">{s.label}</text>
            </g>
            : <text x={p.x} y={p.y + 14} textAnchor="middle" fontSize={40} fontWeight={900} fill={isNext ? '#F59E0B' : '#CBD5E1'}>{i + 1}</text>}
        </g>
      })}
    </svg>
    <p aria-live="polite" className={`min-h-7 text-center text-lg font-bold ${done ? 'text-emerald-700' : 'text-slate-700'}`}>
      {wrongName ? <span className="text-amber-700">Not the {wrongName} yet. {prompt}</span> : prompt}
    </p>
    {!done && <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="Pick the next stage">
      {pool.map(i => <button key={`${i}-${state.wrong === i ? wiggle : 0}`} type="button" data-card={i} onClick={() => update(placeStage(state, i, stages))}
        style={{ touchAction: 'manipulation' }}
        className={`flex min-h-24 min-w-28 max-w-[11rem] flex-col items-center justify-center gap-1 rounded-2xl border-4 border-amber-200 bg-white px-1 py-2 text-lg font-extrabold text-slate-800 shadow-[0_4px_0_#FCD34D] active:translate-y-1 active:shadow-none ${state.wrong === i ? 'animate-shake opacity-60' : ''}`}>
        <CardPicture card={stages[i]} size={44} />
        <span className="text-center leading-tight">{stages[i].label}</span>
      </button>)}
    </div>}
  </WidgetBox>
}
