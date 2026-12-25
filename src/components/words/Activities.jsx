import { useEffect, useMemo, useRef, useState } from 'react'
import { canSpeak, speakEnglish } from '../../lib/speech'
import { checkSpelling, findWordInSentence, scramble, abcSorted } from '../../lib/wordWork'
import { isIndexList } from '../../lib/lessonMemory'
import LetterKeyboard from './LetterKeyboard'
import useStepDriver from './useStepDriver'
import { Prompt, FeedbackBar, Choices } from './parts'
import { feelAnswer } from '../../lib/feedback'

// One component per activity kind. Every activity gets:
//   activity    its content entry
//   order       positions into its list: what is asked, in this order (dealLesson)
//   rng         random source (tests can pin it)
//   track(key, word, correct)  every answer, for the lesson summary
//   onProgress(share)          0..1 through this activity
//   onDone()                   the activity is finished
//   part, onKeep(part)         what he had done here before he left, and what to
//                              keep now (small plain data; { done: true } at the end)
// Misses show the right answer and never cost anything.

const DEFAULT_PROMPTS = {
  spell: 'Listen, then spell the word.',
  build: 'Tap the tiles to build the word.',
  sort: 'Sort the words. Tap a word, then tap its box.',
  word_parts: 'Add the word part. Then pick what the new word means.',
  abc_order: 'Tap the words in ABC order.',
  context: 'Read the sentence. What does the underlined word mean?',
}
const MATCH_PROMPTS = {
  synonym: 'Match the words that mean the same thing.',
  antonym: 'Match the opposites.',
  contraction: 'Match each short word to the two words it stands for.',
  compound: 'Put two words together to make one new word.',
  meaning: 'Match each word to what it means.',
}
const promptFor = activity => activity.prompt || (activity.kind === 'match' ? MATCH_PROMPTS[activity.relation] : DEFAULT_PROMPTS[activity.kind]) || ''

const main = 'flex-1 w-full max-w-2xl mx-auto px-4 flex flex-col gap-5 pb-44'

// ---------------- spell ----------------

const inOrder = (list, order) => order.map(i => list[i])
const sayWord = step => speakEnglish(`${step.word}. ${step.sentence} ${step.word}.`)

export function SpellActivity({ activity, order, ...keep }) {
  const driver = useStepDriver(inOrder(activity.words, order), w => w.word, keep)
  const apostrophe = activity.words.some(w => w.word.includes("'"))
  return <SpellStep key={driver.turn} step={driver.step} returning={driver.returning} counter={driver.counter}
    prompt={canSpeak() ? promptFor(activity) : 'Look at the word, hide it, then spell it.'} apostrophe={apostrophe} keyboard={activity.keyboard} onMiss={driver.miss} onNext={driver.finishStep} />
}

