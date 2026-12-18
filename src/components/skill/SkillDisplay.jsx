import Clock from './displays/Clock'
import Coins from './displays/Coins'
import BaseTen from './displays/BaseTen'
import NumberLine from './displays/NumberLine'
import Ruler from './displays/Ruler'
import { BarGraph, Pictograph } from './displays/Graphs'
import Fraction from './displays/Fraction'
import { Polygon, Solid } from './displays/Shapes'
import Area from './displays/Area'
import Compose from './displays/Compose'
import Estimate from './displays/Estimate'
import { fmt } from '../../lib/mathgen/item.js'

// The box a typed answer lands in, inside the problem itself (vertical sums,
// equations, sequences). `slot` = { text, state: 'typing' | 'right' | 'wrong', wrongText? }
export function AnswerBox({ slot, className = '' }) {
  const state = slot?.state || 'typing'
  return <span className={`inline-flex items-center gap-2 ${className}`}>
    {state === 'wrong' && slot.wrongText && <span className="text-red-600 line-through decoration-4 px-1" data-testid="wrong">{slot.wrongText}</span>}
    <span data-testid="answer" className={`inline-block min-w-[2.2ch] text-center rounded-xl px-2 border-4 ${state === 'wrong' ? 'bg-yellow-300 border-yellow-400 text-teal-950'
      : state === 'right' ? 'bg-green-100 border-green-500 text-green-800' : 'bg-teal-50 border-dashed border-teal-400 text-teal-900'}`}>{slot?.text || '\u00a0'}</span>
  </span>
}

function Vertical({ op, rows, slot }) {
  const width = Math.max(...rows.map((r) => String(r).length), (slot?.text || '').length)
  const pad = (s) => String(s).padStart(width, '\u2007')
  return <div className="font-mono font-extrabold text-5xl sm:text-6xl text-teal-950 leading-tight tabular-nums" data-testid="vertical">
    {rows.map((r, i) => <div key={i} className="flex justify-end gap-3">
      <span className="w-[1ch] text-teal-700">{i === rows.length - 1 ? (op === '-' ? '\u2212' : '+') : ''}</span>
      <span className="whitespace-pre">{pad(r)}</span>
    </div>)}
    <div className="border-t-[6px] border-teal-900 mt-1 pt-1 flex justify-end">
      <AnswerBox slot={slot ? { ...slot, text: slot.text ? pad(slot.text).trimStart() : '' } : null} />
    </div>
  </div>
}

function Equation({ parts, slot }) {
  return <div className="flex flex-wrap items-center justify-center gap-3 text-5xl sm:text-6xl font-extrabold text-teal-950 tabular-nums" data-testid="equation">
    {parts.map((p, i) => p === null ? <AnswerBox key={i} slot={slot} />
      : <span key={i}>{typeof p === 'number' ? fmt(p) : p === '-' ? '\u2212' : p}</span>)}
  </div>
}

function Sequence({ terms, slot }) {
  // Terms sit in separate tiles, not a comma list: a comma would read as part of 1,025.
  const big = terms.some((t) => t !== null && t >= 1000)
  return <div className={`flex flex-wrap items-center justify-center gap-2 sm:gap-3 font-extrabold text-teal-950 tabular-nums ${big ? 'text-2xl sm:text-4xl' : 'text-3xl sm:text-5xl'}`} data-testid="sequence">
    {terms.map((t, i) => t === null ? <AnswerBox key={i} slot={slot} />
      : <span key={i} className="rounded-xl bg-teal-50 px-2 py-1">{fmt(t)}</span>)}
  </div>
}

function Pairs({ count }) {
  const cols = Math.ceil(count / 2)
  return <div className="flex flex-wrap justify-center gap-x-3 gap-y-3 max-w-sm" data-testid="pairs">
    {Array.from({ length: cols }, (_, c) => <div key={c} className="flex flex-col gap-1.5 rounded-full bg-teal-50 p-1.5">
      {[0, 1].map((r) => c * 2 + r < count && <span key={r} className="block w-7 h-7 rounded-full bg-orange-400 border-2 border-orange-700" />)}
    </div>)}
  </div>
}

