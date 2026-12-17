import { useState } from 'react'
import { VIEWS, project, viewSize } from './geo'
import { regions, regionName, initWorld, tap } from './worldMap'
import { tapProps } from '../tap'
import { WidgetBox } from '../ui'
import { speakEnglish } from '../../../../../lib/speech'

const pathFor = (view, shapes) => shapes.map(shape => 'M' + shape.map(p => project(view, p).join(' ')).join(' L') + ' Z').join(' ')

// A simple world map (or North America) with tappable continents, countries
// and oceans. learn: tap anything to hear and see its name. find: tap the
// place the widget asks for, one after another.
export default function WorldMap({ view: viewId = 'world', mode = 'learn', targets = [], show = 'all', labels = false, highlight, onState }) {
  const view = VIEWS[viewId] || VIEWS.world
  const { width, height } = viewSize(view)
  const list = regions(viewId)
  const tappable = r => show === 'all' || r.kind === show
  const [state, setState] = useState(initWorld)
  const [flash, setFlash] = useState(0)
  const hl = highlight ?? (viewId === 'north-america' ? 'texas' : undefined)

  const target = mode === 'find' ? targets[state.found] : undefined
  const done = mode === 'find' && state.found >= targets.length

  const onTap = id => {
    const next = tap(state, id, { view: viewId, mode, targets })
    if (next === state) return
    setState(next)
    setFlash(f => f + 1)
    onState?.(next)
    const name = regionName(viewId, id)
    if (mode !== 'find') speakEnglish(name)
    else if (next.last.right) speakEnglish(next.found >= targets.length ? `Yes! ${name}. You found them all!` : `Yes! ${name}. Now find ${regionName(viewId, targets[next.found])}.`)
    else speakEnglish(`That is ${name}. Find ${regionName(viewId, targets[state.found])}.`)
  }

  const isOn = id => state.tapped.includes(id) || (mode === 'find' && targets.slice(0, state.found).includes(id))
  const showLabel = r => labels || isOn(r.id) || (r.id === hl && state.tapped.includes(hl))
  const last = state.last

  return <WidgetBox className="max-w-2xl">
    {mode === 'find' && <p className="text-center text-2xl font-black text-slate-800" data-testid="world-prompt">
      {done ? '⭐ You found them all!' : <>Find: <span className="text-sky-700">{regionName(viewId, target)}</span></>}
    </p>}
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full rounded-2xl border-4 border-sky-200" data-testid="world-map" data-view={viewId}>
      <rect x={0} y={0} width={width} height={height} fill="#BFE3F7" />
      {list.filter(r => r.kind === 'water').map(r => {
        const on = isOn(r.id)
        return <path key={r.id} d={pathFor(view, r.shapes)} data-region={r.id}
          fill={on ? '#7DD3FC' : '#BFE3F7'} stroke="none"
          {...(tappable(r) ? tapProps(() => onTap(r.id), { label: r.name }) : {})} />
      })}
      {view.others.map((shape, i) => <path key={`o${i}`} d={pathFor(view, [shape])} fill="#E2E8F0" stroke="#94A3B8" strokeWidth={1} pointerEvents="none" />)}
      {list.filter(r => r.kind === 'land').map(r => {
        const on = isOn(r.id)
        const isHl = r.id === hl
        return <path key={r.id} d={pathFor(view, r.shapes)} data-region={r.id}
          fill={r.color} stroke={on || isHl ? '#0F172A' : '#475569'} strokeWidth={on ? 3 : isHl ? 2.5 : 1.2} strokeLinejoin="round"
          opacity={on || isHl || mode === 'find' || !state.tapped.length ? 1 : 0.85}
          {...(tappable(r) ? tapProps(() => onTap(r.id), { label: r.name }) : {})} />
      })}
      {list.filter(r => r.kind === 'land' && r.hitRadius && tappable(r)).map(r => {
        const [x, y] = project(view, r.hitAt || r.label)
        return <circle key={`h${r.id}`} cx={x} cy={y} r={r.hitRadius * view.scale} fill="transparent" data-hit-circle={r.id} {...tapProps(() => onTap(r.id), { label: r.name })} />
      })}
      {view.lakes.map((shape, i) => <path key={`l${i}`} d={pathFor(view, [shape])} fill="#BFE3F7" stroke="#475569" strokeWidth={0.8} pointerEvents="none" />)}
      {hl && (() => {
        const r = list.find(x => x.id === hl)
        if (!r) return null
        const [x, y] = project(view, r.label)
        return <text x={x} y={y + 9} textAnchor="middle" fontSize={24} pointerEvents="none">⭐</text>
      })()}
      {list.filter(showLabel).map(r => {
        const [x, y] = project(view, r.label)
        const size = viewId === 'world' ? 24 : 21
        return <text key={`t${r.id}`} x={x} y={r.id === hl ? y - 16 : y} textAnchor="middle" fontSize={size} fontWeight={900}
          fill={r.kind === 'water' ? '#075985' : '#0F172A'} stroke="#FFFFFF" strokeWidth={5} paintOrder="stroke" pointerEvents="none"
          fontStyle={r.kind === 'water' ? 'italic' : 'normal'}>{r.name}</text>
      })}
    </svg>
    <p key={flash} aria-live="polite" data-testid="world-said"
      className={`min-h-12 text-center text-3xl font-black ${last && !last.right ? 'text-amber-700 animate-shake' : 'text-slate-800 animate-pop'}`}>
      {last ? (mode === 'find' && !last.right ? `That is ${regionName(viewId, last.id)}.` : regionName(viewId, last.id)) : mode === 'find' ? '' : 'Tap the map!'}
    </p>
  </WidgetBox>
}
