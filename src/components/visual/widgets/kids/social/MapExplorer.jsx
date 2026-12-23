import { useState } from 'react'
import { getMap, legend, initMap, tapHit, nameOfHit } from './mapExplorer'
import { MapIcon, LineSample, CompassRose } from './mapIcons'
import { LINE_STYLE } from './maps'
import { tapProps } from '../tap'
import { WidgetBox } from '../ui'
import { speakEnglish } from '../../../../../lib/speech'

const TOP = 84 // height of the title and compass band above the map
const W = 320, H = 260

const cap = s => s.charAt(0).toUpperCase() + s.slice(1)

// A made-up map with a title, a compass rose and a legend. With no tasks,
// tap anything to hear what it is. With tasks, the child taps what each
// task asks for ("Tap the school", "What is north of the pond?").
export default function MapExplorer({ map: mapId = 'town', tasks = [], labels = false, onState }) {
  const map = getMap(mapId)
  const keyList = legend(mapId)
  const [state, setState] = useState(initMap)
  const [flash, setFlash] = useState(0)
  const task = tasks[state.task]

  const onHit = hit => {
    const next = tapHit(state, hit, { map: mapId, tasks })
    if (next === state) return
    setState(next)
    setFlash(f => f + 1)
    onState?.(next)
    const name = nameOfHit(mapId, hit)
    if (!tasks.length) speakEnglish(cap(name))
    else if (next.last.right) speakEnglish(next.done ? `Yes! ${cap(name)}. All done!` : `Yes! ${tasks[next.task].prompt}`)
    else speakEnglish(`That is ${name}. ${task.prompt}`)
  }
  const hitProps = hit => tapProps(() => onHit(hit), { label: nameOfHit(mapId, hit) })
  const lastRight = state.last?.right ? state.last.hit : null
  const lines = map.places.filter(p => p.line)
  const points = map.places.filter(p => !p.line)

  return <WidgetBox className="wide:max-w-3xl wide:gap-1">
    {tasks.length > 0 && <div className="w-full text-center" data-testid="map-task">
      <p className="text-sm font-black uppercase tracking-widest text-slate-500">{state.done ? 'All done' : `${state.task + 1} of ${tasks.length}`}</p>
      <p className="text-2xl font-black text-slate-800">{state.done ? '⭐ You did every one!' : task.prompt}</p>
    </div>}
    {/* Above the map: under it, the Next bar can hide what he tapped. */}
    <p key={flash} aria-live="polite" data-testid="map-said"
      className={`min-h-8 text-center text-xl sm:text-2xl font-black ${state.last && !state.last.right ? 'animate-shake text-amber-700' : 'animate-pop text-emerald-700'}`}>
      {state.last ? (state.last.right ? cap(nameOfHit(mapId, state.last.hit)) + (tasks.length ? '. Yes!' : '') : `That is ${nameOfHit(mapId, state.last.hit)}. Try again!`) : tasks.length ? '\u00a0' : 'Tap the map!'}
    </p>
    <div className="flex w-full flex-col items-center gap-3 md:flex-row md:items-start md:justify-center">
    <svg viewBox={`0 0 ${W} ${TOP + H + 4}`} className="w-full max-w-[460px] md:max-w-[400px] wide:max-h-[46vh]" data-testid="map-explorer" data-map={mapId}>
      <g data-hit="title" {...hitProps('title')}>
        <rect x={6} y={14} width={214} height={50} rx={12} fill={lastRight === 'title' ? '#D1FAE5' : '#FFFFFF'} stroke="#334155" strokeWidth={2.5} />
        <text x={113} y={48} textAnchor="middle" fontSize={24} fontWeight={900} fill="#0F172A">{map.title}</text>
      </g>
      <CompassRose cx={272} cy={40} r={21} picked={lastRight?.startsWith('compass:') ? lastRight.slice(8) : null} hitProps={hitProps} />
      <g transform={`translate(0 ${TOP})`}>
        <rect x={2} y={0} width={W - 4} height={H} rx={10} fill={map.land} stroke="#334155" strokeWidth={3} />
        <clipPath id={`clip-${mapId}`}><rect x={2} y={0} width={W - 4} height={H} rx={10} /></clipPath>
        <g clipPath={`url(#clip-${mapId})`}>
          {lines.map(p => {
            const st = LINE_STYLE[p.kind] || LINE_STYLE.road
            const d = 'M' + p.line.map(pt => pt.join(' ')).join(' L')
            const on = lastRight === `place:${p.id}`
            return <g key={p.id} data-hit={`place:${p.id}`} {...hitProps(`place:${p.id}`)}>
              <path d={d} fill="none" stroke="transparent" strokeWidth={30} />
              {on && <path d={d} fill="none" stroke="#34D399" strokeWidth={st.width + 10} strokeLinecap="round" opacity={0.7} />}
              <path d={d} fill="none" stroke={st.stroke} strokeWidth={st.width} strokeDasharray={st.dash} strokeLinecap="round" strokeLinejoin="round" />
              {st.center && <path d={d} fill="none" stroke={st.center} strokeWidth={2} strokeDasharray="8 8" />}
            </g>
          })}
        </g>
        {points.map(p => {
          const on = lastRight === `place:${p.id}`
          return <g key={p.id} data-hit={`place:${p.id}`} {...hitProps(`place:${p.id}`)}>
            <circle cx={p.x} cy={p.y} r={30} fill={on ? '#A7F3D0' : 'transparent'} stroke={on ? '#059669' : 'none'} strokeWidth={3} />
            <MapIcon kind={p.kind} x={p.x} y={p.y} />
            {labels && <text x={p.x} y={p.y + 34} textAnchor="middle" fontSize={12} fontWeight={800} fill="#0F172A" stroke="#FFFFFF" strokeWidth={3} paintOrder="stroke">{cap(p.name.replace(/^the /, ''))}</text>}
          </g>
        })}
      </g>
    </svg>
    <div className="w-full max-w-[460px] rounded-2xl border-2 border-slate-300 bg-white p-2 md:w-60 md:shrink-0" data-testid="map-legend">
      <button type="button" onClick={() => onHit('legend')} style={{ touchAction: 'manipulation' }}
        className={`mb-1 min-h-11 w-full rounded-xl text-center text-base font-black uppercase tracking-widest ${lastRight === 'legend' ? 'bg-emerald-100 text-emerald-800' : 'text-slate-500'}`}>Legend</button>
      <div className="grid grid-cols-3 gap-1 sm:grid-cols-4 md:grid-cols-2">
        {keyList.map(({ kind, name }) => {
          const on = lastRight === `legend:${kind}`
          return <button key={kind} type="button" data-hit={`legend:${kind}`} onClick={() => onHit(`legend:${kind}`)} style={{ touchAction: 'manipulation' }}
            className={`flex min-h-14 flex-col items-center justify-center rounded-xl border-2 px-0.5 py-0.5 text-center text-sm font-bold leading-tight ${on ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : 'border-slate-100 bg-slate-50 text-slate-700'}`}>
            <svg viewBox="-12 -10 68 68" className="h-9 w-9 shrink-0" aria-hidden="true">
              {LINE_STYLE[kind] ? <LineSample kind={kind} /> : <MapIcon kind={kind} x={22} y={24} />}
            </svg>
            <span>{name}</span>
          </button>
        })}
      </div>
    </div>
    </div>
  </WidgetBox>
}
