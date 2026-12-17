import { useState } from 'react'
import { bondNumbers, answer as bondAnswer, makeChoices, initBond, pick } from './numberBond'
import { KidButton, WidgetBox } from './ui'

// Part, part, whole. One circle shows "?"; tap the number that belongs there.
export default function NumberBond({ whole, parts = [], missing = 'whole', choices, onState }) {
  const nums = bondNumbers({ whole, parts })
  const ans = bondAnswer({ whole, parts, missing })
  const options = Array.isArray(choices) && choices.length ? choices : makeChoices(ans, 3)
  const [state, setState] = useState(initBond)
  const [wiggle, setWiggle] = useState(null)
  const choose = n => {
    const next = pick(state, n, ans)
    if (next === state) return
    setState(next)
    onState?.(next)
    setWiggle(next.solved ? null : n)
  }
  const shown = key => {
    if (key !== missing) return key === 'whole' ? nums.whole : nums.parts[key]
    return state.solved ? ans : '?'
  }
  const circle = (key, cx, cy, r, fill, stroke) => {
    const open = key === missing && !state.solved
    return <g data-bond={key}>
      <circle cx={cx} cy={cy} r={r} fill={open ? '#FFFFFF' : fill} stroke={open ? '#F59E0B' : stroke} strokeWidth={5} strokeDasharray={open ? '10 8' : undefined} />
      <text x={cx} y={cy + r * 0.32} textAnchor="middle" fontSize={r * 0.9} fontWeight={900} fill={open ? '#B45309' : '#0F172A'}>{shown(key)}</text>
    </g>
  }
  return <WidgetBox>
    <svg viewBox="0 0 300 250" className="w-full" style={{ maxWidth: 340 }} data-testid="number-bond">
      <line x1={150} y1={70} x2={70} y2={180} stroke="#64748B" strokeWidth={6} strokeLinecap="round" />
      <line x1={150} y1={70} x2={230} y2={180} stroke="#64748B" strokeWidth={6} strokeLinecap="round" />
      {circle('whole', 150, 66, 54, '#FDE68A', '#B45309')}
      {circle(0, 70, 186, 46, '#BAE6FD', '#0369A1')}
      {circle(1, 230, 186, 46, '#FED7AA', '#C2410C')}
    </svg>
    {state.solved
      ? <p className="text-2xl font-black text-emerald-700" aria-live="polite">Yes! {`${missing === 0 ? ans : nums.parts[0]} and ${missing === 1 ? ans : nums.parts[1]} make ${missing === 'whole' ? ans : nums.whole}.`}</p>
      : <div className="flex flex-wrap justify-center gap-3" role="group" aria-label="Pick the missing number">
        {options.map(n => <KidButton key={n} onClick={() => choose(n)} className={`min-w-20 text-3xl ${wiggle === n ? 'animate-shake' : ''}`}>{n}</KidButton>)}
      </div>}
    {!state.solved && state.tries > 0 && <p className="text-lg font-bold text-amber-700" aria-live="polite">Not that one. Try again!</p>}
  </WidgetBox>
}
