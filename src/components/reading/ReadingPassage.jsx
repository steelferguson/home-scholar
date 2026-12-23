import { useEffect, useMemo, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import EarnedBanner from '../wallet/EarnedBanner'
import PassageText from './PassageText'
import { GlossaryText } from '../kid/HearWord'
import { ChoiceAnswer, InTextAnswer, SequenceAnswer, ShortResponse, WordInSentence } from './QuestionViews'
import {
  createReadingSession, passageWordCount, IN_TEXT_OPTIONS, readingLockMs, evidenceParagraph, evidenceSentence, sentenceText,
} from '../../lib/reading'
import { feelAnswer, feel } from '../../lib/feedback'
import SoundToggle from '../kid/SoundToggle'

const shell = 'min-h-screen bg-gradient-to-b from-violet-500 to-purple-800 text-white flex flex-col'
const GENRE_ICON = { realistic: '🏡', fable: '🦊', folktale: '🌳', informational: '🔎', poem: '🎵', how_to: '🛠️', play: '🎭', drama: '🎭', persuasive: '📣', letter: '✉️', biography: '🧑', paired: '📚' }
const GENRE_NOUN = { poem: 'poem', informational: 'article', how_to: 'article', persuasive: 'article', biography: 'article', play: 'play', drama: 'play', letter: 'letter', paired: 'two texts' }

// Full-screen reading lesson: read the passage (the button unlocks after a few
// seconds) -> questions one at a time with the passage one tap away -> stars.
// Presentational: no Supabase here, so /preview.html can render it.
//
// Props:
//   content      the reading_passage JSON
//   onExit()     leave the lesson
//   onFinish(summary) -> Promise<earned | null>  pay and save; throw to offer a retry
//   waitForSave  block leaving while onFinish runs (daily plan, free choice)
//   allowReplay  offer "Read it again" on the results screen
export default function ReadingPassage({ content, onExit, onFinish, waitForSave = false, allowReplay = true }) {
  const [round, setRound] = useState(0)
  // A fresh session per round ("Read it again" bumps round).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const session = useMemo(() => createReadingSession(content.questions), [content, round])
  const [screen, setScreen] = useState('read') // read | questions | results
  const [, setTick] = useState(0) // the session object mutates; bump to re-render
  const [state, setState] = useState('answering') // answering | retry | correct | reveal
  const [missed, setMissed] = useState([]) // wrong responses on this question
  const [lookBack, setLookBack] = useState(false)
  const [summary, setSummary] = useState(null)
  const [save, setSave] = useState({ status: 'idle', earned: null }) // idle | saving | done | error

  const words = useMemo(() => passageWordCount(content.passage), [content])
  const glossary = content.glossary || {}

  useEffect(() => { window.scrollTo(0, 0) }, [screen, session.index])

  const finish = async result => {
    setSave({ status: 'saving', earned: null })
    try { setSave({ status: 'done', earned: await onFinish?.(result) ?? null }) }
    catch { setSave({ status: 'error', earned: null }) }
  }

  const advance = () => {
    session.next()
    setState('answering'); setMissed([]); setLookBack(false); setTick(t => t + 1)
    if (session.done) {
      const result = session.summary()
      setSummary(result); setScreen('results')
      feel('complete')
      confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 } })
      finish(result)
    }
  }

  const check = response => {
    const outcome = session.answer(response)
    if (!outcome) return
    feelAnswer(outcome.outcome === 'correct')
    if (outcome.outcome === 'correct') { setState('correct'); confetti({ particleCount: 40, spread: 60, origin: { y: 0.7 } }) }
    else {
      setMissed(m => [...m, response])
      setState(outcome.outcome)
      // A first miss sends him back to the text, with the evidence in yellow.
      const question = session.current
      if (outcome.outcome === 'retry' && question.type !== 'find_evidence' && evidenceParagraph(question)) setLookBack(true)
    }
  }

  const replay = () => {
    setSummary(null); setSave({ status: 'idle', earned: null })
    setState('answering'); setMissed([]); setLookBack(false)
    setRound(r => r + 1); setScreen('read')
  }

  const pending = waitForSave && save.status === 'saving'
  const exitButton = <button type="button" disabled={pending} onClick={onExit} aria-label="Exit" className="shrink-0 bg-white/20 hover:bg-white/30 rounded-full w-12 h-12 text-xl font-bold">✕</button>

  if (screen === 'read') return <ReadScreen key={round} content={content} words={words} glossary={glossary} exitButton={exitButton} onDone={() => setScreen('questions')} />

  if (screen === 'results') return <div className={shell}>
    <div className="flex items-center px-4 py-3">{exitButton}</div>
    <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center pb-10">
      <p className="text-6xl tracking-widest" aria-label={`${summary.stars} of 3 stars`} data-testid="stars">
        {[1, 2, 3].map(n => <span key={n} className={n <= summary.stars ? '' : 'opacity-30 grayscale'}>⭐</span>)}
      </p>
      <h1 className="text-4xl font-extrabold">{summary.stars === 3 ? 'Super reading!' : 'Nice reading!'}</h1>
      {summary.total > 0 && <p className="text-2xl">{summary.firstTry} of {summary.total} right the first time</p>}
      <p className="text-lg opacity-90 max-w-md">Good readers look back at the text to check. Keep doing that!</p>
      <EarnedBanner earned={save.earned} error={save.status === 'error' ? 'Couldn’t save this step.' : null} className="text-yellow-300" />
      {pending && <p role="status">Saving your reading…</p>}
      {save.status === 'error' && <button type="button" onClick={() => finish(summary)} className="bg-white text-purple-900 font-bold rounded-full px-6 py-2">Retry save</button>}
      <div className="flex flex-wrap justify-center gap-4">
        {allowReplay && <button type="button" disabled={pending} onClick={replay} className="bg-yellow-300 text-purple-950 text-xl font-extrabold rounded-full px-8 py-3 shadow-lg">Read it again</button>}
        <button type="button" disabled={pending} onClick={onExit} className="bg-white/20 text-xl font-bold rounded-full px-8 py-3">Done</button>
      </div>
    </div>
  </div>

  const question = session.current
  if (!question) return null
  const highlight = state === 'retry' || state === 'reveal' ? evidenceParagraph(question) : null
  const revealSentence = state === 'reveal' ? evidenceSentence(question) : null
  const isEvidence = question.type === 'find_evidence'

  return <div className={shell}>
    <div className="flex items-center gap-3 px-4 py-3">
      {exitButton}
      <div className="flex-1 h-4 bg-white/20 rounded-full overflow-hidden" role="progressbar" aria-label="Questions answered" aria-valuenow={session.index} aria-valuemin={0} aria-valuemax={session.total}>
        <div className="h-full bg-yellow-300 transition-all" style={{ width: `${session.index / session.total * 100}%` }} />
      </div>
      <span className="text-lg font-bold tabular-nums">{session.index + 1} / {session.total}</span>
      <SoundToggle onDark />
    </div>
    {!isEvidence && <div className="px-4 pb-2 flex justify-end max-w-2xl w-full mx-auto">
      <button type="button" onClick={() => setLookBack(true)} className="flex items-center gap-2 bg-white text-purple-900 font-extrabold text-lg rounded-full px-5 py-3 shadow-lg">
        <span aria-hidden="true">📖</span> Look back
      </button>
    </div>}

    <main key={`${round}-${session.index}`} className="flex-1 w-full max-w-2xl mx-auto px-4 pb-10 flex flex-col gap-4">
      <h1 className="text-2xl sm:text-3xl font-extrabold leading-snug drop-shadow-sm"><GlossaryText text={promptFor(question)} glossary={glossary} look="light" withMeaning={false} /></h1>
      {question.type === 'in_text' && <blockquote className="rounded-2xl bg-white text-stone-900 px-5 py-4 text-2xl font-bold shadow-md">“{question.statement}”</blockquote>}
      {question.type === 'vocab_context' && <WordInSentence passage={content.passage} word={question.word} />}

      {isEvidence && <div className="rounded-3xl bg-amber-50 p-5 sm:p-6 shadow-xl">
        <p className="text-base font-bold text-purple-800 mb-3">Tap a sentence to choose it.</p>
        <EvidencePicker passage={content.passage} glossary={glossary} state={state} missed={missed} highlight={highlight} reveal={revealSentence} onCheck={check} />
      </div>}
      {(question.type === 'choice' || question.type === 'vocab_context') && <ChoiceAnswer question={question} state={state} missed={missed} onCheck={check} />}
      {question.type === 'in_text' && <InTextAnswer question={question} state={state} missed={missed} onCheck={check} />}
      {/* His order was cleared, so say why right where he looks. */}
      {question.type === 'sequence' && state === 'retry' && <Feedback question={question} state={state} passage={content.passage} onLook={() => setLookBack(true)} />}
      {question.type === 'sequence' && <SequenceAnswer question={question} state={state} onCheck={check} />}
      {question.type === 'short_response' && <ShortResponse onSave={text => { session.answer(text); advance() }} />}

      {!(question.type === 'sequence' && state === 'retry') && <Feedback question={question} state={state} passage={content.passage} revealSentence={revealSentence} onLook={() => setLookBack(true)} onNext={advance} />}
    </main>

    {lookBack && <LookBack content={content} glossary={glossary} highlight={highlight} reveal={revealSentence} retry={state === 'retry'} check={question.type === 'in_text'} onClose={() => setLookBack(false)} />}
  </div>
}

