import { useEffect, useMemo, useRef, useState } from 'react'
import confetti from 'canvas-confetti'
import Keypad from '../math/Keypad'
import { Problem } from '../skill/SkillPractice'
import { ReadScreen, EvidencePicker, LookBack } from '../reading/ReadingPassage'
import { ChoiceAnswer, InTextAnswer, SequenceAnswer, WordInSentence } from '../reading/QuestionViews'
import { answerDigits, factsFor, questionParts } from '../../lib/mathFacts'
import { checkAnswer as checkReading, passageWordCount } from '../../lib/reading'
import { loadSkillMap } from '../../lib/skillMap'
import {
  checkpointParts, newResults, nextPosition, partsDone, sectionById, sectionResult, factsQuestions, answerFact,
  ladderItem, answerLadder, readingState, startPassage, answerReading, checkQuestions, passageUrl, answerSurvey, surveyProgress, placementOutcome,
} from '../../lib/checkpoint'
import { feel } from '../../lib/feedback'
import SoundToggle from '../kid/SoundToggle'

const shells = {
  calm: 'min-h-screen bg-gradient-to-b from-sky-500 to-indigo-700 text-white flex flex-col',
  math: 'min-h-screen bg-gradient-to-b from-emerald-400 to-teal-700 text-white flex flex-col',
  reading: 'min-h-screen bg-gradient-to-b from-violet-500 to-purple-800 text-white flex flex-col',
}
const GOT_IT_MS = 650
const FACT_GOT_IT_MS = 350
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())
const fetchJson = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error('missing'))))
// Preview only: the current answer, so a browser test can take the check.
const expose = (on, data) => { if (on && typeof window !== 'undefined') window.__checkpointDebug = data }
const bigButton = 'bg-yellow-300 text-indigo-950 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg disabled:opacity-50'

