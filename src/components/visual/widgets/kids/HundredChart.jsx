import { useEffect, useRef, useState } from 'react'
import { chartRange, pattern, initChart, tap, showAll } from './hundredChart'
import { range } from './util'
import { KidButton, WidgetBox } from './ui'

// A hundred chart (or part of one). mode "tap": color squares; with a step,
// only the skip-count squares take color and a wrong square wiggles.
// mode "show": the pattern is already colored. The colored numbers are
// listed under the chart so the pattern can be read out loud.
export default function HundredChart({ from = 1, to = 100, step, start, mode = 'tap', highlight = [], showButton = false, showList = true, onState }) {
  const r = chartRange({ from, to })
  const props = { step, start, from: r.from, to: r.to }
  const [state, setState] = useState(() => (mode === 'show' ? showAll(initChart(highlight), props) : initChart(highlight)))
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const update = next => {
    setState(next)
    onState?.(next)
    if (next.wrong !== null) {
      clearTimeout(timer.current)
      timer.current = setTimeout(() => setState(s => ({ ...s, wrong: null })), 450)
    }
  }
  const pat = pattern(props)
  // blank squares first so every column keeps the same ones digit
  const lead = r.from === 0 ? 0 : (r.from - 1) % 10
  const cells = range(r.from, r.to)
  const found = pat.length ? pat.filter(n => state.colored.includes(n)) : state.colored
  return <WidgetBox>
    <div className="grid w-full max-w-lg grid-cols-10 gap-1" data-testid="hundred-chart">
      {Array.from({ length: lead }, (_, i) => <span key={`x${i}`} />)}
      {cells.map(n => {
        const on = state.colored.includes(n)
        return <button key={n} type="button" data-n={n} data-on={on ? 'yes' : 'no'} disabled={mode === 'show'}
          onClick={() => update(tap(state, n, props))}
          style={{ touchAction: 'manipulation' }}
          className={`aspect-square min-h-8 rounded-lg border-2 text-sm font-extrabold tabular-nums sm:text-lg disabled:opacity-100 ${on ? 'border-orange-600 bg-orange-400 text-white' : 'border-slate-200 bg-white text-slate-700'} ${state.wrong === n ? 'animate-shake border-red-400 bg-red-50' : ''}`}>
          {n}
        </button>
      })}
    </div>
    {showButton && mode === 'tap' && pat.length > 0 && <KidButton onClick={() => update(showAll(state, props))}>Show me the pattern</KidButton>}
    {showList && found.length > 0 && <p className="max-w-lg text-center text-xl font-black tabular-nums text-orange-700" data-testid="hundred-list">{found.join(', ')}</p>}
  </WidgetBox>
}
