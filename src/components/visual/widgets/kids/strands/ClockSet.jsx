import { useRef, useState } from 'react'
import Clock from '../../../../skill/displays/Clock'
import { initClock, add, togglePeriod, dragMinute, dragHour, hourOf, minuteOf, periodOf, digital, periodWord, timeWords, minuteAngle, hourAngle, BUTTON_MINUTES } from './clockSet'
import { KidButton, WidgetBox } from '../ui'
import Ask from './Ask'
import { feel } from '../../../../../lib/feedback'

const BUTTON_LABEL = { hour: '1 hour', five: '5 minutes', minute: '1 minute' }
const angDist = (a, b) => { const d = Math.abs(((a - b) % 360 + 360) % 360); return Math.min(d, 360 - d) }

// An analog clock (the same face as the practice sets) with hands he can
// drag, and big buttons that move the time for fingers that cannot drag
// precisely. The hour hand creeps along with the minutes, like a real clock.
export default function ClockSet({ hour = 12, minute = 0, period = 'am', ampm = false, editable = true, buttons = ['hour', 'five', 'minute'], snap = 5, showDigital = true, showWords = false, showLegend = true, questions, onState }) {
  const [state, setState] = useState(() => initClock({ hour, minute, period }))
  const drag = useRef(null)
  const svgRef = useRef(null)
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.(next)
  }

  const pointerAngle = e => {
    const r = svgRef.current.getBoundingClientRect()
    const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2)
    return { angle: (Math.atan2(y, x) * 180) / Math.PI + 90, dist: Math.hypot(x, y) / (r.width / 2) }
  }
  const down = e => {
    if (!editable) return
    const { angle, dist } = pointerAngle(e)
    const toMin = angDist(angle, minuteAngle(state)), toHour = angDist(angle, hourAngle(state))
    // Near both hands: a short reach means the short (hour) hand.
    const hand = toMin < 25 && toHour < 25 ? (dist < 0.55 ? 'hour' : 'minute') : toHour < toMin ? 'hour' : 'minute'
    drag.current = { hand, id: e.pointerId }
    feel('drag-pick')
    e.currentTarget.setPointerCapture?.(e.pointerId)
    move(e)
  }
  const move = e => {
    if (!drag.current || drag.current.id !== e.pointerId) return
    const { angle } = pointerAngle(e)
    update(drag.current.hand === 'minute' ? dragMinute(state, angle, snap) : dragHour(state, angle, snap))
  }
  const up = e => { if (drag.current?.id === e.pointerId) { drag.current = null; feel('drag-drop') } }

  const sun = periodOf(state) === 'am'
  return <WidgetBox>
    <div className="relative" data-testid="clock-set" data-hour={hourOf(state)} data-minute={minuteOf(state)} data-period={periodOf(state)}>
      <Clock hour={hourOf(state)} minute={minuteOf(state)} size="w-64 h-64 sm:w-72 sm:h-72" />
      {editable && <svg ref={svgRef} viewBox="0 0 200 200" className="absolute inset-0 h-full w-full" style={{ touchAction: 'none', cursor: 'grab' }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Drag the clock hands" role="application">
        <circle cx="100" cy="100" r="100" fill="transparent" />
      </svg>}
    </div>
    {showLegend && <p className="text-center text-base font-bold text-slate-500"><span className="text-red-600">Short red hand: hour.</span> <span className="text-[#2563eb]">Long blue hand: minutes.</span></p>}
    {showDigital && <div className="flex items-center gap-3" aria-live="polite">
      <span className="rounded-2xl bg-slate-900 px-5 py-1 font-mono text-5xl font-black tabular-nums text-emerald-300" data-testid="clock-digital">{digital(state)}</span>
      {ampm && <span className="text-3xl font-black text-slate-700">{periodWord(state)}</span>}
    </div>}
    {showWords && <p className="text-2xl font-extrabold text-slate-700" data-testid="clock-words">{timeWords(state)}</p>}
    {editable && <div className="flex w-full max-w-sm flex-col gap-2">
      {buttons.map(b => <div key={b} className="grid grid-cols-[4rem_1fr_4rem] items-center gap-2">
        <KidButton aria-label={`back ${BUTTON_LABEL[b]}`} onClick={() => update(add(state, -BUTTON_MINUTES[b]))} className="px-0"><span className="text-3xl leading-none">−</span></KidButton>
        <span className="text-center text-xl font-extrabold text-slate-600">{BUTTON_LABEL[b]}</span>
        <KidButton tone="blue" aria-label={`ahead ${BUTTON_LABEL[b]}`} onClick={() => update(add(state, BUTTON_MINUTES[b]))} className="px-0"><span className="text-3xl leading-none">+</span></KidButton>
      </div>)}
      {ampm && <KidButton tone={sun ? 'go' : 'blue'} onClick={() => update(togglePeriod(state))} aria-label={sun ? 'switch to p.m.' : 'switch to a.m.'}>
        <span aria-hidden="true">{sun ? '☀️' : '🌙'}</span> {sun ? 'a.m. (morning)' : 'p.m. (afternoon and night)'}
      </KidButton>}
    </div>}
    {Array.isArray(questions) && questions.length > 0 && <Ask questions={questions} onChange={a => onState?.({ ...state, answered: a.answered })} />}
  </WidgetBox>
}
