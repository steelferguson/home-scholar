import { useState } from 'react'
import GrappleScene from './GrappleScene'
import { initCards, showAnswer, gradeCard } from './logic'
import { WidgetBox, KidButton } from '../ui'

// Flash cards: a picture and a question. Say the answer out loud, check it,
// then be honest. "Again" cards come back at the end of the pile.
export default function GrappleCards({ cards = [], onState }) {
  const [state, setState] = useState(() => initCards(cards.length))
  const update = next => { setState(next); onState?.(next) }
  const card = cards[state.pile[0]]
  if (!card) return <WidgetBox>
    <p className="animate-bounce-in py-6 text-center text-3xl font-black text-emerald-700">⭐ You know every card!</p>
    <KidButton onClick={() => setState(initCards(cards.length))}>Go again</KidButton>
  </WidgetBox>
  return <WidgetBox>
    <p className="w-full text-base font-black uppercase tracking-wide text-sky-700" data-testid="grapple-card-count">{state.known} of {state.total} known</p>
    <GrappleScene key={state.pile[0]} step={card} view={card.view} showMarks={state.shown} />
    <h3 className="w-full text-2xl font-black leading-tight text-slate-900 sm:text-3xl">{card.q}</h3>
    {!state.shown
      ? <KidButton tone="blue" className="w-full" onClick={() => update(showAnswer(state))} data-testid="grapple-show">Say it, then tap to check</KidButton>
      : <>
        <ol className="flex w-full list-decimal flex-col gap-1 rounded-2xl border-2 border-emerald-300 bg-emerald-50 py-3 pl-10 pr-4 text-xl font-bold leading-snug text-slate-800" data-testid="grapple-answer">
          {card.a.map((line, i) => <li key={i}>{line}</li>)}
        </ol>
        <div className="flex w-full gap-2">
          <KidButton className="flex-1" onClick={() => update(gradeCard(state, false))} data-testid="grapple-again">↻ Again</KidButton>
          <KidButton tone="green" className="flex-1" onClick={() => update(gradeCard(state, true))} data-testid="grapple-got">✓ Got it</KidButton>
        </div>
      </>}
  </WidgetBox>
}
