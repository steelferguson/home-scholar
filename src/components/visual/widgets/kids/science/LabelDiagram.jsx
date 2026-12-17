import { createElement, useState } from 'react'
import { DIAGRAMS, pillWidth } from './diagrams'
import { spotsInPlay, labelChoices, initLabels, tapSpot, chooseLabel, target } from './labelDiagram'
import { tapProps } from '../tap'
import { KidButton, WidgetBox } from '../ui'

function Shape({ el, text, ...attrs }) {
  return createElement(el, attrs, el === 'text' ? text : undefined)
}

// Name the parts of a simple drawing. "label": tap a ? spot, then its name.
// "find": the widget names a part and the child taps it on the drawing.
export default function LabelDiagram(props) {
  const { diagram, mode = 'label', onState } = props
  const d = DIAGRAMS[diagram]
  const spots = spotsInPlay(props)
  const [state, setState] = useState(initLabels)
  const [wiggle, setWiggle] = useState(0)
  if (!d) return <p className="rounded-2xl border-2 border-dashed border-slate-300 p-6 text-center text-lg text-slate-500">This picture needs a newer version of the app.</p>
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.({ ...next, n: spots.length })
    if (next.misses !== state.misses) setWiggle(w => w + 1)
  }
  const find = mode === 'find'
  const want = find ? spots.find(s => s.id === target(state, props)) : null
  const allDone = state.done.length >= spots.length
  const lastDone = spots.find(s => s.id === state.done[state.done.length - 1])
  const active = spots.find(s => s.id === state.active)
  const message = allDone ? 'You named every part!'
    : find ? `Tap the ${want?.label}.`
      : active ? 'What is this part called?' : 'Tap a ? on the picture.'

  return <WidgetBox>
    <svg viewBox={`0 0 ${d.width} ${d.height}`} className="w-full overflow-hidden rounded-2xl" style={{ maxWidth: 520 }} data-testid="label-diagram" aria-label={d.title}>
      {d.shapes.map((s, i) => <Shape key={i} {...s} />)}
      {spots.map(s => {
        const done = state.done.includes(s.id)
        const on = state.active === s.id
        const missed = find && state.wrong === s.id
        return <g key={s.id} data-spot={s.id} data-done={done ? 'yes' : 'no'}
          {...tapProps(() => update(tapSpot(state, s.id, props)), { label: done ? s.label : find ? 'a part of the picture' : 'a part to name' })}>
          <circle cx={s.x} cy={s.y} r={30} fill="transparent" />
          {!done && !find && <g>
            {on && <circle cx={s.x} cy={s.y} r={26} fill="none" stroke="#0EA5E9" strokeWidth={5} />}
            <circle cx={s.x} cy={s.y} r={17} fill={on ? '#0EA5E9' : '#F59E0B'} stroke="#FFFFFF" strokeWidth={3} />
            <text x={s.x} y={s.y + 7} textAnchor="middle" fontSize={20} fontWeight={900} fill="#FFFFFF">?</text>
          </g>}
          {missed && <circle key={wiggle} cx={s.x} cy={s.y} r={24} fill="none" stroke="#F59E0B" strokeWidth={4} strokeDasharray="6 5" />}
        </g>
      })}
      {spots.filter(s => state.done.includes(s.id)).map(s => {
        const w = pillWidth(s.label)
        return <g key={`pill-${s.id}`} data-pill={s.id} pointerEvents="none" className="animate-bounce-in" style={{ transformOrigin: `${s.lx}px ${s.ly}px`, transformBox: 'view-box' }}>
          <line x1={s.x} y1={s.y} x2={s.lx} y2={s.ly} stroke="#FFFFFF" strokeWidth={7} strokeLinecap="round" />
          <line x1={s.x} y1={s.y} x2={s.lx} y2={s.ly} stroke="#0F172A" strokeWidth={3} />
          <circle cx={s.x} cy={s.y} r={7} fill="#10B981" stroke="#FFFFFF" strokeWidth={2.5} />
          <rect x={s.lx - w / 2} y={s.ly - 15} width={w} height={30} rx={15} fill="#FFFFFF" stroke="#10B981" strokeWidth={3} />
          <text x={s.lx} y={s.ly + 7} textAnchor="middle" fontSize={20} fontWeight={900} fill="#065F46">{s.label}</text>
        </g>
      })}
    </svg>
    <p aria-live="polite" className="min-h-7 text-center text-xl font-black text-slate-800">{message}</p>
    {lastDone && !active && <p className="rounded-2xl bg-emerald-50 px-4 py-2 text-center text-lg font-bold text-emerald-800" data-testid="diagram-info">
      <span className="font-black">{lastDone.label[0].toUpperCase() + lastDone.label.slice(1)}:</span> {lastDone.info}
    </p>}
    {find && state.wrong && !allDone && <p className="text-center text-lg font-bold text-amber-700" aria-live="polite">Not there. Look again!</p>}
    {!find && active && <div className="grid w-full grid-cols-2 gap-3" role="group" aria-label="Names">
      {labelChoices(props).map(name => <KidButton key={`${name}-${state.wrong === name ? wiggle : 0}`} data-label={name}
        onClick={() => update(chooseLabel(state, name, props))}
        className={state.wrong === name ? 'animate-shake opacity-50' : ''}>{name}</KidButton>)}
    </div>}
  </WidgetBox>
}
