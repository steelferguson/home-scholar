import { useState } from 'react'
import { family, initFacts, reveal } from './factFamily'
import { KidButton, WidgetBox } from './ui'

// A fact triangle: the whole on top, the two parts below. Tap each card to
// see one of the facts the three numbers make together.
export default function FactFamily({ numbers = [3, 5], op = 'add', revealAll = false, onState }) {
  const fam = family({ numbers, op })
  const [state, setState] = useState(() => {
    const s = initFacts(fam.facts.length)
    return revealAll ? { revealed: s.revealed.map(() => true) } : s
  })
  const open = i => {
    const next = reveal(state, i)
    if (next === state) return
    setState(next)
    onState?.(next)
  }
  const signs = op === 'multiply' ? '× ÷' : '+ -'
  return <WidgetBox>
    <svg viewBox="0 0 300 240" className="w-full" style={{ maxWidth: 320 }} data-testid="fact-family">
      <polygon points="150,22 30,214 270,214" fill="#FEF9C3" stroke="#CA8A04" strokeWidth={6} strokeLinejoin="round" />
      <circle cx={150} cy={64} r={34} fill="#FDE68A" stroke="#B45309" strokeWidth={4} />
      <text x={150} y={76} textAnchor="middle" fontSize={34} fontWeight={900} fill="#0F172A">{fam.whole}</text>
      <circle cx={76} cy={180} r={30} fill="#BAE6FD" stroke="#0369A1" strokeWidth={4} />
      <text x={76} y={191} textAnchor="middle" fontSize={30} fontWeight={900} fill="#0F172A">{fam.a}</text>
      <circle cx={224} cy={180} r={30} fill="#FED7AA" stroke="#C2410C" strokeWidth={4} />
      <text x={224} y={191} textAnchor="middle" fontSize={30} fontWeight={900} fill="#0F172A">{fam.b}</text>
      <text x={150} y={168} textAnchor="middle" fontSize={30} fontWeight={900} fill="#92400E">{signs}</text>
    </svg>
    <div className="grid w-full max-w-md grid-cols-2 gap-3" role="group" aria-label="Facts">
      {fam.facts.map((fact, i) => state.revealed[i]
        ? <p key={i} data-fact={i} className="flex min-h-14 items-center justify-center rounded-2xl border-2 border-emerald-300 bg-emerald-50 text-2xl font-black tabular-nums text-emerald-800 animate-bounce-in">{fact}</p>
        : <KidButton key={i} data-fact={i} tone="blue" onClick={() => open(i)} aria-label={`show fact ${i + 1}`} className="text-2xl">?</KidButton>)}
    </div>
  </WidgetBox>
}
