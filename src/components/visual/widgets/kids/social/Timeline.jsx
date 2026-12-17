import { useState } from 'react'
import { trayOrder, initTimeline, place, hear } from './timeline'
import { WidgetBox } from '../ui'
import { speakEnglish } from '../../../../../lib/speech'

const ZONE = {
  past: { name: 'Past', band: 'bg-amber-50', tag: 'bg-amber-200 text-amber-900' },
  present: { name: 'Present', band: 'bg-emerald-50', tag: 'bg-emerald-200 text-emerald-900' },
  future: { name: 'Future', band: 'bg-sky-50', tag: 'bg-sky-200 text-sky-900' },
}

// A timeline that runs down the screen, earliest at the top. order: tap the
// cards in the tray in the order they happened. show: every event is on the
// line already; tap one to hear it.
export default function Timeline({ events = [], mode = 'order', startLabel = 'First', endLabel = 'Last', zones = false, onState }) {
  const [state, setState] = useState(() => initTimeline(events.length, mode))
  const [flash, setFlash] = useState(0)
  const tray = trayOrder(events).filter(i => i >= state.placed)
  const update = next => { setState(next); setFlash(f => f + 1); onState?.(next) }
  const say = e => [e.label, e.when].filter(Boolean).join('. ')

  const pick = i => {
    const next = place(state, i)
    if (next === state) return
    update(next)
    speakEnglish(next.last.right ? (next.placed >= events.length ? `${say(events[i])}. You did it!` : say(events[i])) : 'Not yet. What came before that?')
  }
  const tapEvent = i => { if (mode === 'show') { update(hear(state, i)); speakEnglish(say(events[i])) } }

  const rows = events.map((e, i) => {
    const shown = i < state.placed
    const z = zones ? ZONE[e.time] : null
    const firstOfZone = zones && (i === 0 || events[i - 1].time !== e.time)
    return <li key={i} className={`relative flex items-stretch gap-3 ${z ? z.band : ''} ${firstOfZone && i > 0 ? 'border-t-2 border-dashed border-slate-300' : ''}`}>
      <div className="relative flex w-10 shrink-0 justify-center">
        <div className="absolute inset-y-0 w-2 bg-slate-400" />
        <div className={`relative z-10 mt-2 flex h-9 w-9 items-center justify-center rounded-full border-4 text-base font-black ${shown ? 'border-sky-700 bg-sky-500 text-white' : 'border-slate-400 bg-white text-slate-400'}`}>{i + 1}</div>
      </div>
      <div className="flex flex-1 flex-col justify-center py-1.5 pr-1">
        {firstOfZone && <span className={`mb-1 w-fit rounded-full px-3 py-0.5 text-sm font-black uppercase tracking-wider ${z.tag}`}>{z.name}</span>}
        {shown
          ? <button type="button" onClick={() => tapEvent(i)} data-event={i} style={{ touchAction: 'manipulation' }}
            className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 bg-white px-3 py-1 text-left shadow-sm ${state.last?.index === i ? 'border-emerald-400 animate-bounce-in' : 'border-slate-200'} ${mode === 'show' && state.heard.includes(i) ? 'border-emerald-400' : ''}`}>
            {e.emoji && <span className="text-3xl" aria-hidden="true">{e.emoji}</span>}
            <span className="flex flex-col">
              <span className="text-xl font-extrabold leading-tight text-slate-800">{e.label}</span>
              {e.when && <span className="text-base font-bold text-slate-500">{e.when}</span>}
            </span>
          </button>
          : <div className={`flex items-center rounded-2xl border-2 border-dashed px-3 font-black ${i === state.placed ? 'min-h-12 border-amber-400 bg-amber-50 text-2xl text-amber-600' : 'min-h-8 border-slate-300 text-base text-slate-300'}`}>?</div>}
      </div>
    </li>
  })

  return <WidgetBox>
    <div className="w-full rounded-2xl border-2 border-slate-200 bg-white p-2" data-testid="timeline">
      <p className="mb-1 text-center text-base font-black uppercase tracking-widest text-slate-500">⬆ {startLabel}</p>
      <ol className="flex flex-col">{rows}</ol>
      <p className="mt-1 text-center text-base font-black uppercase tracking-widest text-slate-500">⬇ {endLabel}</p>
    </div>
    {mode === 'order' && tray.length > 0 && <div className="w-full" data-testid="timeline-tray">
      <p className="mb-2 text-center text-xl font-extrabold text-slate-700">Tap what comes next:</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {tray.map(i => {
          const wrong = state.last && !state.last.right && state.last.index === i
          return <button key={`${i}-${wrong ? flash : 0}`} type="button" data-card={i} onClick={() => pick(i)} style={{ touchAction: 'manipulation' }}
            className={`flex min-h-16 items-center gap-3 rounded-2xl border-4 border-sky-200 bg-white px-3 text-left shadow-[0_4px_0_#BAE6FD] active:translate-y-1 active:shadow-none ${wrong ? 'animate-shake border-amber-300' : ''}`}>
            {events[i].emoji && <span className="text-3xl" aria-hidden="true">{events[i].emoji}</span>}
            <span className="text-xl font-extrabold leading-tight text-slate-800">{events[i].label}</span>
          </button>
        })}
      </div>
    </div>}
    <p aria-live="polite" className="min-h-8 text-center text-xl font-bold">
      {mode === 'order' && state.placed >= events.length && <span className="text-emerald-700">⭐ All in order!</span>}
      {mode === 'order' && state.placed < events.length && state.last && !state.last.right && <span className="text-amber-700">Not yet. What came before that?</span>}
    </p>
  </WidgetBox>
}
