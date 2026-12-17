import { useState } from 'react'
import { initShare, deal, makeGroup, finish, isDone, sentence, leftover } from './fairShare'
import { KID_COLORS } from './tap'
import { Item, KidButton, Sentence, WidgetBox } from './ui'

function Things({ n, shape, size = 30, color = KID_COLORS.a, label }) {
  return <div className="flex flex-wrap justify-center gap-0.5" aria-label={label}>
    {Array.from({ length: n }, (_, i) => <svg key={i} width={size} height={size} viewBox="-20 -20 40 40" className="animate-bounce-in"><Item shape={shape} r={17} color={color} /></svg>)}
  </div>
}

// Division two ways. share: deal one thing at a time onto each plate, round
// and round, until it is all shared. group: take out groups of a set size
// and count the groups. The division sentence shows at the end.
export default function FairShare({ mode = 'share', total = 12, plates = 3, size = 3, shape = 'apple', onState }) {
  const opts = { mode, total, size }
  const [state, setState] = useState(() => initShare({ mode, total, plates }))
  const [taps, setTaps] = useState(0)
  const done = isDone(state, opts)
  const update = next => {
    setState(next)
    setTaps(t => t + 1)
    onState?.({ ...next, done: isDone(next, opts) })
  }
  const per = mode === 'group' ? Math.max(1, size) : state.plates.length
  const canRush = !done && taps >= per * (mode === 'group' ? 1 : 2) && state.pile > per

  return <WidgetBox>
    <div className="w-full rounded-3xl border-4 border-dashed border-amber-300 bg-amber-50 p-3" data-testid="pile" data-left={state.pile}>
      <p className="mb-1 text-center text-lg font-bold text-amber-900">{state.pile === 0 ? 'All gone!' : `${state.pile} left to share`}</p>
      <Things n={state.pile} shape={shape} size={28} label={`${state.pile} left`} />
    </div>

    {mode === 'share'
      ? <div className="flex flex-wrap justify-center gap-3" data-testid="plates">
        {state.plates.map((n, i) => <div key={i} data-plate={i} data-count={n}
          className={`flex h-32 w-32 flex-col items-center justify-center rounded-full border-4 bg-white p-3 ${state.next === i && !done ? 'border-sky-400' : 'border-slate-200'}`}>
          <Things n={n} shape={shape} size={24} label={`plate ${i + 1} has ${n}`} />
          <span className="mt-1 text-xl font-black text-slate-700">{n}</span>
        </div>)}
      </div>
      : <div className="flex flex-wrap justify-center gap-3" data-testid="groups">
        {state.groups.map((n, i) => <div key={i} data-group={i} className="flex w-28 flex-col items-center rounded-3xl border-4 border-sky-400 bg-sky-50 p-2 animate-bounce-in">
          <Things n={n} shape={shape} size={24} label={`group ${i + 1}`} />
          <span className="text-lg font-black text-sky-800">group {i + 1}</span>
        </div>)}
        {state.groups.length === 0 && <p className="text-lg font-semibold text-slate-400">Your groups go here.</p>}
      </div>}

    {!done && <div className="flex flex-wrap justify-center gap-3">
      <KidButton tone="go" className="text-2xl" onClick={() => update(mode === 'group' ? makeGroup(state, opts) : deal(state, opts))}>
        {mode === 'group' ? `Make a group of ${size}` : 'Give one'}
      </KidButton>
      {canRush && <KidButton onClick={() => update(finish(state, opts))}>Do the rest</KidButton>}
    </div>}

    {done && <>
      <p className="text-center text-2xl font-black text-emerald-700" aria-live="polite">
        {mode === 'group'
          ? `${state.groups.length} groups of ${size}.`
          : `Each plate gets ${state.plates[0]}.`}
        {leftover(state) > 0 && ` ${leftover(state)} left over.`}
      </p>
      {leftover(state) === 0 && <Sentence tone="win" testId="share-sentence">{sentence(state, opts)}</Sentence>}
    </>}
  </WidgetBox>
}
