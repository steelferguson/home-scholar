import { useState } from 'react'
import { OBJECTS, ACTIONS, actionsFor, initChange, doAction, nextQuestion, answer, actionDone, allDone } from './changeMatter'
import MatterArt from './MatterArt'
import { KidButton, WidgetBox } from '../ui'

const QUESTIONS = { same: 'Is it still the same stuff?', back: 'Can it go back the way it was?' }

// Do something to an object (heat, cool, cut, fold, sand, mix) and see the
// before and after. Then answer: still the same stuff? Can it go back?
export default function ChangeMatter(props) {
  const { object, onState } = props
  const obj = OBJECTS[object]
  const [state, setState] = useState(initChange)
  const [wiggle, setWiggle] = useState(0)
  if (!obj) return <p className="rounded-2xl border-2 border-dashed border-slate-300 p-6 text-center text-lg text-slate-500">This activity needs a newer version of the app.</p>
  const actions = actionsFor(props)
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.({ ...next, allDone: allDone(next, props), doneCount: actions.filter(a => actionDone(next, props, a)).length })
    if (next.misses !== state.misses) setWiggle(w => w + 1)
  }
  const change = state.current ? obj.actions[state.current] : null
  const q = nextQuestion(state, props)
  const finished = state.current && actionDone(state, props, state.current)
  const cap = s => s[0].toUpperCase() + s.slice(1)

  return <WidgetBox>
    <div className="flex w-full items-center justify-center gap-1 rounded-3xl bg-slate-50 p-2" data-testid="change-matter">
      <figure className="flex flex-col items-center">
        <MatterArt name={obj.art} label={obj.label} />
        <figcaption className="text-center text-base font-extrabold text-slate-600">Before:<br />{obj.label}</figcaption>
      </figure>
      <span className="text-4xl font-black text-amber-500" aria-hidden="true">{change ? ACTIONS[state.current].emoji : '→'}</span>
      <figure className="flex flex-col items-center">
        {change
          ? <div key={state.current} className="animate-bounce-in"><MatterArt name={change.art} label={change.after} /></div>
          : <div className="flex h-28 w-32 items-center justify-center rounded-2xl border-4 border-dashed border-slate-300 text-5xl font-black text-slate-300 sm:h-36 sm:w-40">?</div>}
        <figcaption className="text-center text-base font-extrabold text-slate-600">After:<br />{change ? change.after : '...'}</figcaption>
      </figure>
    </div>

    <div className="flex flex-wrap justify-center gap-2" role="group" aria-label="What to do">
      {actions.map(a => <KidButton key={a} data-action={a} tone={state.current === a ? 'picked' : 'calm'}
        disabled={Boolean(q) && state.current !== a}
        onClick={() => update(doAction(state, a, props))} className="flex items-center gap-2">
        <span aria-hidden="true">{ACTIONS[a].emoji}</span>{ACTIONS[a].label}{actionDone(state, props, a) && <span className="text-emerald-600" aria-label="done">✓</span>}
      </KidButton>)}
    </div>

    {!state.current && <p className="text-center text-lg font-bold text-slate-600">Tap what to do to {obj.label}.</p>}
    {q && <div className="flex w-full flex-col items-center gap-3 rounded-3xl border-4 border-sky-200 bg-sky-50 p-3" data-testid="matter-question">
      <p className="text-center text-2xl font-black text-slate-800">{QUESTIONS[q]}</p>
      <div className="grid w-full max-w-sm grid-cols-2 gap-3">
        {[[true, 'Yes'], [false, 'No']].map(([yes, word]) => {
          const bad = state.wrong === `${q}-${yes ? 'yes' : 'no'}`
          return <KidButton key={`${word}-${bad ? wiggle : 0}`} tone="blue" data-answer={word.toLowerCase()} onClick={() => update(answer(state, yes, props))}
            className={`text-2xl ${bad ? 'animate-shake opacity-50' : ''}`}>{word}</KidButton>
        })}
      </div>
      {state.wrong && <p className="text-lg font-bold text-amber-700" aria-live="polite">Hmm, think again. Look at the after picture.</p>}
    </div>}
    {finished && <p className="rounded-2xl bg-emerald-50 px-4 py-3 text-center text-lg font-bold text-emerald-800" aria-live="polite" data-testid="matter-why">
      {cap(change.why)}{allDone(state, props) ? '' : ' Try another one!'}
    </p>}
  </WidgetBox>
}