function SpellStep({ step, returning, counter, prompt, apostrophe, keyboard, onMiss, onNext }) {
  const audio = canSpeak()
  const [typed, setTyped] = useState('')
  const [result, setResult] = useState(null) // { correct, wrong, typed }
  const [peek, setPeek] = useState(!audio) // no voice: look at the word, hide it, then spell
  const timer = useRef(null)
  useEffect(() => { if (audio) sayWord(step) }, [audio, step])
  useEffect(() => () => clearTimeout(timer.current), [])

  const submit = () => {
    if (result || !typed) return
    const check = checkSpelling(typed, step.word)
    setResult({ ...check, typed })
    feelAnswer(check.correct)
    if (check.correct) timer.current = setTimeout(() => onNext(true), 900)
    else onMiss()
  }

  const where = findWordInSentence(step.sentence, step.word)
  const blank = <span className={`inline-block min-w-[4ch] mx-1 px-2 rounded-lg border-b-4 ${result?.correct ? 'border-green-500 bg-green-100 text-green-900' : 'border-orange-400 bg-orange-50 text-transparent'}`}>{result?.correct ? where?.form : '____'}</span>

  return <main className="flex-1 w-full max-w-2xl mx-auto px-4 pb-3 flex flex-col gap-3 [@media(min-height:900px)]:gap-5">
    <Prompt text={prompt} counter={counter} />
    {peek ? <div className="rounded-3xl bg-white text-stone-900 p-6 shadow-xl flex flex-col items-center gap-4 text-center">
      <p className="text-lg font-bold text-orange-800">Look at the word. Then hide it and spell it.</p>
      <p className="text-6xl font-extrabold tracking-wide" data-testid="peek-word">{step.word}</p>
      <p className="text-xl">{step.sentence}</p>
      <button type="button" onClick={() => setPeek(false)} className="bg-orange-700 text-white text-2xl font-extrabold rounded-full px-10 py-3 shadow-lg">Hide it</button>
    </div> : <>
      {audio && <button type="button" onClick={() => sayWord(step)} data-testid="hear"
        className="self-center flex items-center gap-3 bg-white text-orange-800 rounded-full pl-5 pr-7 py-3 text-2xl font-extrabold shadow-lg active:scale-95">
        <span className="text-3xl" aria-hidden="true">🔊</span> Hear it again
      </button>}
      {where && <p className="rounded-2xl bg-white/15 px-4 py-3 text-xl sm:text-2xl leading-relaxed text-center">{where.before}{blank}{where.after}</p>}
      {!audio && <button type="button" onClick={() => setPeek(true)} className="self-center text-lg font-bold underline">Look again</button>}
      {result && !result.correct
        ? <SpellingFix word={step.word} result={result} returning={returning} onNext={() => onNext(false)} />
        : <>
          <div data-testid="typed" aria-live="polite"
            className={`self-center min-w-48 max-w-full px-6 py-3 rounded-2xl text-4xl sm:text-5xl font-extrabold tracking-widest text-center shadow-inner break-all ${result?.correct ? 'bg-green-200 text-green-900 animate-pop' : 'bg-white text-stone-900'}`}>
            {typed || <span className="text-stone-300">&nbsp;</span>}
          </div>
          <p className="h-8 text-center text-2xl font-extrabold text-yellow-200">{result?.correct ? 'Yes! You spelled it! 🎉' : ''}</p>
          <div className="mt-auto">
            <LetterKeyboard value={typed} onChange={setTyped} onSubmit={submit} apostrophe={apostrophe} disabled={Boolean(result)} initialLayout={keyboard} />
          </div>
        </>}
    </>}
  </main>
}

// After a miss: the right spelling, the letters to look at in yellow.
function SpellingFix({ word, result, returning, onNext }) {
  return <div className="rounded-3xl bg-amber-50 text-stone-900 p-5 shadow-xl flex flex-col items-center gap-4 text-center" role="status" data-testid="feedback-oops">
    <p className="text-2xl font-extrabold text-orange-800">Almost! Here is how to spell it.</p>
    <p className="text-lg text-stone-500">You wrote <span className="line-through decoration-2">{result.typed}</span></p>
    <div className="flex flex-wrap justify-center gap-1.5" data-testid="correct-spelling">
      {word.split('').map((letter, i) => <span key={i} data-wrong={result.wrong.includes(i) || undefined}
        className={`w-12 h-14 sm:w-14 sm:h-16 flex items-center justify-center rounded-xl text-4xl font-extrabold ${result.wrong.includes(i) ? 'bg-yellow-300 ring-4 ring-yellow-400 text-orange-950' : 'bg-white text-stone-800 shadow'}`}>{letter}</span>)}
    </div>
    <p className="text-lg">{result.wrong.length ? 'Look at the yellow letters. ' : ''}{returning ? 'Keep it in mind for next time.' : 'You will spell it again soon.'}</p>
    <button type="button" onClick={onNext} autoFocus data-testid="next" className="bg-orange-700 text-white text-2xl font-extrabold rounded-full px-12 py-3 shadow-lg">Got it</button>
  </div>
}

// ---------------- build ----------------

export function BuildActivity({ activity, order, rng, ...keep }) {
  const driver = useStepDriver(inOrder(activity.words, order), w => w.word, keep)
  return <BuildStep key={driver.turn} step={driver.step} returning={driver.returning} counter={driver.counter} prompt={promptFor(activity)} rng={rng} onMiss={driver.miss} onNext={driver.finishStep} />
}

