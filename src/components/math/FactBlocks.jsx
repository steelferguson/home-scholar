import { useMemo, useState } from 'react'
import { factBlocks } from '../../lib/factBlocks'
import { factExamples } from '../../lib/factExamples'
import { feel } from '../../lib/feedback'
import { speakWord } from '../../lib/speech'
import './factBlocks.css'

const slots = Array.from({ length: 20 }, (_, i) => i)
const x = slot => 38 + (slot % 5) * 50 + (slot >= 10 ? 324 : 0)
const y = slot => slot % 10 < 5 ? 36 : 86
const translate = slot => `translate(${x(slot)}px, ${y(slot)}px)`
const label = fact => `${fact.a} ${fact.op === '+' ? '+' : '−'} ${fact.b}`

function TenFrames({ board }) {
  const counts = [0, 10].map(first => board.filter(b => !b.gone && b.slot >= first && b.slot < first + 10).length)
  const targets = board.filter(b => b.target != null).map(b => b.target)
  return <svg className="fb-board" viewBox="0 0 600 178" role="img"
    aria-label={`Two ten-frames with ${counts[0]} and ${counts[1]} blocks. ${board.filter(b => b.gone).length} crossed out.`}>
    {[0, 324].map((offset, i) => <g key={offset} transform={`translate(${offset} 0)`}>
      <rect x="2" y="1" width="272" height="120" rx="18" fill="#dfece9" />
      <rect x="2" y="1" width="272" height="115" rx="18" fill="#f0f7f6" stroke="#bfd8d3" strokeWidth="2" />
      <text x="138" y="163" fill="#244846" textAnchor="middle" fontSize="36" fontWeight="800">{counts[i]}</text>
    </g>)}
    {slots.map(i => <rect key={i} x={x(i) - 21} y={y(i) - 22} width="42" height="43" rx="9"
      fill={targets.includes(i) ? '#fff1cf' : 'white'} stroke={targets.includes(i) ? '#bd5300' : '#b2ccc7'}
      strokeWidth={targets.includes(i) ? 3.5 : 2} strokeDasharray={targets.includes(i) ? '6 4' : undefined} />)}
    {targets.length > 0 && <path d="M358 129 Q300 184 242 129 m1 21 -1 -21 21 0" stroke="#bc5004" strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
    {board.map(({ slot, orange, marked, gone }, i) =>
      <g key={i} data-slot={slot} data-gone={gone || undefined} className="fb-unit" style={{ transform: translate(slot) }}>
        <g className={`fb-block ${orange ? 'is-orange' : ''} ${gone ? 'is-gone' : ''}`}>
          <rect x="-21" y="-21" width="42" height="43" rx="9" fill="currentColor" />
          <rect x="-21" y="-23" width="42" height="40" rx="9" fill={orange ? '#ffa136' : '#43b7f7'} stroke="currentColor" strokeWidth="2.5" />
          <path d="M-15 -11 Q-15 -17 -9 -17 H8" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" opacity=".5" />
          {marked && <circle cy="-2" r="8.5" stroke="#a34302" strokeWidth="2.5" fill="white" />}
        </g>
        {gone && <path d="M-12 -13 L12 11 M12 -13 L-12 11" stroke="#ae4704" strokeLinecap="round" strokeWidth="5" />}
      </g>)}
  </svg>
}

// A child controls the pace. No timers, progress writes or answer events.
export function BlockSteps({ fact }) {
  const [index, setIndex] = useState(0)
  const steps = factBlocks(fact)
  const { equation, caption, board, action } = steps[index]
  const go = next => { feel('step'); setIndex(next) }
  const hear = () => {
    const words = `${equation}. ${caption}`.replaceAll('+', 'plus').replaceAll('−', 'minus')
      .replace('= ?', 'equals what?').replaceAll('=', 'equals')
    void speakWord(words)
  }
  return <div className="fb-steps">
    <div aria-live="polite" aria-atomic="true">
      <p className="fb-equation" data-testid="block-equation">{equation}</p>
      <TenFrames board={board} />
      <p className="fb-caption">{caption}</p>
    </div>
    <div className="fb-control">
      <button type="button" aria-label="Previous step" disabled={!index} onClick={() => go(index - 1)}>
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      <button type="button" className="fb-action" onClick={() => go(action ? index + 1 : 0)}>{action || 'Replay'}</button>
      <button type="button" aria-label="Hear this step" onClick={hear}>
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 9h4l5-5v16l-5-5H3Z" fill="currentColor" /><path d="M16 8q4 4 0 8m3-11q7 7 0 14" />
        </svg>
      </button>
    </div>
    <div className="fb-progress" aria-label={`Step ${index + 1} of ${steps.length}`}>
      {steps.map((step, i) => <span key={i} aria-current={index === i ? 'step' : undefined} />)}
    </div>
  </div>
}

export default function FactBlocks({ facts }) {
  const examples = useMemo(() => factExamples(facts), [facts])
  const ordered = useMemo(() => [...facts].sort((a, b) =>
    a.op === b.op ? a.a - b.a || a.b - b.b : a.op === '+' ? -1 : 1), [facts])
  const [all, setAll] = useState(false)
  const [chosen, setChosen] = useState(examples[0])
  const index = ordered.indexOf(chosen)
  const choose = fact => { feel('select'); setChosen(fact) }
  const toggle = () => {
    if (all && !examples.includes(chosen)) choose(examples[0])
    setAll(!all)
  }
  return <section className="fb-card" aria-label="Learn with blocks">
    <div className="fb-nav">
      {all ? <>
        <button type="button" onClick={toggle}>Examples</button>
        <span>{index + 1} of {facts.length}</span>
        <select aria-label="Choose a fact" value={chosen.key} onChange={e => choose(ordered.find(f => f.key === e.target.value))}>
          {ordered.map(f => <option key={f.key} value={f.key}>{label(f)}</option>)}
        </select>
      </> : <>
        {examples.map(f => <button type="button" key={f.key} aria-pressed={f === chosen} onClick={() => choose(f)}>{label(f)}</button>)}
        <button type="button" className="fb-all" onClick={toggle}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            {[0, 1, 2, 3].map(i => <rect key={i} width="7" height="7" rx="2" x={i % 2 * 9} y={i >= 2 ? 9 : 0} />)}
          </svg>
          All facts
        </button>
      </>}
    </div>
    <BlockSteps key={chosen.key} fact={chosen} />
    {all && <div className="fb-browse">
      <button type="button" disabled={!index} onClick={() => choose(ordered[index - 1])}>Previous fact</button>
      <button type="button" disabled={index === ordered.length - 1} onClick={() => choose(ordered[index + 1])}>Next fact</button>
    </div>}
  </section>
}