function promptFor(question) {
  if (question.type === 'in_text') return question.prompt || 'Does the text say this?'
  if (question.type === 'sequence') return question.prompt || 'Put these in order.'
  return question.prompt
}

// The passage on its own. "I finished reading" unlocks after a few seconds.
// Exported (with EvidencePicker and LookBack) for the checkpoint player.
export function ReadScreen({ content, words, glossary, exitButton, onDone }) {
  const lockMs = readingLockMs(words)
  const started = useRef(null)
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    started.current = Date.now()
    const id = setInterval(() => {
      const ms = Date.now() - started.current
      setElapsed(ms)
      if (ms >= lockMs) clearInterval(id)
    }, 200)
    return () => clearInterval(id)
  }, [lockMs])
  const ready = elapsed >= lockMs
  const share = Math.min(1, elapsed / lockMs)
  const hasGlossary = Object.keys(glossary).length > 0
  return <div className={shell}>
    <div className="flex items-center gap-3 px-4 py-3">
      {exitButton}
      <span className="text-lg font-bold opacity-90">Read the {GENRE_NOUN[content.genre] || 'story'}</span>
    </div>
    <main className="flex-1 w-full max-w-2xl mx-auto px-4 pb-32">
      <article className="rounded-3xl bg-amber-50 p-6 sm:p-10 shadow-2xl">
        <p className="text-5xl mb-2" aria-hidden="true">{content.icon || GENRE_ICON[content.genre] || '📖'}</p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-purple-900 mb-5 leading-tight">{content.title}</h1>
        <PassageText passage={content.passage} glossary={glossary} />
        {hasGlossary && <p className="mt-6 text-base text-stone-600">Tap an <span className="underline decoration-violet-500 decoration-[3px] underline-offset-4 font-semibold text-violet-900">underlined word</span> to hear it.</p>}
      </article>
    </main>
    <div className="fixed bottom-0 inset-x-0 px-4 py-4 bg-purple-800 border-t border-white/15 shadow-[0_-8px_24px_rgba(0,0,0,0.25)] flex justify-center">
      <button type="button" disabled={!ready} onClick={onDone}
        className="relative overflow-hidden w-full max-w-md bg-yellow-300 text-purple-950 text-2xl font-extrabold rounded-full px-8 py-4 shadow-xl disabled:opacity-100! disabled:bg-white/15 disabled:text-white/90 disabled:shadow-none">
        {!ready && <span className="absolute inset-y-0 left-0 bg-yellow-300/35 transition-[width] duration-200" style={{ width: `${share * 100}%` }} aria-hidden="true" />}
        <span className="relative">I finished reading</span>
      </button>
    </div>
  </div>
}