// Full-screen check-up (lesson type `checkpoint`): intro -> sections in short
// parts, with a break screen between parts -> "All done!". Calm on purpose:
// no right or wrong marks, no score, no stars; every answer gets the same
// "Got it". Presentational: no Supabase here, so /preview.html can run it.
//
// Props:
//   definition      the checkpoint JSON (src/lib/checkpoint.js)
//   title           heading (defaults to definition.title)
//   initialResults  saved results to resume from (or null for a new run)
//   seed            fixes the run's problems (preview and tests); random otherwise
//   onSave(results) called after every answer; fire and forget
//   onFinish(results, outcome) -> Promise   save the finished run; throw to offer a retry
//   onExit()        leave (progress is already saved)
//   loadPassage(url), loadMap()  content loaders (defaults fetch the app's content)
//   debug           preview only: window.__checkpointDebug holds the current answer
export default function Checkpoint({ definition, title, initialResults, seed, onSave, onFinish, onExit, loadPassage = fetchJson, loadMap = loadSkillMap, debug = false }) {
  const [results, setResults] = useState(() => initialResults || newResults(seed))
  const parts = useMemo(() => checkpointParts(definition), [definition])
  const [resumed] = useState(() => Boolean(initialResults && Object.keys(initialResults.sections || {}).length))
  const position = nextPosition(definition, results)
  const [screen, setScreen] = useState(position ? 'intro' : 'end') // intro | section | break | end
  const [gotIt, setGotIt] = useState(false)
  const [save, setSave] = useState({ status: 'idle' })
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => { window.scrollTo(0, 0) }, [screen, position?.section])

  const finish = async final => {
    setSave({ status: 'saving' })
    try {
      const map = await loadMap().catch(() => null)
      await onFinish?.(final, placementOutcome(definition, final, map))
      setSave({ status: 'done' })
    } catch { setSave({ status: 'error' }) }
  }

  // Every answer: save, a neutral "Got it", then move on (to a break between parts).
  const respond = (next, ms = GOT_IT_MS) => {
    if (gotIt) return
    onSave?.(next)
    setGotIt(true)
    feel('step') // the same for every answer: a check-up never says right or wrong
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setGotIt(false)
      const before = nextPosition(definition, results)
      const after = nextPosition(definition, next)
      setResults(next)
      if (!after) feel('complete')
      if (!after) { setScreen('end'); finish(next); confetti({ particleCount: 80, spread: 80, origin: { y: 0.6 } }) }
      else if (before && after.part !== before.part) setScreen('break')
    }, ms)
  }

  const heading = title || definition.title
  const exitButton = <button type="button" onClick={onExit} aria-label="Stop for now" className="shrink-0 bg-white/20 hover:bg-white/30 rounded-full w-12 h-12 text-xl font-bold">✕</button>
  const dots = <PartDots total={parts.length} done={partsDone(definition, results)} current={position?.part} />

  if (screen === 'intro') return <div className={shells.calm}>
    <div className="flex items-center gap-3 px-4 py-3">{exitButton}{dots}</div>
    <main className="flex-1 flex flex-col items-center justify-center gap-6 px-6 text-center pb-10" data-testid="checkpoint-intro">
      <p className="text-7xl" aria-hidden="true">🧭</p>
      <h1 className="text-4xl font-extrabold">{heading}</h1>
      {resumed
        ? <p className="text-2xl max-w-md">Welcome back! You are on part {position.part + 1} of {parts.length}.</p>
        : <>
          {definition.intro && <p className="text-2xl max-w-md">{definition.intro}</p>}
          <p className="text-xl opacity-90 max-w-md">{parts.length} short parts. You can take a break after each one. Just do your best. If you are not sure, make your best guess.</p>
        </>}
      <button type="button" onClick={() => setScreen('section')} className={bigButton}>{resumed ? 'Keep going' : 'Start'}</button>
    </main>
  </div>

  if (screen === 'break') return <div className={shells.calm}>
    <div className="flex items-center gap-3 px-4 py-3">{exitButton}{dots}</div>
    <main className="flex-1 flex flex-col items-center justify-center gap-6 px-6 text-center pb-10" data-testid="checkpoint-break">
      <p className="text-7xl" aria-hidden="true">🌟</p>
      <h1 className="text-4xl font-extrabold">Part {partsDone(definition, results)} done!</h1>
      <p className="text-2xl max-w-md">Great work. Stretch, get a drink of water, or take a break and finish later.</p>
      <p className="text-xl opacity-90">{parts.length - partsDone(definition, results)} {parts.length - partsDone(definition, results) === 1 ? 'part' : 'parts'} to go.</p>
      <div className="flex flex-col sm:flex-row gap-4 w-full max-w-md">
        <button type="button" onClick={() => setScreen('section')} className={`${bigButton} flex-1 px-6`}>Keep going</button>
        <button type="button" onClick={onExit} className="flex-1 bg-white/20 text-2xl font-bold rounded-full px-6 py-4">Stop for now</button>
      </div>
    </main>
  </div>

  if (screen === 'end' || !position) return <div className={shells.calm}>
    <div className="flex items-center gap-3 px-4 py-3">{dots}</div>
    <main className="flex-1 flex flex-col items-center justify-center gap-6 px-6 text-center pb-10" data-testid="checkpoint-end">
      <p className="text-7xl" aria-hidden="true">🎈</p>
      <h1 className="text-4xl font-extrabold">All done!</h1>
      <p className="text-2xl max-w-md">Thank you for showing what you know.</p>
      {save.status === 'saving' && <p role="status">Saving…</p>}
      {save.status === 'idle' && <button type="button" onClick={() => finish(results)} className="bg-white text-indigo-900 font-bold rounded-full px-6 py-3">Save my answers</button>}
      {save.status === 'error' && <>
        <p role="alert" className="text-xl">Couldn’t save. Ask a grown-up to check the internet.</p>
        <button type="button" onClick={() => finish(results)} className="bg-white text-indigo-900 font-bold rounded-full px-6 py-3">Try again</button>
      </>}
      <button type="button" disabled={save.status === 'saving'} onClick={onExit} className={bigButton}>Done</button>
    </main>
  </div>

  const section = sectionById(definition, position.section)
  const theme = section.kind === 'reading_ladder' ? 'reading' : section.kind === 'survey' ? 'calm' : 'math'
  const header = <div className="flex items-center gap-3 px-4 py-3">
    {exitButton}
    <span className="flex-1 min-w-0 text-lg font-bold truncate" data-testid="section-title">{section.title}</span>
    {dots}
    <SoundToggle onDark />
  </div>
  let body = null
  if (section.kind === 'facts') body = <FactsSection key={section.id} section={section} results={results} locked={gotIt} debug={debug}
    onAnswer={(value, ms) => respond(answerFact(section, results, value, ms), FACT_GOT_IT_MS)} />
  else if (section.kind === 'skill_ladder') body = <LadderSection key={section.id} section={section} results={results} locked={gotIt} debug={debug}
    onAnswer={response => respond(answerLadder(section, results, response))} />
  else if (section.kind === 'survey') body = <SurveySection key={section.id} section={section} saved={sectionResult(results, section.id)}
    onProgress={(answers, at) => { const next = surveyProgress(section, results, answers, at); onSave?.(next); setResults(next) }} onDone={answers => respond(answerSurvey(section, results, answers))} />
  else if (section.kind === 'reading_ladder') {
    return <ReadingSection key={section.id} section={section} results={results} header={header} exitButton={exitButton} locked={gotIt}
      gotIt={gotIt} loadPassage={loadPassage} debug={debug} onResults={respond} onSkip={next => { onSave?.(next); setResults(next) }} />
  }
  return <div className={shells[theme]}>
    {header}
    <div className="relative flex-1 flex flex-col">{body}{gotIt && <GotIt />}</div>
  </div>
}

