import { useState } from 'react'
import BaseTen from '../../../../skill/displays/BaseTen'
import { initPlaceValue, columns, canStep, step, standardForm, expandedForm, wordForm, valueOf } from './placeValue'
import { KidButton, WidgetBox } from '../ui'
import { PLACE_LOOK } from './placeLook'

// A thousand: a big cube made of ten flats, drawn to stand beside the flats.
export function ThousandCube() {
  const s = 54, d = 18
  const lines = []
  for (let i = 1; i < 10; i++) {
    const t = (i * s) / 10
    lines.push(<line key={`f${i}`} x1={t} y1={d} x2={t} y2={d + s} />, <line key={`g${i}`} x1={0} y1={d + t} x2={s} y2={d + t} />)
  }
  return <svg viewBox={`-2 -2 ${s + d + 4} ${s + d + 4}`} className="h-[66px] w-[66px] sm:h-[86px] sm:w-[86px]" role="img" aria-label="thousand">
    <path d={`M0 ${d} l${d} ${-d} h${s} l${-d} ${d} z`} fill="#ddd6fe" stroke="#1e3a5f" strokeWidth="1" />
    <path d={`M${s} ${d} l${d} ${-d} v${s} l${-d} ${d} z`} fill="#a78bfa" stroke="#1e3a5f" strokeWidth="1" />
    <rect x="0" y={d} width={s} height={s} fill="#c4b5fd" stroke="#1e3a5f" strokeWidth="1" />
    <g stroke="#1e3a5f" strokeWidth="0.4" opacity="0.6">{lines}</g>
  </svg>
}

export function BlocksPicture({ n }) {
  const th = Math.floor(n / 1000), h = Math.floor(n / 100) % 10, t = Math.floor(n / 10) % 10, o = n % 10
  if (n === 0) return <p className="text-lg font-bold text-slate-400">No blocks yet</p>
  return <div className="flex flex-wrap items-end justify-center gap-3" data-testid="pv-blocks">
    {th > 0 && <ThousandCube />}
    <BaseTen hundreds={h} tens={t} ones={o} />
  </div>
}

// Hundreds, tens and ones columns with + and - buttons, the base-ten picture
// that matches, and the number in standard, expanded and word form.
export default function PlaceValueChart({ start = 0, max = 999, editable = true, showBlocks = true, showStandard = true, showExpanded = true, showWord = true, onState }) {
  const [state, setState] = useState(() => initPlaceValue({ start, max }))
  const cols = columns({ max })
  const press = (place, delta) => {
    const next = step(state, place, delta, { max })
    if (next === state) return
    setState(next)
    onState?.(next)
  }
  const n = valueOf(state)
  return <WidgetBox>
    <div className={`grid w-full gap-1.5 sm:gap-3 ${cols.length === 4 ? 'grid-cols-4' : 'grid-cols-3'}`} data-testid="place-value-chart" data-value={n}>
      {cols.map(place => {
        const look = PLACE_LOOK[place]
        return <div key={place} className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 py-2 ${look.bg} ${look.border}`}>
          <span className={`font-black uppercase ${cols.length === 4 ? 'text-[11px] tracking-tight sm:text-sm' : 'text-sm tracking-wide sm:text-base'} ${look.text}`}>{look.label}</span>
          {editable && <KidButton aria-label={`one more ${place.slice(0, -1)}`} disabled={!canStep(state, place, 1, { max })} onClick={() => press(place, 1)} className="w-14 px-0"><span className="text-3xl leading-none">+</span></KidButton>}
          <span data-place={place} className={`text-5xl font-black tabular-nums sm:text-6xl ${look.text}`}>{state[place]}</span>
          {editable && <KidButton aria-label={`one less ${place.slice(0, -1)}`} disabled={!canStep(state, place, -1, { max })} onClick={() => press(place, -1)} className="w-14 px-0"><span className="text-3xl leading-none">−</span></KidButton>}
        </div>
      })}
    </div>
    {showBlocks && <BlocksPicture n={n} />}
    <div className="flex w-full flex-col gap-1.5 text-center" aria-live="polite">
      {showStandard && <p className="text-4xl font-black tabular-nums text-slate-800" data-testid="pv-standard">{standardForm(state)}</p>}
      {showExpanded && <p className="rounded-xl bg-slate-50 px-3 py-1 text-2xl font-extrabold tabular-nums text-slate-700" data-testid="pv-expanded">{expandedForm(state)}</p>}
      {showWord && <p className="rounded-xl bg-slate-50 px-3 py-1 text-xl font-bold text-slate-600" data-testid="pv-word">{wordForm(state)}</p>}
    </div>
  </WidgetBox>
}
