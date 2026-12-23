import { useMemo, useState } from 'react'
import HearWord from '../kid/HearWord'
import { sequenceOrder, sentenceMap, IN_TEXT_OPTIONS } from '../../lib/reading'

// Answer areas for each graded question type. Each takes the question, the
// current state ('answering' | 'retry' | 'correct' | 'reveal') and onCheck(response).
// A pick is made first and then checked, so tapping at random is slower than reading.

const bigButton = 'w-full rounded-2xl px-5 py-4 text-left text-xl font-bold shadow-md transition active:scale-[0.98]'
const checkButton = 'w-full sm:w-auto sm:min-w-64 bg-yellow-300 text-purple-950 text-2xl font-extrabold rounded-full px-10 py-4 shadow-lg disabled:opacity-100! disabled:bg-white/20 disabled:text-white/60 disabled:shadow-none'

function choiceClass(i, pick, state, answer, missed) {
  if ((state === 'correct' || state === 'reveal') && i === answer) return 'bg-green-300 text-green-950 ring-4 ring-green-500'
  if (missed.includes(i)) return 'bg-white/40 text-purple-950/70 line-through'
  if (pick === i) return 'bg-sky-200 text-sky-950 ring-4 ring-sky-500'
  return 'bg-white text-stone-900 hover:bg-violet-50'
}

// choice and vocab_context
export function ChoiceAnswer({ question, state, missed, onCheck }) {
  const [pick, setPick] = useState(null)
  const locked = state === 'correct' || state === 'reveal'
  return <div className="flex flex-col gap-3">
    {question.choices.map((choice, i) => (
      <button key={i} type="button" disabled={locked || missed.includes(i)} onClick={() => setPick(i)}
        className={`${bigButton} ${choiceClass(i, pick, state, question.answer, missed)} disabled:opacity-100!`}>
        {choice}
      </button>
    ))}
    {!locked && <div className="pt-2 text-center"><button type="button" className={checkButton} disabled={pick === null || missed.includes(pick)} onClick={() => onCheck(pick)}>Check</button></div>}
  </div>
}

// The sentence the vocabulary word appears in, with the word
// underlined (a tap says it; the meaning is the question).
export function WordInSentence({ passage, word }) {
  const sentence = useMemo(() => {
    const re = new RegExp(`\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i')
    return sentenceMap(passage).flatMap(p => p.sentences).find(s => re.test(s.text))?.text
  }, [passage, word])
  if (!sentence) return null
  const parts = sentence.split(new RegExp(`(\\b${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b)`, 'i'))
  return <blockquote className="rounded-2xl bg-amber-50 border-l-8 border-amber-300 px-4 py-3 text-xl leading-relaxed text-stone-800">
    {parts.map((part, i) => i % 2 ? <HearWord key={i} word={word}>{part}</HearWord> : part)}
  </blockquote>
}


export function InTextAnswer({ question, state, missed, onCheck }) {
  const [pick, setPick] = useState(null)
  const locked = state === 'correct' || state === 'reveal'
  return <div className="flex flex-col gap-3">
    {IN_TEXT_OPTIONS.map(option => {
      const right = locked && option.value === question.answer
      const out = missed.includes(option.value)
      return <button key={option.value} type="button" disabled={locked || out} onClick={() => setPick(option.value)}
        className={`${bigButton} disabled:opacity-100! flex items-center gap-4 ${right ? 'bg-green-300 text-green-950 ring-4 ring-green-500' : out ? 'bg-white/40 text-purple-950/70' : pick === option.value ? 'bg-sky-200 text-sky-950 ring-4 ring-sky-500' : 'bg-white text-stone-900 hover:bg-violet-50'}`}>
        <span className="text-3xl" aria-hidden="true">{option.icon}</span>
        <span className="flex flex-col">
          <span className={out ? 'line-through' : ''}>{option.label}</span>
          <span className="text-base font-medium opacity-80">{option.hint}</span>
        </span>
      </button>
    })}
    {!locked && <div className="pt-2 text-center"><button type="button" className={checkButton} disabled={pick === null || missed.includes(pick)} onClick={() => onCheck(pick)}>Check</button></div>}
  </div>
}

// Tap the events in the order they happened. Tap a placed one to take it back.
export function SequenceAnswer({ question, state, onCheck }) {
  const shuffled = useMemo(() => sequenceOrder(question), [question])
  const [placed, setPlaced] = useState([]) // item indexes in the order tapped
  const [lastState, setLastState] = useState(state)
  // A miss clears the order so he builds it again from the start.
  if (state !== lastState) { setLastState(state); if (state === 'retry') setPlaced([]) }
  const locked = state === 'correct' || state === 'reveal'
  const shown = locked ? question.items.map((_, i) => i) : placed
  const left = shuffled.filter(i => !placed.includes(i))
  return <div className="flex flex-col gap-4">
    <ol className="flex flex-col gap-2" aria-label="Your order">
      {question.items.map((_, slot) => {
        const item = shown[slot]
        const filled = item !== undefined
        return <li key={slot}>
          <button type="button" disabled={locked || !filled} onClick={() => setPlaced(p => p.filter(x => x !== item))}
            className={`w-full min-h-16 flex items-center gap-3 rounded-2xl px-3 py-3 text-left text-lg sm:text-xl font-bold disabled:opacity-100! ${
              filled ? (locked ? 'bg-green-300 text-green-950' : 'bg-white text-stone-900 shadow-md') : 'border-4 border-dashed border-white/50 text-white/70'}`}>
            <span className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center text-xl font-black ${filled ? 'bg-purple-700 text-white' : 'bg-white/20 text-white'}`}>{slot + 1}</span>
            <span>{filled ? question.items[item] : ''}</span>
          </button>
        </li>
      })}
    </ol>
    {!locked && left.length > 0 && <div className="flex flex-col gap-2">
      <p className="text-white text-lg font-bold">Tap what happened next:</p>
      {left.map(i => (
        <button key={i} type="button" onClick={() => setPlaced(p => [...p, i])}
          className={`${bigButton} bg-amber-100 text-stone-900 hover:bg-amber-50 text-lg sm:text-xl`}>{question.items[i]}</button>
      ))}
    </div>}
    {!locked && <div className="pt-1 text-center"><button type="button" className={checkButton} disabled={placed.length !== question.items.length} onClick={() => onCheck(placed)}>Check</button></div>}
  </div>
}

// Typed answer. Saved for a grown-up to read, never graded, never required.
// draft, onDraft: what he had typed when he left, and where to keep it.
export function ShortResponse({ draft = '', onDraft, onSave }) {
  const [text, setText] = useState(draft)
  return <div className="flex flex-col gap-3">
    <label className="sr-only" htmlFor="short-response">Your answer</label>
    <textarea id="short-response" value={text} onChange={e => { setText(e.target.value); onDraft?.(e.target.value) }} rows={4} maxLength={1000}
      className="w-full rounded-2xl bg-white p-4 text-xl text-stone-900 shadow-inner border-4 border-violet-200 focus:border-violet-500 outline-none"
      placeholder="Type your answer here" />
    <p className="text-white/90 text-lg">A grown-up will read this later. Any answer is fine.</p>
    <div className="flex flex-col sm:flex-row gap-3 items-center justify-center pt-1">
      <button type="button" className={checkButton} disabled={!text.trim()} onClick={() => onSave(text)}>Save</button>
      <button type="button" onClick={() => onSave('')} className="text-white font-bold text-lg underline underline-offset-4 px-4 py-3">Skip for now</button>
    </div>
  </div>
}