function BuildStep({ step, returning, counter, prompt, rng, onMiss, onNext }) {
  const [bank] = useState(() => scramble([...step.tiles, ...(step.extra || [])], rng).map((text, id) => ({ id, text })))
  const [placed, setPlaced] = useState([]) // tile ids in order
  const [result, setResult] = useState(null) // true | false
  const built = placed.map(id => bank[id].text).join('')
  const check = () => { setResult(built === step.word); feelAnswer(built === step.word); if (built !== step.word) onMiss() }
  const toggle = id => {
    if (result !== null) return
    setPlaced(list => list.includes(id) ? list.filter(x => x !== id) : [...list, id])
  }
  return <main className={main}>
    <Prompt text={prompt} counter={counter} />
    <div className="flex flex-col items-center gap-2 text-center">
      <button type="button" onClick={() => speakEnglish(step.word)} className="flex items-center gap-2 bg-white text-orange-800 rounded-full px-5 py-2 text-xl font-extrabold shadow-lg"><span aria-hidden="true">🔊</span> Hear the word</button>
      <p className="text-xl sm:text-2xl font-bold">{step.clue}</p>
    </div>
    <div data-testid="build-answer" className={`min-h-24 rounded-3xl p-3 flex flex-wrap justify-center items-center gap-2 border-4 border-dashed ${result === true ? 'border-green-300 bg-green-100/90' : 'border-white/60 bg-white/15'}`}>
      {(result === false ? [] : placed).map(id => <button key={id} type="button" onClick={() => toggle(id)}
        className="min-w-16 h-16 px-3 rounded-2xl bg-yellow-300 text-orange-950 text-4xl font-extrabold shadow-md">{bank[id].text}</button>)}
      {result === false && step.tiles.map((tile, i) => <span key={i} className="min-w-16 h-16 px-3 flex items-center justify-center rounded-2xl bg-green-300 text-green-950 text-4xl font-extrabold shadow-md">{tile}</span>)}
      {placed.length === 0 && result === null && <span className="text-lg opacity-80">Tap tiles to put them here</span>}
    </div>
    <div className="flex flex-wrap justify-center gap-3" data-testid="tile-bank">
      {bank.map(tile => {
        const used = placed.includes(tile.id)
        return <button key={tile.id} type="button" disabled={used || result !== null} onClick={() => toggle(tile.id)} data-tile={tile.text}
          className={`min-w-16 h-16 px-3 rounded-2xl text-4xl font-extrabold shadow-md ${used ? 'bg-white/20 text-transparent shadow-none' : 'bg-white text-orange-950 active:scale-95'}`}>{tile.text}</button>
      })}
    </div>
    {result === null && <button type="button" disabled={!placed.length} onClick={check} data-testid="check"
      className="self-center bg-yellow-300 text-orange-950 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg disabled:opacity-50">Check</button>}
    {result === true && <FeedbackBar tone="good" title={`Yes! ${step.word} 🎉`} onAction={() => onNext(true)} />}
    {result === false && <FeedbackBar tone="oops" title={`It is ${step.word}.`} onAction={() => onNext(false)} actionLabel="Got it">
      You built <span className="line-through">{built}</span>. {returning ? 'Good try!' : 'You will build it again soon.'}
    </FeedbackBar>}
  </main>
}

// ---------------- sort ----------------

const BIN_COLORS = ['bg-sky-100 border-sky-300 text-sky-950', 'bg-lime-100 border-lime-300 text-lime-950', 'bg-fuchsia-100 border-fuchsia-300 text-fuchsia-950']

