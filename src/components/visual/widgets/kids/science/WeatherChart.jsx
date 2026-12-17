import { useState } from 'react'
import { initWeather, tapDay, tally, scale, KIND_INFO } from './weatherChart'
import { WidgetBox } from '../ui'

// A week of weather. Tap a day to see its thermometer. In tally mode each
// day you tap is also counted into the chart below (once per day).
export default function WeatherChart({ days = [], mode = 'tally', showTemps = true, unit = 'F', onState }) {
  const [state, setState] = useState(() => initWeather({ days, mode }))
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.({ ...next, days })
  }
  const rows = tally(days, state.counted)
  const most = Math.max(1, ...rows.map(r => r.total))
  const sel = state.selected === null ? null : days[state.selected]
  const left = state.counted.filter(c => !c).length
  return <WidgetBox>
    <div className="grid w-full gap-1" style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }} role="group" aria-label="Days of the week" data-testid="weather-days">
      {days.map((d, i) => {
        const info = KIND_INFO[d.weather]
        const on = state.selected === i
        return <button key={i} type="button" data-day={i} onClick={() => update(tapDay(state, i, mode))} aria-pressed={on}
          aria-label={`${d.day}, ${info.label}${showTemps ? `, ${d.temp} degrees` : ''}`}
          style={{ touchAction: 'manipulation' }}
          className={`relative flex min-h-24 flex-col items-center justify-center gap-0.5 rounded-2xl border-4 px-0 py-1 transition active:translate-y-1
            ${on ? 'border-sky-500 bg-sky-50' : mode === 'tally' && state.counted[i] ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-white shadow-[0_3px_0_#CBD5E1]'}`}>
          <span className="text-sm font-black text-slate-600">{d.day}</span>
          <span className="text-3xl leading-none" aria-hidden="true">{info.emoji}</span>
          {showTemps && <span className="text-sm font-bold tabular-nums text-slate-700">{d.temp}°</span>}
          {mode === 'tally' && state.counted[i] && <span className="absolute -right-1 -top-2 rounded-full bg-emerald-500 px-1.5 text-xs font-black text-white" aria-hidden="true">✓</span>}
        </button>
      })}
    </div>
    <div className="flex w-full items-stretch gap-3">
      <Thermometer days={days} day={sel} showTemps={showTemps} unit={unit} />
      <div className="flex flex-1 flex-col justify-center gap-2 rounded-2xl bg-slate-50 p-2" data-testid="weather-tally">
        <p className="text-center text-base font-black text-slate-600">{mode === 'tally' && left ? `Tap each day to count it (${left} left)` : 'Weather this week'}</p>
        {rows.map(r => <div key={r.kind} className="flex items-center gap-2" data-kind={r.kind} data-count={r.count}>
          <span className="w-8 text-center text-2xl" aria-hidden="true">{KIND_INFO[r.kind].emoji}</span>
          <span className="w-16 text-sm font-extrabold text-slate-700">{KIND_INFO[r.kind].label}</span>
          <span className="flex flex-1 gap-1">
            {Array.from({ length: most }, (_, j) => <span key={j} className="h-6 flex-1 rounded"
              style={{ background: j < r.count ? KIND_INFO[r.kind].color : '#E2E8F0', maxWidth: 26 }} />)}
          </span>
          <span className="w-6 text-right text-xl font-black tabular-nums text-slate-800">{r.count}</span>
        </div>)}
      </div>
    </div>
  </WidgetBox>
}

// A tall thermometer with a scale every 5 degrees, numbers every 10.
function Thermometer({ days, day, showTemps, unit }) {
  const { lo, hi, tick, label } = scale(days)
  const top = 28, bottom = 214, x = 52
  const y = t => bottom - ((t - lo) / (hi - lo)) * (bottom - top)
  const level = day ? y(day.temp) : bottom
  const ticks = []
  for (let t = lo; t <= hi; t += tick) ticks.push(t)
  return <svg viewBox="0 0 110 260" className="w-28 shrink-0" data-testid="thermometer" aria-label={day ? `Thermometer for ${day.day}` : 'Thermometer'}>
    <text x={55} y={16} textAnchor="middle" fontSize={15} fontWeight={900} fill="#334155">{day ? day.day : 'Tap a day'}</text>
    <rect x={x - 9} y={top - 8} width={18} height={bottom - top + 20} rx={9} fill="#FFFFFF" stroke="#475569" strokeWidth={3} />
    <rect x={x - 4} y={level} width={8} height={bottom - level + 12} fill="#EF4444" style={{ transition: 'y 0.5s, height 0.5s' }} />
    <circle cx={x} cy={bottom + 22} r={16} fill="#EF4444" stroke="#991B1B" strokeWidth={3} />
    {ticks.map(t => <g key={t}>
      <line x1={x + 9} x2={x + (t % label === 0 ? 22 : 16)} y1={y(t)} y2={y(t)} stroke="#334155" strokeWidth={t % label === 0 ? 3 : 2} />
      {t % label === 0 && <text x={x + 26} y={y(t) + 5} fontSize={15} fontWeight={800} fill="#334155">{t}</text>}
    </g>)}
    <text x={x - 14} y={top + 4} textAnchor="end" fontSize={13} fontWeight={800} fill="#64748B">°{unit}</text>
    {day && showTemps && <text x={x - 14} y={level + 5} textAnchor="end" fontSize={16} fontWeight={900} fill="#B91C1C">{day.temp}</text>}
  </svg>
}
