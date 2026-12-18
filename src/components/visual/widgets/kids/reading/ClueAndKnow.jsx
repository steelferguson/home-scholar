import { useState } from 'react'
import { initClues, tapClue, pickKnow, pickSo, revealing, allDone } from './clueAndKnow'
import { indexes } from './text'
import ShortText, { Prompt, Feedback } from './ShortText'
import { WidgetBox } from '../ui'

// Clue + what I know = what I can figure out. Each puzzle: tap the clue in
// the text, pick what you already know, then pick the idea they add up to.
// A made-up idea gets its own message: no clue points to it. Silent on
// purpose: he does the reading.
export default function ClueAndKnow({ title, sentences = [], puzzles = [], onState }) {
  const props = { puzzles }
  const [state, setState] = useState(() => initClues(props))
  const [wiggle, setWiggle] = useState(0)
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.(next)
    if (next.last && !next.last.ok) setWiggle(w => w + 1)
  }
  const done = allDone(state)
  const p = puzzles[state.at]
  const last = state.last
  const reveal = !done && revealing(state)

  const marks = {}
  if (state.clue !== null) marks[state.clue] = 'clue'
  if (!done && state.stage === 'clue' && last && !last.ok && last.stage === 'clue') marks[last.choice] = 'wrong'
  if (reveal && state.stage === 'clue') indexes(p.clue).forEach(i => { marks[i] = 'reveal' })

  let message = '\u00a0'
  let tone = 'plain'
  if (last && !last.ok) {
    tone = 'oops'
    if (reveal) message = state.stage === 'clue' ? 'Look at the glowing sentence. That is the clue.' : 'Look at the glowing answer.'
    else if (last.stage === 'clue') message = 'Is that a clue for this question? Try another sentence.'
    else if (last.stage === 'know') message = 'Hmm. Does that fit with the clue?'
    else if (last.madeUp) message = 'That might sound fine, but no clue in the text points to it. That is making it up!'
    else message = 'Does that match the clue and what you know? Try again.'
  } else if (last?.ok) {
    tone = 'good'
    message = last.stage === 'clue' ? 'Yes! That is the clue.' : last.stage === 'know' ? 'Right! Now put them together.'
      : puzzles[last.item]?.why || 'Yes! Clue plus what you know. That is figuring it out with proof.'
  }

  const choiceRow = (choices, answer, onPick, stage) => <div className="grid w-full gap-2" role="group" aria-label="Choices">
    {choices.map((c, i) => {
      const bad = last && !last.ok && last.stage === stage && last.choice === i
      const glow = reveal && i === answer
      return <button key={`${i}-${bad ? wiggle : 0}`} type="button" data-choice={i} onClick={() => update(onPick(state, i, props))}
        style={{ touchAction: 'manipulation' }}
        className={`min-h-14 rounded-2xl border-4 px-3 py-2 text-left text-lg font-extrabold leading-snug transition active:translate-y-1 sm:text-xl
          ${glow ? 'border-yellow-400 bg-yellow-50 animate-pulse' : 'border-sky-200 bg-white shadow-[0_4px_0_#BAE6FD]'} ${bad ? 'animate-shake opacity-60' : ''}`}>{c}</button>
    })}
  </div>

  return <WidgetBox>
    <ShortText title={title} sentences={sentences} marks={marks} shake={wiggle}
      onTap={!done && state.stage === 'clue' ? i => update(tapClue(state, i, props)) : undefined} />
    {done
      ? <Prompt tone="done">You figured it out with proof! 🔎 + 🧠 = 💡</Prompt>
      : <>
        <Prompt>{puzzles.length > 1 && <span className="block text-base font-bold text-sky-700">Puzzle {state.at + 1} of {puzzles.length}</span>}{p.ask}</Prompt>
        <Box icon="🔎" label="Clue from the text" active={state.stage === 'clue'}>
          {state.clue !== null
            ? <p className="text-lg font-semibold leading-snug text-amber-900">“{sentences[state.clue]}”</p>
            : <p className="text-lg font-bold text-sky-800">Tap the sentence with the clue.</p>}
        </Box>
        {p.know && <Box icon="🧠" label="What I already know" active={state.stage === 'know'}>
          {state.stage === 'know' ? choiceRow(p.know.choices, p.know.answer, pickKnow, 'know')
            : state.stage === 'so' ? <p className="text-lg font-semibold leading-snug text-slate-800">{p.know.choices[p.know.answer]}</p>
              : <p className="text-lg text-slate-400">...</p>}
        </Box>}
        <Box icon="💡" label="So I can figure out" active={state.stage === 'so'}>
          {state.stage === 'so' ? choiceRow(p.so.choices, p.so.answer, pickSo, 'so') : <p className="text-lg text-slate-400">...</p>}
        </Box>
      </>}
    <Feedback tone={tone}>{message}</Feedback>
    {state.finished > 0 && <div className="w-full space-y-2" data-testid="solved">
      {puzzles.slice(0, state.finished).map((q, i) => <p key={i} className="rounded-2xl bg-emerald-50 px-3 py-2 text-base leading-snug text-emerald-950">
        <span className="font-black">🔎 </span>{sentences[indexes(q.clue)[0]]}
        {q.know && <><span className="font-black"> + 🧠 </span>{q.know.choices[q.know.answer]}</>}
        <span className="font-black"> = 💡 </span><span className="font-bold">{q.so.choices[q.so.answer]}</span>
      </p>)}
    </div>}
  </WidgetBox>
}

function Box({ icon, label, active, children }) {
  return <div className={`w-full rounded-2xl border-4 p-2 ${active ? 'border-sky-400 bg-sky-50' : 'border-slate-200 bg-white'}`}>
    <p className="text-base font-black text-slate-600"><span aria-hidden="true">{icon}</span> {label}</p>
    {children}
  </div>
}