export function SortActivity({ activity, order, track, onProgress, onDone, part, onKeep }) {
  const cards = useMemo(() => inOrder(activity.items, order).map((item, id) => ({ ...item, id })), [activity, order])
  const [placed, setPlaced] = useState(() => sortedBefore(cards, part)) // card id -> { bin, helped }
  const [misses, setMisses] = useState(() => ({ ...(part?.misses || {}) })) // card id -> count
  const [selected, setSelected] = useState(null)
  const [note, setNote] = useState(null) // { tone, text, bin }
  const left = cards.filter(card => !placed[card.id])
  const total = cards.length

  const place = (card, bin, helped = false) => {
    const next = { ...placed, [card.id]: { bin, helped } }
    setPlaced(next)
    onProgress?.(Object.keys(next).length / total)
    return next
  }
  const keep = (nowPlaced, nowMisses) => onKeep?.(Object.keys(nowPlaced).length === total ? { done: true }
    : { placed: Object.entries(nowPlaced).map(([id, p]) => [Number(id), p.helped ? 1 : 0]), misses: nowMisses })
  const drop = binId => {
    if (selected === null) { setNote({ tone: 'info', text: 'Tap a word first.' }); return }
    const card = cards[selected]
    const right = card.bin === binId
    track(card.word, card.word, right)
    feelAnswer(right)
    if (right) { keep(place(card, binId), misses); setNote(null); setSelected(null); return }
    const count = (misses[card.id] || 0) + 1
    const nowMisses = { ...misses, [card.id]: count }
    setMisses(nowMisses)
    if (count >= 2) {
      // Second miss: put it where it goes and say why.
      keep(place(card, card.bin, true), nowMisses)
      const label = activity.bins.find(b => b.id === card.bin).label
      setNote({ tone: 'oops', text: `${card.word} goes with ${label}.`, bin: card.bin })
      setSelected(null)
    } else {
      keep(placed, nowMisses)
      setNote({ tone: 'oops', text: 'Not that box. Look at the letters again.', shake: binId, n: (note?.n || 0) + 1 })
    }
  }

  return <main className={main}>
    <Prompt text={promptFor(activity)} counter={`${total - left.length} / ${total}`} />
    <div className={`grid gap-2 sm:gap-3 ${activity.bins.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {activity.bins.map((bin, b) => <button key={`${bin.id}-${note?.shake === bin.id ? note.n : 0}`} type="button" onClick={() => drop(bin.id)} data-bin={bin.id}
        className={`min-h-36 rounded-3xl border-4 p-2 sm:p-3 flex flex-col items-center gap-2 text-left shadow-lg ${BIN_COLORS[b]} ${note?.shake === bin.id ? 'animate-shake' : ''} ${note?.bin === bin.id ? 'ring-4 ring-yellow-300' : ''} ${selected !== null ? 'cursor-pointer' : ''}`}>
        <span className={`font-black text-center leading-tight ${bin.label.length > 6 ? 'text-xl sm:text-2xl' : 'text-3xl sm:text-4xl'}`}>{bin.label}</span>
        {bin.hint && <span className="text-sm sm:text-base font-semibold opacity-80 text-center">{bin.hint}</span>}
        <span className="flex flex-wrap justify-center gap-1">
          {cards.filter(card => placed[card.id]?.bin === bin.id).map(card => <span key={card.id}
            className={`rounded-lg px-2 py-0.5 text-base sm:text-lg font-bold ${placed[card.id].helped ? 'bg-yellow-200' : 'bg-white/80'}`}>{card.word}</span>)}
        </span>
      </button>)}
    </div>
    <p className={`min-h-8 text-center text-xl font-bold ${note?.tone === 'oops' ? 'text-yellow-100' : ''}`} role="status">{note?.text || (left.length ? (selected === null ? 'Tap a word.' : 'Now tap its box.') : '')}</p>
    <div className="flex flex-wrap justify-center gap-3">
      {left.map(card => <button key={card.id} type="button" onClick={() => { setSelected(card.id); setNote(null) }} data-card={card.word} aria-pressed={selected === card.id}
        className={`rounded-2xl font-extrabold shadow-md transition ${card.word.length > 12 ? 'w-full px-4 py-2.5 text-xl sm:text-2xl text-left' : 'px-5 py-3 text-3xl'} ${selected === card.id ? 'bg-yellow-300 text-orange-950 ring-4 ring-white -translate-y-1' : 'bg-white text-stone-900'}`}>{card.word}</button>)}
    </div>
    {left.length === 0 && <FeedbackBar tone="good" title="All sorted! 🎉" onAction={onDone} />}
  </main>
}

function sortedBefore(cards, part) {
  const ids = Array.isArray(part?.placed) ? part.placed.map(p => p?.[0]) : []
  if (!ids.length || !isIndexList(ids, cards.length)) return {}
  return Object.fromEntries(part.placed.map(([id, helped]) => [id, { bin: cards[id].bin, helped: Boolean(helped) }]))
}

// ---------------- match ----------------

export function MatchActivity({ activity, order, track, onProgress, onDone, part, onKeep }) {
  const right = useMemo(() => order.map(i => ({ text: activity.pairs[i][1], pair: i })), [activity, order])
  const [pick, setPick] = useState({ left: null, right: null })
  const [matched, setMatched] = useState(() => (isIndexList(part?.matched, activity.pairs.length) ? part.matched : [])) // pair indexes
  const [shake, setShake] = useState(null) // { left, right, n }
  const total = activity.pairs.length

  const choose = (side, index) => {
    if (matched.includes(side === 'left' ? index : right[index].pair)) return
    const next = { ...pick, [side]: index }
    if (next.left === null || next.right === null) { setPick(next); return }
    const pair = activity.pairs[next.left]
    const ok = right[next.right].pair === next.left
    track(pair[0], pair[0], ok)
    feelAnswer(ok)
    if (ok) {
      const done = [...matched, next.left]
      setMatched(done); onProgress?.(done.length / total)
      onKeep?.(done.length === total ? { done: true } : { matched: done })
    } else {
      onKeep?.({ matched }) // the miss is on record now
      setShake({ left: next.left, right: next.right, n: (shake?.n || 0) + 1 })
    }
    setPick({ left: null, right: null })
  }

  const card = (selected, done, wobble) => `w-full min-h-16 rounded-2xl disabled:opacity-100! px-3 py-3 text-2xl sm:text-3xl font-extrabold shadow-md transition ${
    done ? 'bg-green-200 text-green-900 shadow-none' : selected ? 'bg-yellow-300 text-orange-950 ring-4 ring-white' : 'bg-white text-stone-900'} ${wobble ? 'animate-shake' : ''}`
  return <main className={main}>
    <Prompt text={promptFor(activity)} counter={`${matched.length} / ${total}`} />
    <div className="grid grid-cols-2 gap-3">
      <div className="flex flex-col gap-3">
        {activity.pairs.map((pair, i) => <button key={`l${i}-${shake?.left === i ? shake.n : 0}`} type="button" data-left={pair[0]} disabled={matched.includes(i)}
          onClick={() => choose('left', i)} className={card(pick.left === i, matched.includes(i), shake?.left === i)}>{pair[0]}</button>)}
      </div>
      <div className="flex flex-col gap-3">
        {right.map((item, j) => <button key={`r${j}-${shake?.right === j ? shake.n : 0}`} type="button" data-right={item.text} disabled={matched.includes(item.pair)}
          onClick={() => choose('right', j)} className={card(pick.right === j, matched.includes(item.pair), shake?.right === j)}>{item.text}</button>)}
      </div>
    </div>
    {activity.relation === 'compound' && matched.length > 0 && <div className="flex flex-wrap justify-center gap-2" data-testid="compounds">
      {matched.map(i => <span key={i} className="rounded-xl bg-white/90 text-stone-900 px-3 py-1 text-xl font-bold">{activity.pairs[i][0]} + {activity.pairs[i][1]} = <span className="text-green-800">{activity.pairs[i][0]}{activity.pairs[i][1]}</span></span>)}
    </div>}
    {matched.length === total && <FeedbackBar tone="good" title="All matched! 🎉" onAction={onDone} />}
  </main>
}

// ---------------- abc order ----------------

export function AbcOrderActivity({ activity, order, rng, ...keep }) {
  const driver = useStepDriver(inOrder(activity.sets, order), set => set.answer.join(' '), keep)
  return <AbcStep key={driver.turn} step={driver.step} counter={driver.counter} prompt={promptFor(activity)} rng={rng} onMiss={driver.miss} onNext={driver.finishStep} />
}

function AbcStep({ step, counter, prompt, rng, onMiss, onNext }) {
  const answer = useMemo(() => abcSorted(step.words), [step])
  const [cards] = useState(() => {
    const mixed = scramble(step.words, rng)
    // Never deal them already in ABC order.
    return mixed.length > 1 && mixed.every((word, i) => word === answer[i]) ? [...mixed.slice(1), mixed[0]] : mixed
  })
  const [placed, setPlaced] = useState([])
  const [strikes, setStrikes] = useState(0) // wrong taps at this position
  const [missedAny, setMissedAny] = useState(false)
  const [hint, setHint] = useState(null) // { text, word, n }
  const done = placed.length === answer.length

  const tap = word => {
    if (done || placed.includes(word)) return
    const want = answer[placed.length]
    feelAnswer(word === want)
    if (word === want) { setPlaced(p => [...p, word]); setStrikes(0); setHint(null); return }
    setMissedAny(true); onMiss()
    setStrikes(s => s + 1)
    setHint({ text: letterHint(want, word), word, n: (hint?.n || 0) + 1 })
  }
  return <main className={main}>
    <Prompt text={prompt} counter={counter} />
    <ol className="flex flex-col gap-2" data-testid="abc-slots">
      {answer.map((_, i) => <li key={i} className="flex items-center gap-3">
        <span className="w-10 h-10 shrink-0 rounded-full bg-white/25 flex items-center justify-center text-xl font-extrabold">{i + 1}</span>
        <span className={`flex-1 h-14 rounded-2xl flex items-center px-4 text-3xl font-extrabold ${placed[i] ? 'bg-green-200 text-green-950' : 'border-4 border-dashed border-white/50'}`}>{placed[i] || ''}</span>
      </li>)}
    </ol>
    <p className="min-h-8 text-center text-xl font-bold text-yellow-100" role="status">{hint?.text || ''}</p>
    <div className="flex flex-wrap justify-center gap-3">
      {cards.filter(word => !placed.includes(word)).map(word => <button key={`${word}-${hint?.word === word ? hint.n : 0}`} type="button" onClick={() => tap(word)} data-word={word}
        className={`rounded-2xl px-5 py-3 text-3xl font-extrabold shadow-md bg-white text-stone-900 ${hint?.word === word ? 'animate-shake' : ''} ${strikes >= 2 && word === answer[placed.length] ? 'ring-4 ring-yellow-300' : ''}`}>{word}</button>)}
    </div>
    {done && <FeedbackBar tone="good" title={missedAny ? 'You got them in order!' : 'Yes! ABC order! 🎉'} onAction={() => onNext(!missedAny)}>{answer.join(', ')}</FeedbackBar>}
  </main>
}

// "bee comes before cat: b comes before c." Points at the first letter that differs.
function letterHint(want, tapped) {
  let i = 0
  while (i < want.length && want[i] === tapped[i]) i++
  if (i >= want.length) return `${want} comes first. It is shorter.`
  const which = i === 0 ? 'first' : i === 1 ? 'second' : 'third'
  return `Look at the ${which} letter: ${want[i]} comes before ${tapped[i] ?? 'nothing'}.`
}

// ---------------- context ----------------

export function ContextActivity({ activity, order, ...keep }) {
  const driver = useStepDriver(inOrder(activity.items, order), item => `${item.word}: ${item.sentence}`, keep)
  return <ContextStep key={driver.turn} step={driver.step} returning={driver.returning} counter={driver.counter} prompt={promptFor(activity)} onMiss={driver.miss} onNext={driver.finishStep} />
}

function ContextStep({ step, returning, counter, prompt, onMiss, onNext }) {
  const [missed, setMissed] = useState(null)
  const [got, setGot] = useState(false)
  const at = step.sentence.indexOf(step.word)
  return <main className={main}>
    <Prompt text={prompt} counter={counter} />
    <p className="rounded-3xl bg-amber-50 text-stone-900 px-5 py-5 text-2xl sm:text-3xl leading-relaxed shadow-xl" data-testid="context-sentence">
      {step.sentence.slice(0, at)}<span className="font-extrabold border-b-4 border-orange-500 box-decoration-clone">{step.word}</span>{step.sentence.slice(at + step.word.length)}
    </p>
    <p className="text-xl sm:text-2xl font-bold">{step.question || <>What does <span className="border-b-4 border-white box-decoration-clone">{step.word}</span> mean here?</>}</p>
    <Choices choices={step.choices} right={got || missed !== null ? step.answer : null} missed={missed} locked={got || missed !== null}
      onPick={i => { feelAnswer(i === step.answer); if (i === step.answer) setGot(true); else { setMissed(i); onMiss() } }} />
    {got && <FeedbackBar tone="good" title="Yes! 🎉" onAction={() => onNext(true)} />}
    {missed !== null && <FeedbackBar tone="oops" title="The answer is in green." onAction={() => onNext(false)} actionLabel="Got it">
      {step.why || 'Read the sentence again with that meaning. It makes sense!'} {returning ? '' : 'You will see this one again.'}
    </FeedbackBar>}
  </main>
}

// ---------------- word parts ----------------

export function WordPartsActivity({ activity, order, rng, ...keep }) {
  const driver = useStepDriver(inOrder(activity.items, order), item => `${item.base} ${item.part}`, keep)
  return <WordPartsStep key={driver.turn} step={driver.step} returning={driver.returning} counter={driver.counter} prompt={promptFor(activity)} rng={rng} onMiss={driver.miss} onNext={driver.finishStep} />
}

function WordPartsStep({ step, returning, counter, prompt, rng, onMiss, onNext }) {
  const [choices] = useState(() => scramble(step.result_choices, rng))
  const [phase, setPhase] = useState('build') // build | meaning
  const [buildMiss, setBuildMiss] = useState(null)
  const [built, setBuilt] = useState(false)
  const [meaningMiss, setMeaningMiss] = useState(null)
  const [meant, setMeant] = useState(false)
  const prefix = step.part.endsWith('-')
  const partText = step.part.replace('-', '')
  const box = 'rounded-2xl px-3 sm:px-4 py-2 text-3xl sm:text-4xl font-extrabold shadow-md'
  const answerIndex = choices.indexOf(step.result)
  const firstTry = buildMiss === null && meaningMiss === null

  return <main className={main}>
    <Prompt text={prompt} counter={counter} />
    <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3" data-testid="word-sum">
      {prefix && <><span className={`${box} bg-yellow-300 text-orange-950`}>{partText}</span><span className="text-3xl font-black">+</span></>}
      <span className={`${box} bg-white text-stone-900`}>{step.base}</span>
      {!prefix && <><span className="text-3xl font-black">+</span><span className={`${box} bg-yellow-300 text-orange-950`}>{partText}</span></>}
      <span className="text-3xl font-black">=</span>
      <span className={`${box} ${phase === 'meaning' ? 'bg-green-300 text-green-950' : 'bg-white/20 text-white'}`}>{phase === 'meaning' ? step.result : '?'}</span>
    </div>
    {phase === 'build' && <>
      <p className="text-xl sm:text-2xl font-bold">Which word do they make?</p>
      <Choices choices={choices} right={built || buildMiss !== null ? answerIndex : null} missed={buildMiss} locked={built || buildMiss !== null}
        onPick={i => { feelAnswer(i === answerIndex); if (i === answerIndex) setBuilt(true); else { setBuildMiss(i); onMiss() } }} />
    </>}
    {phase === 'meaning' && <>
      <p className="text-xl sm:text-2xl font-bold">What does <span className="border-b-4 border-white box-decoration-clone">{step.result}</span> mean?</p>
      <Choices choices={step.meaning_choices} right={meant || meaningMiss !== null ? step.meaning_answer : null} missed={meaningMiss} locked={meant || meaningMiss !== null}
        onPick={i => { feelAnswer(i === step.meaning_answer); if (i === step.meaning_answer) setMeant(true); else { setMeaningMiss(i); onMiss() } }} />
    </>}
    {phase === 'build' && built && <FeedbackBar tone="good" title={`Yes! ${step.result}`} onAction={() => setPhase('meaning')} />}
    {phase === 'build' && buildMiss !== null && <FeedbackBar tone="oops" title={`It is ${step.result}.`} onAction={() => setPhase('meaning')}>
      {step.note || 'Look at how the word changed.'}
    </FeedbackBar>}
    {phase === 'meaning' && meant && <FeedbackBar tone="good" title="Yes! 🎉" onAction={() => onNext(firstTry)} />}
    {phase === 'meaning' && meaningMiss !== null && <FeedbackBar tone="oops" title="The answer is in green." onAction={() => onNext(false)} actionLabel="Got it">
      {returning ? 'Good try!' : 'You will see this one again.'}
    </FeedbackBar>}
  </main>
}
