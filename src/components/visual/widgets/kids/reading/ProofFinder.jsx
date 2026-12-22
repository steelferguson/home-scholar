import { useState } from 'react'
import { initProof, tapSentence, sortStatement, itemsFor, revealing, allDone, BINS } from './proofFinder'
import { indexes } from './text'
import ShortText, { Prompt, Feedback } from './ShortText'
import { WidgetBox } from '../ui'

// Proof finder: read a short text, then prove answers with a sentence (find)
// or sort statements into In the text / Not in the text (sort). Silent on
// purpose: he does the reading.
export default function ProofFinder({ title, sentences = [], mode = 'find', questions = [], statements = [], onState }) {
  const props = { mode, questions, statements }
  const items = itemsFor(props)
  const [state, setState] = useState(() => initProof(props))
  const [wiggle, setWiggle] = useState(0)
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.(next)
    if (next.last && !next.last.ok) setWiggle(w => w + 1)
  }
  const current = items[state.at]
  const last = state.last
  const done = allDone(state)
  const reveal = !done && revealing(state)

  const marks = {}
  if (mode === 'find') state.found.forEach(i => { marks[i] = 'found' })
  else if (last?.ok && items[last.item]?.inText) indexes(items[last.item].proof).forEach(i => { marks[i] = 'found' })
  if (mode === 'find' && last && !last.ok && !done) marks[last.sentence] = 'wrong'
  if (reveal && (mode === 'find' || current?.inText)) indexes(current.proof).forEach(i => { marks[i] = 'reveal' })

  let message = null
  let tone = 'plain'
  if (mode === 'find') {
    if (last?.ok) { tone = 'good'; message = `Yes! That sentence proves it.${items[last.item].answer ? ` ${items[last.item].answer}` : ''}` }
    else if (last && reveal) { tone = 'oops'; message = 'Look at the glowing sentence. Read it, then tap it.' }
    else if (last) { tone = 'oops'; message = 'Does that sentence answer the question? Read it again, then try another one.' }
  } else if (last) {
    const s = items[last.item]
    if (last.ok && s.inText) { tone = 'good'; message = 'Yes! The text says it. The green sentence proves it.' }
    else if (last.ok) { tone = 'good'; message = s.why || 'Yes! No sentence says that. It is not in the text.' }
    else if (reveal) { tone = 'oops'; message = current.inText ? 'Look at the glowing sentence. It says this.' : 'No sentence says this. It is not in the text.' }
    else { tone = 'oops'; message = current.inText ? 'Look again. Can you find a sentence that says it?' : 'Can you find a sentence that says that? If not, the text does not say it.' }
  }

  const feedback = <Feedback tone={tone}>{message || '\u00a0'}</Feedback>
  return <WidgetBox className="wide:max-w-3xl wide:gap-2">
    <ShortText title={title} sentences={sentences} marks={marks}
      onTap={mode === 'find' && !done ? i => update(tapSentence(state, i, props)) : undefined} />
    {done
      ? <Prompt tone="done">{mode === 'find' ? 'You proved every answer! 🔎' : 'All sorted! You checked the text. 🔎'}</Prompt>
      : mode === 'find'
        ? <Prompt>{items.length > 1 && <span className="block text-base font-bold text-sky-700">Question {state.at + 1} of {items.length}</span>}{current.ask}<span className="block text-base font-bold text-sky-700">Tap the sentence that proves it.</span></Prompt>
        : <>
          <p className="text-base font-bold text-slate-500">Statement {state.at + 1} of {items.length}</p>
          <p key={`s-${state.at}-${wiggle}`} className={`w-full rounded-2xl border-4 border-sky-300 bg-white px-4 py-3 text-center text-xl font-extrabold text-slate-800 shadow-[0_4px_0_#7DD3FC] sm:text-2xl ${last && !last.ok ? 'animate-shake' : 'animate-bounce-in'}`} data-testid="statement">“{current.text}”</p>
          {feedback}
          <div className="grid w-full grid-cols-2 gap-3" role="group" aria-label="Is it in the text?">
            {BINS.map(b => <button key={b.id} type="button" data-bin={b.id} onClick={() => update(sortStatement(state, b.id, props))}
              style={{ touchAction: 'manipulation' }}
              className={`flex min-h-20 flex-col items-center justify-center rounded-3xl border-4 px-2 py-2 text-xl font-black leading-tight transition active:translate-y-1 ${b.id === 'in' ? 'border-emerald-300 bg-emerald-50 text-emerald-900 shadow-[0_4px_0_#6EE7B7]' : 'border-violet-300 bg-violet-50 text-violet-900 shadow-[0_4px_0_#C4B5FD]'}`}>
              <span className="text-3xl" aria-hidden="true">{b.emoji}</span>{b.label}
            </button>)}
          </div>
        </>}
    {(done || mode === 'find') && feedback}
    {mode === 'sort' && state.finished > 0 && <div className="grid w-full grid-cols-2 gap-3 text-left text-base" data-testid="sorted">
      {BINS.map(b => <div key={b.id} className="rounded-2xl bg-slate-50 p-2">
        <p className="mb-1 font-black text-slate-700">{b.emoji} {b.label}</p>
        <ul className="space-y-1">
          {items.slice(0, state.finished).map((s, i) => ((s.inText ? 'in' : 'out') === b.id
            ? <li key={i} className="rounded-xl bg-white px-2 py-1 font-semibold leading-snug text-slate-700 shadow-sm">{s.text}</li> : null))}
        </ul>
      </div>)}
    </div>}
  </WidgetBox>
}
