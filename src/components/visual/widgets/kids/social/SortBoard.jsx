import { useState } from 'react'
import { initSort, choose } from './sort'
import { WidgetBox } from '../ui'
import { speakEnglish } from '../../../../../lib/speech'

const BIN_LOOK = [
  'border-sky-300 bg-sky-50 shadow-[0_4px_0_#7DD3FC]',
  'border-orange-300 bg-orange-50 shadow-[0_4px_0_#FDBA74]',
  'border-violet-300 bg-violet-50 shadow-[0_4px_0_#C4B5FD]',
]

// One card at a time: tap the bin it goes in. Sorted cards collect under
// their bin. Shared by social-sort and the sort mode of goods-services.
export default function SortBoard({ bins, items, onState }) {
  const [state, setState] = useState(() => initSort(items.length))
  const [flash, setFlash] = useState(0)
  const item = items[state.index]
  const done = state.index >= items.length
  const binName = id => bins.find(b => b.id === id)?.label ?? id

  const pick = binId => {
    const next = choose(state, binId, items)
    if (next === state) return
    setState(next)
    setFlash(f => f + 1)
    onState?.(next)
    const it = items[state.index]
    if (next.last.right) speakEnglish(`Yes! ${it.label}: ${binName(binId)}. ${it.why || ''}`)
    else speakEnglish('Not that one. Try the other one!')
  }

  const lastRight = state.last?.right ? items[state.last.index] : null
  return <WidgetBox>
    <div className="flex min-h-36 w-full items-center justify-center" data-testid="sort-card">
      {done
        ? <p className="animate-bounce-in text-3xl font-black text-emerald-700">⭐ All sorted!</p>
        : <div key={`${state.index}-${state.last && !state.last.right ? flash : 0}`}
          className={`flex w-full max-w-xs flex-col items-center gap-1 rounded-3xl border-4 border-slate-300 bg-white px-4 py-3 text-center shadow-lg ${state.last && !state.last.right ? 'animate-shake' : 'animate-bounce-in'}`}>
          {item.emoji && <span className="text-6xl" aria-hidden="true">{item.emoji}</span>}
          <span className="text-2xl font-black leading-tight text-slate-800">{item.label}</span>
          <span className="text-sm font-bold text-slate-400">{state.index + 1} of {items.length}</span>
        </div>}
    </div>
    <div className={`grid w-full gap-2 ${bins.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {bins.map((b, i) => <div key={b.id} className="flex flex-col gap-2">
        <button type="button" data-bin={b.id} onClick={() => pick(b.id)} disabled={done} style={{ touchAction: 'manipulation' }}
          className={`flex min-h-24 flex-col items-center justify-center rounded-2xl border-4 px-1 py-2 text-center transition active:translate-y-1 active:shadow-none disabled:active:translate-y-0 ${BIN_LOOK[i % 3]}`}>
          {b.emoji && <span className="text-4xl" aria-hidden="true">{b.emoji}</span>}
          <span className="text-2xl font-black text-slate-800">{b.label}</span>
          {b.note && <span className="text-sm font-bold leading-tight text-slate-500">{b.note}</span>}
        </button>
        <div className="flex min-h-10 flex-wrap justify-center gap-1" data-sorted={b.id}>
          {state.sorted.filter(s => s.bin === b.id).map(s => <span key={s.index} title={items[s.index].label}
            className="rounded-full bg-white px-2 py-0.5 text-2xl shadow" aria-label={items[s.index].label}>{items[s.index].emoji || '✓'}</span>)}
        </div>
      </div>)}
    </div>
    <p aria-live="polite" className="min-h-8 text-center text-xl font-bold">
      {state.last && !state.last.right && <span className="text-amber-700">Not that one. Try again!</span>}
      {lastRight && <span className="text-emerald-700">Yes! {lastRight.why || `${lastRight.label}: ${binName(state.last.bin)}.`}</span>}
    </p>
  </WidgetBox>
}