// find_evidence: the passage itself is the answer surface.
export function EvidencePicker({ passage, glossary, state, missed, highlight, reveal, onCheck }) {
  const [pick, setPick] = useState(null)
  const locked = state === 'correct' || state === 'reveal'
  const shownReveal = state === 'correct' ? pick : reveal
  return <>
    <PassageText passage={passage} glossary={glossary} mode="select" selected={locked ? null : pick} wrong={missed}
      highlight={state === 'retry' ? highlight : null} reveal={shownReveal} scrollToHighlight={state !== 'answering'}
      onSelect={id => { if (!locked && !missed.includes(id)) setPick(id) }} />
    {!locked && <div className="sticky bottom-3 pt-4 flex flex-col items-center gap-2">
      {state === 'retry' && <p role="status" className="rounded-full bg-yellow-300 text-purple-950 font-bold text-lg px-4 py-2 shadow-md text-center">Not quite. Look in the yellow part and try once more.</p>}
      <button type="button" disabled={!pick || missed.includes(pick)} onClick={() => onCheck(pick)}
        className="w-full sm:w-auto sm:min-w-64 bg-yellow-300 text-purple-950 text-2xl font-extrabold rounded-full px-10 py-4 shadow-lg disabled:opacity-100! disabled:bg-stone-300 disabled:text-stone-500 disabled:shadow-none">Check</button>
    </div>}
  </>
}