function Groups({ groups, each, emoji, share }) {
  if (share) {
    // Sharing: the whole pile, then the empty groups waiting to be filled.
    return <div className="flex flex-col items-center gap-3" data-testid="groups">
      <div className="flex flex-wrap justify-center gap-1 text-3xl max-w-sm" aria-label={`${each} in all`}>
        {Array.from({ length: each }, (_, i) => <span key={i} aria-hidden="true">{emoji}</span>)}
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {Array.from({ length: share }, (_, i) => <span key={i} className="w-16 h-16 rounded-full border-4 border-dashed border-teal-400 bg-teal-50" />)}
      </div>
    </div>
  }
  return <div className="flex flex-wrap justify-center gap-3 max-w-md" data-testid="groups">
    {Array.from({ length: groups }, (_, g) => <div key={g} className={`grid ${each > 4 ? 'grid-cols-3' : 'grid-cols-2'} place-items-center gap-0.5 p-2 rounded-3xl border-4 border-teal-400 bg-teal-50 text-xl sm:text-2xl leading-none`}>
      {Array.from({ length: each }, (_, i) => <span key={i} aria-hidden="true">{emoji}</span>)}
    </div>)}
  </div>
}

function Compare({ left, right, chosen }) {
  const side = (t) => <span className={`flex-1 text-center font-extrabold text-teal-950 tabular-nums leading-tight ${t.length > 10 ? 'text-xl sm:text-3xl' : t.length > 6 ? 'text-2xl sm:text-4xl' : 'text-4xl sm:text-6xl'}`}>{t}</span>
  return <div className="flex items-center justify-center gap-3 sm:gap-6 w-full" data-testid="compare">
    {side(left.text)}
    <span className="shrink-0 w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-4 border-dashed border-teal-400 bg-teal-50 flex items-center justify-center text-5xl font-black text-teal-900">{chosen || ''}</span>
    {side(right.text)}
  </div>
}

// One problem picture. Unknown kinds draw nothing (the prompt still shows),
// so newer content never crashes an older player.
export default function SkillDisplay({ display, slot, chosen }) {
  if (!display) return null
  switch (display.kind) {
    case 'text': return <p className={`text-center font-extrabold text-teal-950 tabular-nums ${display.words || display.text.length > 14 ? 'text-3xl sm:text-4xl' : 'text-5xl sm:text-6xl'}`} data-testid="text">{display.text}</p>
    case 'vertical': return <Vertical {...display} slot={slot} />
    case 'equation': return <Equation {...display} slot={slot} />
    case 'sequence': return <Sequence {...display} slot={slot} />
    case 'base_ten': return <BaseTen {...display} />
    case 'compare': return <Compare {...display} chosen={chosen} />
    case 'number_line': return <NumberLine {...display} />
    case 'pairs': return <Pairs {...display} />
    case 'groups': return <div className="flex flex-col items-center gap-3">
      <p className="text-xl sm:text-2xl font-bold text-teal-950 text-center leading-snug">{display.story}</p>
      <Groups {...display} />
    </div>
    case 'story': return <div className="flex items-start gap-3" data-testid="story">
      <span className="text-4xl sm:text-5xl shrink-0" aria-hidden="true">{display.emoji}</span>
      <p className="text-xl sm:text-2xl font-bold text-teal-950 leading-snug">{display.text}</p>
    </div>
    case 'scene': return <div className="flex flex-col items-center gap-2" data-testid="scene">
      <span className="text-7xl" aria-hidden="true">{display.emoji}</span>
      <p className="text-2xl sm:text-3xl font-extrabold text-teal-950 text-center">{display.text}</p>
    </div>
    case 'clock': return <Clock hour={display.hour} minute={display.minute} />
    case 'coins': return <Coins coins={display.coins} />
    case 'ruler': return <Ruler {...display} />
    case 'bar_graph': return <BarGraph {...display} />
    case 'pictograph': return <Pictograph {...display} />
    case 'fraction': return <Fraction {...display} />
    case 'polygon': return <Polygon {...display} />
    case 'solid': return <Solid solid={display.solid} />
    case 'area': return <Area shapes={display.shapes} />
    case 'compose': return <Compose {...display} />
    case 'estimate': return <Estimate {...display} />
    case 'order': return null // the order picker shows the numbers
    default: return null
  }
}

// Small picture inside a choice button.
export function ChoicePicture({ display }) {
  if (display?.kind === 'fraction') return <Fraction {...display} small />
  if (display?.kind === 'polygon') return <Polygon {...display} small />
  if (display?.kind === 'solid') return <Solid solid={display.solid} small />
  if (display?.kind === 'compose') return <Compose {...display} small />
  return null
}
