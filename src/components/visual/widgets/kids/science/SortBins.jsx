import { useState } from 'react'
import { initSort, select, drop, inBin, allSorted } from './sortBins'
import { CardPicture } from './Pics'
import { WidgetBox } from '../ui'

// A card that is a whole phrase ("Ran home.") is quoted; a thing is "the key".
const named = card => (card.emoji || card.pic ? `the ${card.label}` : `“${card.label}”`)
const cap = s => s.charAt(0).toUpperCase() + s.slice(1)

// Sort cards into bins with two taps: tap a card, then tap its bin. No
// dragging. A wrong bin wiggles and the card stays picked; a card that has
// a "why" shows it once it lands.
export default function SortBins({ bins = [], cards = [], onState }) {
  const [state, setState] = useState(() => initSort({ cards }))
  const [wiggle, setWiggle] = useState(0)
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.(next)
    if (next.last && !next.last.ok) setWiggle(w => w + 1)
  }
  const picked = state.selected === null ? null : cards[state.selected]
  const pool = cards.map((c, i) => ({ c, i })).filter(({ i }) => state.placed[i] === null)
  const last = state.last
  // Three bins share a phone's width: sorted cards show as pictures only there.
  const narrow = bins.length === 3 && cards.every(c => c.emoji || c.pic)
  const message = last && !last.ok
    ? `Not that box. Where does ${named(cards[last.card])} go?`
    : allSorted(state) ? 'All sorted! Great job.'
    : last?.ok ? cards[last.card].why || `Yes! ${cap(cards[last.card].label)}: ${bins.find(b => b.id === last.bin)?.label}.`
      : picked ? `Where does ${named(picked)} go? Tap a box.`
        : 'Tap a card. Then tap the box it goes in.'
  return <WidgetBox>
    {pool.length > 0 && <div className="flex min-h-24 w-full flex-wrap justify-center gap-2" role="group" aria-label="Cards to sort" data-testid="sort-pool">
      {pool.map(({ c, i }) => {
        const on = state.selected === i
        return <button key={`${i}-${on && last && !last.ok ? wiggle : 0}`} type="button" data-card={i} onClick={() => update(select(state, i))} aria-pressed={on}
          style={{ touchAction: 'manipulation' }}
          className={`flex min-h-24 min-w-[5.5rem] max-w-[10rem] flex-col items-center justify-center gap-1 rounded-2xl border-4 px-2 py-2 text-base font-extrabold leading-tight transition active:translate-y-1
            ${on ? '-translate-y-1 border-sky-500 bg-sky-50 text-sky-900 shadow-[0_6px_0_#0369A1]' : 'border-amber-200 bg-white text-slate-800 shadow-[0_4px_0_#FCD34D]'}
            ${on && last && !last.ok ? 'animate-shake' : ''}`}>
          <CardPicture card={c} size={40} />
          <span className="break-words text-center">{c.label}</span>
        </button>
      })}
    </div>}
    <p aria-live="polite" className={`min-h-7 text-center text-lg font-bold ${last && !last.ok ? 'text-amber-700' : last?.ok ? 'text-emerald-700' : 'text-slate-600'}`}>{message}</p>
    <div className={`grid w-full gap-3 ${bins.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`} role="group" aria-label="Boxes">
      {bins.map(b => {
        const inside = inBin(state, b.id)
        const bad = last && !last.ok && last.bin === b.id
        return <button key={`${b.id}-${bad ? wiggle : 0}`} type="button" data-bin={b.id} onClick={() => update(drop(state, b.id, cards))}
          style={{ touchAction: 'manipulation' }}
          className={`flex min-h-36 flex-col items-center gap-2 rounded-3xl border-4 p-2 transition
            ${picked ? 'border-dashed border-sky-400 bg-sky-50' : 'border-slate-200 bg-slate-50'}
            ${bad ? 'animate-shake' : ''}`}>
          <span className={`flex items-center gap-1 font-black leading-tight text-slate-800 ${bins.length === 3 ? 'flex-col text-lg sm:flex-row sm:text-xl' : 'text-xl'}`}>
            {b.emoji && <span aria-hidden="true">{b.emoji}</span>}{b.label}
          </span>
          <span className="flex flex-wrap justify-center gap-1">
            {inside.map(i => <span key={i} data-sorted={i} title={cards[i].label} className="flex min-w-0 max-w-full items-center gap-1 rounded-xl bg-white px-2 py-1 text-sm font-bold leading-tight text-slate-700 shadow animate-bounce-in">
              <CardPicture card={cards[i]} size={narrow ? 30 : 22} />
              <span className={narrow ? 'sr-only sm:not-sr-only' : 'min-w-0 break-words'}>{cards[i].label}</span>
            </span>)}
          </span>
        </button>
      })}
    </div>
  </WidgetBox>
}
