import { useState } from 'react'
import { cardInfo, initCards, flip } from './symbols'
import { UsFlag, TexasFlag, LibertyBell, Alamo, Bluebonnet, LoneStar } from './symbolArt'
import { WidgetBox } from '../ui'
import { speakEnglish } from '../../../../../lib/speech'

const SYMBOL_ART = { 'us-flag': UsFlag, 'texas-flag': TexasFlag, 'liberty-bell': LibertyBell, alamo: Alamo, bluebonnet: Bluebonnet, 'lone-star': LoneStar }

function Picture({ card, big, small }) {
  const Art = SYMBOL_ART[card.id]
  const size = small ? 'h-10' : big ? 'h-28' : 'h-20'
  if (Art) return <Art className={`${size} w-auto max-w-full drop-shadow`} />
  return <span className={small ? 'text-3xl' : big ? 'text-8xl' : 'text-6xl'} aria-hidden="true">{card.emoji || '⭐'}</span>
}

// Flip cards: a symbol and its name on the front; tap to turn it over and
// see (and hear) what it stands for.
export default function Symbols({ cards = [], onState }) {
  const list = cards.map(cardInfo).filter(Boolean)
  const [state, setState] = useState(() => initCards(list.length))
  const one = list.length === 1
  const tap = i => {
    const next = flip(state, i)
    setState(next)
    onState?.(next)
    if (next.open.includes(i)) speakEnglish(`${list[i].name}. ${list[i].meaning}`)
    else speakEnglish(list[i].name)
  }
  return <WidgetBox>
    <div className={`grid w-full gap-3 ${one ? 'max-w-xs grid-cols-1' : 'grid-cols-2'}`} data-testid="symbols">
      {list.map((card, i) => {
        const open = state.open.includes(i)
        const seen = state.flipped.includes(i)
        return <button key={card.id} type="button" data-card={i} data-open={open ? 'yes' : 'no'} onClick={() => tap(i)} style={{ touchAction: 'manipulation' }}
          className={`relative flex min-h-48 flex-col items-center justify-center gap-2 rounded-3xl border-4 p-2 text-center transition active:translate-y-1 ${open ? 'animate-pop border-sky-400 bg-sky-50' : 'border-amber-300 bg-white shadow-[0_5px_0_#FCD34D]'}`}>
          {open
            ? <>
              <Picture card={card} small />
              <span className="text-lg font-black leading-tight text-sky-900">{card.name}</span>
              <span className="text-base font-bold leading-snug text-slate-700">{card.meaning}</span>
            </>
            : <>
              <Picture card={card} big={one} />
              <span className="text-lg font-black leading-tight text-slate-800">{card.name}</span>
              <span className="text-sm font-bold text-amber-700">Tap to turn over</span>
            </>}
          {seen && !open && <span className="absolute right-2 top-1 text-xl" aria-label="seen">✅</span>}
        </button>
      })}
    </div>
  </WidgetBox>
}