function PartDots({ total, done, current }) {
  return <div className="flex gap-1.5 shrink-0 ml-auto" role="img" aria-label={`Part ${Math.min(total, (current ?? done) + 1)} of ${total}`}>
    {Array.from({ length: total }, (_, i) => <span key={i} className={`w-3.5 h-3.5 rounded-full ${i < done ? 'bg-yellow-300' : i === current ? 'bg-white' : 'bg-white/30'}`} />)}
  </div>
}

// The same for every answer: never right or wrong.
function GotIt() {
  return <div className="absolute inset-0 z-20 flex items-start justify-center pt-24 bg-black/10" role="status" data-testid="got-it">
    <p className="rounded-full bg-white text-indigo-900 text-3xl font-extrabold px-8 py-4 shadow-xl">Got it! Next one 👍</p>
  </div>
}

function FactsSection({ section, results, locked, onAnswer, debug }) {
  const seed = results.seed
  const questions = useMemo(() => factsQuestions(section, { seed }), [section, seed])
  const answered = (sectionResult(results, section.id).answers || []).length
  const question = questions[answered]
  const digits = useMemo(() => answerDigits(factsFor(section)), [section])
  const [typed, setTyped] = useState('')
  const shownAt = useRef(now())
  const [lastAnswered, setLastAnswered] = useState(answered)
  if (lastAnswered !== answered) { setLastAnswered(answered); setTyped('') }
  useEffect(() => { shownAt.current = now() }, [answered])
  // Time away does not make him slower: the clock starts again when he is back.
  useEffect(() => {
    const back = () => { if (document.visibilityState !== 'hidden') shownAt.current = now() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [])
  expose(debug, { kind: 'facts', answer: question?.answer })
  if (!question) return null
  const { parts, blank } = questionParts(question)
  return <main className="flex-1 flex flex-col items-center justify-center gap-6 px-4 pb-6">
    <p className="text-lg font-bold opacity-90">{answered + 1} of {questions.length}</p>
    <div className="text-6xl sm:text-7xl font-extrabold tabular-nums flex items-center gap-4" data-testid="fact">
      {parts.map((part, i) => i !== blank ? <span key={i}>{part}</span>
        : <span key={i} className="min-w-[2ch] text-center rounded-2xl px-4 bg-white/20" data-testid="answer">{typed || '\u00a0'}</span>)}
    </div>
    <Keypad value={typed} disabled={locked} onChange={setTyped} maxLength={digits}
      onSubmit={() => { if (typed !== '' && !locked) onAnswer(typed, now() - shownAt.current) }} />
  </main>
}

function LadderSection({ section, results, locked, onAnswer, debug }) {
  const next = useMemo(() => ladderItem(section, results), [section, results])
  expose(debug, { kind: 'ladder', level: next?.level, answer: next?.item.answer, answerType: next?.item.answerType, choices: next?.item.choices })
  if (!next) return null
  const asked = (sectionResult(results, section.id).answers || []).length
  return <div className="flex-1 flex flex-col" data-testid="ladder" data-level={next.level}>
    <Problem key={`${section.id}-${asked}`} item={next.item} feedback={null} returning={false}
      onRespond={response => { if (!locked) onAnswer(response) }} onNext={() => {}} />
  </div>
}

function SurveySection({ section, saved, onProgress, onDone }) {
  const [index, setIndex] = useState(() => Math.min(Number.isInteger(saved.at) ? saved.at : 0, section.questions.length - 1))
  const [answers, setAnswers] = useState(() => saved.answers || {})
  const question = section.questions[index]
  const picked = answers[question.id] || []
  const toggle = id => setAnswers(a => ({ ...a, [question.id]: question.multi ? (picked.includes(id) ? picked.filter(x => x !== id) : [...picked, id]) : [id] }))
  const next = () => {
    if (index + 1 >= section.questions.length) { onDone(answers); return }
    setIndex(index + 1); onProgress(answers, index + 1)
  }
  return <main className="flex-1 w-full max-w-2xl mx-auto px-4 pb-8 flex flex-col gap-5" data-testid="survey">
    <h1 className="text-3xl font-extrabold leading-snug text-center pt-2">{question.prompt}</h1>
    <p className="text-lg text-center opacity-90">{question.multi ? 'Tap all you like.' : 'Tap one.'}</p>
    <div className="grid grid-cols-2 gap-3">
      {question.choices.map(c => {
        const on = picked.includes(c.id)
        return <button key={c.id} type="button" onClick={() => toggle(c.id)} aria-pressed={on} data-testid="survey-choice"
          className={`min-h-28 rounded-3xl flex flex-col items-center justify-center gap-1 px-3 py-3 text-xl font-extrabold shadow-md border-4 ${on ? 'bg-yellow-200 border-yellow-400 text-indigo-950' : 'bg-white border-white text-indigo-900'}`}>
          <span className="text-5xl" aria-hidden="true">{c.icon}</span>{c.label}
        </button>
      })}
    </div>
    <div className="flex flex-col items-center gap-2 pt-2">
      <button type="button" onClick={next} disabled={!picked.length} className={bigButton}>Next</button>
      <button type="button" onClick={next} className="text-lg font-bold underline underline-offset-4 px-4 py-3">Skip this one</button>
    </div>
  </main>
}

function promptFor(question) {
  if (question.type === 'in_text') return question.prompt || 'Does the text say this?'
  if (question.type === 'sequence') return question.prompt || 'Put these in order.'
  return question.prompt
}

// Read a passage (nothing is read aloud), then its graded questions, with no
// marks. Look back is always one tap away, as in a reading lesson.
function ReadingSection({ section, results, header, exitButton, gotIt, locked, loadPassage, onResults, onSkip, debug }) {
  const passages = sectionResult(results, section.id).answers || []
  const state = readingState(section, passages)
  const open = passages[passages.length - 1]
  const reading = open && open.rung === state.rung && (open.answers || []).length < open.total ? open : null
  const lesson = reading ? reading.lesson : state.lesson
  const [loaded, setLoaded] = useState({ lesson: null, content: null, failed: false })
  const [lookBack, setLookBack] = useState(false)
  useEffect(() => {
    if (!lesson) return
    let stale = false
    loadPassage(passageUrl(section, lesson))
      .then(content => { if (!stale) setLoaded({ lesson, content, failed: false }) })
      .catch(() => { if (!stale) setLoaded({ lesson, content: null, failed: true }) })
    return () => { stale = true }
  }, [lesson, section, loadPassage])
  const content = loaded.lesson === lesson ? loaded.content : null
  const questions = useMemo(() => checkQuestions(content), [content])
  // Each question starts at its top (he has just scrolled down a passage).
  const answered = reading ? reading.answers.length : -1
  useEffect(() => { window.scrollTo(0, 0) }, [lesson, answered])

  if (loaded.lesson === lesson && loaded.failed) return <div className={shells.reading}>{header}
    <main className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center">
      <p className="text-2xl font-bold">This story would not load.</p>
      <button type="button" className={bigButton} onClick={() => onSkip(startPassage(section, results, 0))}>Skip it</button>
    </main>
  </div>
  if (!content) return <div className={`${shells.reading} items-center justify-center`}><div className="text-3xl animate-bounce">📖 Loading...</div></div>

  if (!reading) {
    expose(debug, { kind: 'read', lesson, words: passageWordCount(content.passage) })
    return <ReadScreen key={lesson} content={content} words={passageWordCount(content.passage)} glossary={content.glossary || {}} exitButton={exitButton}
      onDone={() => onSkip(startPassage(section, results, questions.length))} />
  }
  const index = reading.answers.length
  const question = questions[index]
  if (!question) return null
  expose(debug, { kind: 'reading', type: question.type, answer: question.answer, items: question.items })
  const check = response => { if (!locked) onResults(answerReading(section, results, question, checkReading(question, response))) }
  return <div className={shells.reading}>
    {header}
    <div className="px-4 pb-2 flex items-center justify-between gap-3 max-w-2xl w-full mx-auto">
      <span className="text-lg font-bold opacity-90">Question {index + 1} of {questions.length}</span>
      {question.type !== 'find_evidence' && <button type="button" onClick={() => setLookBack(true)} className="flex items-center gap-2 bg-white text-purple-900 font-extrabold text-lg rounded-full px-5 py-3 shadow-lg">
        <span aria-hidden="true">📖</span> Look back
      </button>}
    </div>
    <main key={`${lesson}-${index}`} className="relative flex-1 w-full max-w-2xl mx-auto px-4 pb-10 flex flex-col gap-4" data-testid="reading-question" data-type={question.type}>
      <h1 className="text-2xl sm:text-3xl font-extrabold leading-snug drop-shadow-sm">{promptFor(question)}</h1>
      {question.type === 'in_text' && <blockquote className="rounded-2xl bg-white text-stone-900 px-5 py-4 text-2xl font-bold shadow-md">“{question.statement}”</blockquote>}
      {question.type === 'vocab_context' && <WordInSentence passage={content.passage} word={question.word} />}
      {question.type === 'find_evidence' && <div className="rounded-3xl bg-amber-50 p-5 sm:p-6 shadow-xl">
        <p className="text-base font-bold text-purple-800 mb-3">Tap a sentence to choose it.</p>
        <EvidencePicker passage={content.passage} glossary={content.glossary || {}} state="answering" missed={[]} highlight={null} reveal={null} onCheck={check} />
      </div>}
      {(question.type === 'choice' || question.type === 'vocab_context') && <ChoiceAnswer question={question} state="answering" missed={[]} onCheck={check} />}
      {question.type === 'in_text' && <InTextAnswer question={question} state="answering" missed={[]} onCheck={check} />}
      {question.type === 'sequence' && <SequenceAnswer question={question} state="answering" onCheck={check} />}
    </main>
    {gotIt && <div className="fixed inset-0 z-20"><GotIt /></div>}
    {lookBack && <LookBack content={content} glossary={content.glossary || {}} highlight={null} reveal={null} retry={false} onClose={() => setLookBack(false)} />}
  </div>
}
