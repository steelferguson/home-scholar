import { useState } from 'react'
import { BarGraph, Pictograph } from '../../../../skill/displays/Graphs'
import { initGraph, change, placeStory, undoStory, MAX_SCALE } from './graphBuilder'
import { KidButton, WidgetBox } from '../ui'
import Ask from './Ask'

// Build a bar graph or a pictograph (the same pictures as the practice sets).
// With a `story`, he taps each picture in the story to add it to the graph;
// without one, each category has its own + and - buttons.
export default function GraphBuilder({ kind = 'bar', title = '', categories = [], story, questions, max = MAX_SCALE, editable = true, onState }) {
  const [state, setState] = useState(() => initGraph({ categories, story }))
  const [answered, setAnswered] = useState(false)
  const isComplete = s => Array.isArray(story) && s.placed.length === story.length
  const update = next => {
    if (next === state) return
    setState(next)
    onState?.({ ...next, complete: isComplete(next), answered })
  }
  const onAsk = a => {
    setAnswered(a.answered)
    onState?.({ ...state, complete: isComplete(state), answered: a.answered })
  }
  const asking = Array.isArray(questions) && questions.length > 0 && (!Array.isArray(story) || isComplete(state))
  const data = categories.map((c, i) => ({ label: c.label, emoji: c.emoji || '⬤', value: state.values[i] }))
  const emojiOf = label => categories.find(c => c.label === label)?.emoji || '⬤'
  const opts = { story, categories }
  return <WidgetBox>
    {Array.isArray(story) && <div className="w-full rounded-2xl border-2 border-amber-200 bg-amber-50 p-2">
      <p className="text-center text-base font-bold text-amber-800">Tap each picture to put it on the graph</p>
      <div className="flex flex-wrap justify-center gap-1" data-testid="graph-story">
        {story.map((label, i) => {
          const used = state.placed.includes(i)
          return <button key={i} type="button" disabled={used} onClick={() => update(placeStory(state, i, opts))} aria-label={`${label}${used ? ', counted' : ''}`}
            data-story={i} style={{ touchAction: 'manipulation' }}
            className={`flex h-12 w-12 items-center justify-center rounded-xl text-3xl transition active:translate-y-0.5 ${used ? 'bg-transparent opacity-25' : 'bg-white shadow-[0_3px_0_#FCD34D]'}`}>{emojiOf(label)}</button>
        })}
      </div>
      <div className="mt-1 flex justify-center">
        <KidButton onClick={() => update(undoStory(state, opts))} disabled={!state.placed.length} className="min-h-12 text-lg">↶ Undo</KidButton>
      </div>
    </div>}
    <div className="flex w-full justify-center" data-testid="graph-builder" data-values={state.values.join(',')}>
      {kind === 'picture' ? <Pictograph title={title} categories={data} /> : <BarGraph title={title} categories={data} max={max} />}
    </div>
    {!Array.isArray(story) && editable && <div className="grid w-full grid-cols-2 gap-2">
      {categories.map((c, i) => <div key={c.label} className="flex flex-col items-center gap-1 rounded-2xl bg-slate-50 p-1.5">
        <span className="text-base font-extrabold text-slate-700">{c.emoji} {c.label}</span>
        <div className="flex items-center gap-2">
          <KidButton aria-label={`one less ${c.label}`} disabled={state.values[i] <= 0} onClick={() => update(change(state, i, -1, { max }))} className="w-14 px-0"><span className="text-3xl leading-none">−</span></KidButton>
          <span className="w-7 text-center text-2xl font-black tabular-nums">{state.values[i]}</span>
          <KidButton tone="blue" aria-label={`one more ${c.label}`} disabled={state.values[i] >= max} onClick={() => update(change(state, i, 1, { max }))} className="w-14 px-0"><span className="text-3xl leading-none">+</span></KidButton>
        </div>
      </div>)}
    </div>}
    {asking && <Ask questions={questions} onChange={onAsk} />}
  </WidgetBox>
}
