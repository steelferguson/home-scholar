import { useState } from 'react'
import { initGroups, changeGroups, changeEach, total, additionSentence, multiplicationSentence } from './equalGroups'
import { KID_COLORS } from './tap'
import { Item, KidButton, Sentence, Stepper, WidgetBox } from './ui'

// Where things sit on a plate, for 1 to 10 things (dice-like patterns).
const SPOTS = {
  1: [[0, 0]], 2: [[-1, 0], [1, 0]], 3: [[-1, 1], [0, -1], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [0, -1], [1, -1], [-1, 1], [0, 1], [1, 1]],
}
// Positions in plate units (the plate's inner circle has radius 36) and a size.
function spots(n) {
  if (SPOTS[n]) return { r: 12, at: SPOTS[n].map(([x, y]) => [x * 20, y * 20]) }
  const cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols)
  const gap = 54 / Math.max(cols, rows)
  return {
    r: gap * 0.45,
    at: Array.from({ length: n }, (_, i) => {
      const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols)
      return [((i % cols) - (inRow - 1) / 2) * gap, (row - (rows - 1) / 2) * gap]
    }),
  }
}

// Plates with the same number of things on each. Add or take away a plate;
// the repeated addition and the multiplication sentence follow along.
export default function EqualGroups({
  groups = 3, each = 2, min = 1, max = 6, editable = true, editEach = false, eachMin = 1, eachMax = 10,
  shape = 'circle', showAddition = true, showMultiplication = true, onState,
}) {
  const [state, setState] = useState(() => initGroups({ groups, each, min, max }))
  const update = next => { setState(next); onState?.(next) }
  const plate = spots(state.each)
  return <WidgetBox>
    <div className="flex flex-wrap justify-center gap-3" data-testid="equal-groups" data-groups={state.groups} data-each={state.each}>
      {Array.from({ length: state.groups }, (_, g) => <svg key={g} viewBox="-50 -50 100 100" className="h-24 w-24 animate-bounce-in sm:h-28 sm:w-28" aria-label={`plate with ${state.each}`}>
        <circle r={47} fill="#FFFFFF" stroke="#CBD5E1" strokeWidth={4} />
        <circle r={36} fill="#F8FAFC" stroke="#E2E8F0" strokeWidth={2} />
        {plate.at.map(([x, y], i) => <Item key={i} shape={shape} x={x} y={y} r={plate.r} color={KID_COLORS.a} />)}
      </svg>)}
    </div>
    <p className="text-xl font-bold text-slate-600"><b className="text-3xl text-slate-800">{state.groups}</b> {state.groups === 1 ? 'group' : 'groups'} of <b className="text-3xl text-slate-800">{state.each}</b></p>
    {editable && <div className="flex flex-wrap justify-center gap-3">
      <KidButton disabled={state.groups <= min} onClick={() => update(changeGroups(state, -1, { min, max }))}>− Take a plate</KidButton>
      <KidButton tone="blue" disabled={state.groups >= max} onClick={() => update(changeGroups(state, 1, { min, max }))}>+ Add a plate</KidButton>
    </div>}
    {editEach && <Stepper label="on each plate" value={state.each} min={eachMin} max={eachMax} onChange={d => update(changeEach(state, d, { eachMin, eachMax }))} />}
    {showAddition && <Sentence testId="groups-addition">{additionSentence(state)}</Sentence>}
    {showMultiplication && <Sentence tone="win" testId="groups-multiplication">{multiplicationSentence(state)}</Sentence>}
    <span className="sr-only">{total(state)} in all</span>
  </WidgetBox>
}