function answerText(question) {
  if (question.type === 'choice' || question.type === 'vocab_context') return question.choices[question.answer]
  if (question.type === 'in_text') return IN_TEXT_OPTIONS.find(o => o.value === question.answer)?.hint
  return null
}

function Feedback({ question, state, passage, revealSentence, onLook, onNext }) {
  if (state === 'answering') return null
  const next = <button type="button" onClick={onNext} autoFocus className="bg-yellow-300 text-purple-950 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg">Next</button>
  // Pinned to the bottom of the screen so it shows even below a long passage.
  if (state === 'correct') return <div className="sticky bottom-3 z-10 flex flex-col items-center gap-3 rounded-2xl bg-purple-700/95 py-4 shadow-xl" role="status">
    <p className="text-3xl font-extrabold text-yellow-200">Yes! 🎉</p>{next}
  </div>
  if (state === 'retry') {
    if (question.type === 'find_evidence') return null // the picker shows its own hint
    const where = question.type === 'sequence' ? 'Look back at the text. What happened first? Then try once more.'
      : question.type === 'in_text' ? 'Read the yellow part again. Does it say that? Then try once more.'
      : evidenceParagraph(question) ? 'Look back at the yellow part of the text, then try once more.'
      : 'Look back at the text, then try once more.'
    return <div className="rounded-2xl bg-white/15 p-4 flex flex-col sm:flex-row items-center gap-3" role="status">
      <p className="text-xl font-bold flex-1 text-center sm:text-left">Not quite. {where}</p>
      {question.type !== 'find_evidence' && <button type="button" onClick={onLook} className="bg-white text-purple-900 font-extrabold text-lg rounded-full px-5 py-3">📖 Look back</button>}
    </div>
  }
  const proof = revealSentence ? sentenceText(passage, revealSentence) : null
  const answer = answerText(question)
  return <div className="sticky bottom-3 z-10 rounded-2xl bg-white text-stone-900 p-5 flex flex-col gap-3 shadow-xl" role="status">
    {question.type === 'find_evidence' ? <p className="text-xl font-bold">This is the sentence that proves it. It is green in the text.</p>
      : question.type === 'sequence' ? <p className="text-xl font-bold">Here is the right order.</p>
      : <p className="text-xl font-bold">The answer is: <span className="text-green-800">{answer}</span></p>}
    {question.type === 'in_text' && question.answer === 'not_said' && <p className="text-lg">The text never tells us that. Good readers only say what the text says.</p>}
    {proof && question.type !== 'find_evidence' && <blockquote className="rounded-xl bg-green-100 border-l-8 border-green-400 px-4 py-3 text-lg leading-relaxed"><span className="block text-sm font-bold text-green-900 mb-1">The text says:</span>{proof}</blockquote>}
    <div className="text-center pt-1">{next}</div>
  </div>
}

// The passage, one tap away during questions. After a miss, the paragraph
// holding the evidence is yellow and scrolled into view. check: the question is
// "Does the text say this?", where the answer may be that it does not, so the
// yellow part is a place to check, not where the answer sits.
export function LookBack({ content, glossary, highlight, reveal, retry, check = false, onClose }) {
  useEffect(() => {
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = before }
  }, [])
  return <div className="fixed inset-0 z-30 bg-purple-900/70 flex justify-center" role="dialog" aria-modal="true" aria-label="The text">
    <div className="w-full max-w-2xl h-full flex flex-col bg-amber-50 text-stone-900 sm:my-4 sm:h-auto sm:rounded-3xl shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 bg-white border-b border-amber-200">
        <p className="text-lg font-bold text-purple-900">{retry && highlight ? (check ? 'Read the yellow part. Does it say that?' : 'The answer is in the yellow part.') : content.title}</p>
        <button type="button" onClick={onClose} className="shrink-0 bg-purple-700 text-white font-extrabold text-lg rounded-full px-5 py-3">Back to the question</button>
      </div>
      <div className="flex-1 overflow-y-auto p-6 sm:p-8">
        <PassageText passage={content.passage} glossary={glossary} highlight={highlight} reveal={reveal} scrollToHighlight />
      </div>
    </div>
  </div>
}
