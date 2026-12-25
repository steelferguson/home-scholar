import { useEffect, useMemo, useState } from 'react'
import confetti from 'canvas-confetti'
import { useKeepLesson, useSavedLesson } from '../../hooks/useLessonMemory'
import { fingerprint } from '../../lib/lessonMemory'
import EarnedBanner from '../wallet/EarnedBanner'
import WelcomeBack from '../kid/WelcomeBack'
import { createTracker, dealLesson, playableActivities, restoreLesson } from '../../lib/wordWork'
import { wordWorkSkillFor } from '../../lib/skillResults'
import { SpellActivity, BuildActivity, SortActivity, MatchActivity, AbcOrderActivity, ContextActivity, WordPartsActivity } from './Activities'
import { feel } from '../../lib/feedback'
import SoundToggle from '../kid/SoundToggle'

const shell = 'min-h-screen bg-gradient-to-b from-orange-400 to-rose-600 text-white flex flex-col'
const VIEWS = {
  spell: SpellActivity, build: BuildActivity, sort: SortActivity, match: MatchActivity,
  abc_order: AbcOrderActivity, context: ContextActivity, word_parts: WordPartsActivity,
}
const ICONS = { spell: '✏️', build: '🧱', sort: '🗂️', word_parts: '🧩', match: '🔗', abc_order: '🔤', context: '🔎' }
const NAMES = { spell: 'Spell', build: 'Build', sort: 'Sort', word_parts: 'Word parts', match: 'Match', abc_order: 'ABC order', context: 'Word meaning' }

// Full-screen word work lesson: intro -> activities in order -> stars.
// Presentational: no Supabase here, so /preview.html can render it.
//
// Props:
//   content      the word_work JSON
//   stats        per-word spelling stats { word: { correct_count, incorrect_count } }
//                (missed words are more likely to be picked for spelling)
//   onExit()     leave the lesson
//   onFinish(summary, { again, replay }) -> Promise<earned | null>  pay and save; throw to offer a retry
//                again: he finished before and only paying was missing, so do not report twice
//                replay: played again on the same visit
//                summary = { total, firstTry, stars, results, spelling: { results } }
//                (results entries carry the skill each answer practises)
//   waitForSave  block leaving while onFinish runs (daily plan, free choice)
//   allowReplay  offer "Play again" on the results screen
//   memoryKey    where to keep an unfinished lesson (lib/lessonMemory.js); none = not kept
//   rng          random source, for tests
export default function WordWork({ content, stats = {}, onExit, onFinish, waitForSave = false, allowReplay = true, rng = Math.random, memoryKey = null }) {
  const saved = useSavedLesson(memoryKey)
  const [fits] = useState(() => fingerprint(content))
  const activities = useMemo(() => playableActivities(content), [content])
  const [kept] = useState(() => (saved?.fits === fits ? restoreLesson(activities, saved.lesson) : null))
  const [orders, setOrders] = useState(() => kept?.orders || dealLesson(activities, stats, rng)) // what each activity asks
  const [round, setRound] = useState(0)
  const [screen, setScreen] = useState('intro') // intro | play | results
  const [index, setIndex] = useState(kept?.index || 0)
  const [part, setPart] = useState(kept?.part || null) // where he is inside the activity
  const [replaying, setReplaying] = useState(Boolean(kept && saved.replay))
  const [share, setShare] = useState(() => (kept?.part ? partShare(kept.part, orders[index].length) : 0)) // progress inside the current activity
  const [summary, setSummary] = useState(null)
  const [save, setSave] = useState({ status: 'idle', earned: null })
  const [tracker, setTracker] = useState(() => createTracker(kept?.results))

  useEffect(() => { window.scrollTo(0, 0) }, [screen, index])

  const allDone = index >= activities.length // only when he left on the very last answer
  const back = Boolean(kept) && (kept.index > 0 || Object.keys(kept.results).length > 0)
  useKeepLesson(memoryKey, () => {
    if (screen === 'intro') return undefined
    if (save.status === 'done') return null
    const moved = screen === 'results' ? activities.length : part?.done ? index + 1 : index
    return { fits, lesson: { orders, index: moved, part: part?.done ? null : part, results: tracker.results }, sent: screen === 'results', replay: replaying }
  })

  const finish = async (result, again = false) => {
    setSave({ status: 'saving', earned: null })
    try { setSave({ status: 'done', earned: await onFinish?.(result, { again, replay: replaying }) ?? null }) }
    catch { setSave({ status: 'error', earned: null }) }
  }

  const nextActivity = () => {
    setPart(null)
    if (index + 1 < activities.length) { feel('step'); setIndex(index + 1); setShare(0); return }
    toResults()
  }
  const toResults = (again = false) => {
    const result = tracker.summary()
    setSummary(result); setScreen('results')
    if (!again) feel('complete') // he heard it the first time
    confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 } })
    finish(result, again)
  }
  const startOver = () => { setIndex(0); setPart(null); setShare(0); setScreen('play') }

  const replay = () => {
    setTracker(createTracker()); setOrders(dealLesson(activities, stats, rng)); setPart(null); setReplaying(true)
    setSummary(null); setSave({ status: 'idle', earned: null })
    setIndex(0); setShare(0); setRound(r => r + 1); setScreen('play')
  }

  const pending = waitForSave && save.status === 'saving'
  const exitButton = <button type="button" disabled={pending} onClick={onExit} aria-label="Exit" className="shrink-0 bg-white/20 hover:bg-white/30 rounded-full w-12 h-12 text-xl font-bold">✕</button>

  if (screen === 'intro') return <div className={shell}>
    <div className="flex items-center px-4 py-3">{exitButton}</div>
    <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 pb-10 text-center">
      <p className="text-6xl" aria-hidden="true">🔤</p>
      <h1 className="text-4xl font-extrabold leading-tight">{content.title}</h1>
      {content.pattern && <p className="rounded-full bg-white/20 px-5 py-2 text-2xl font-bold" data-testid="pattern">{content.pattern}</p>}
      <ul className="flex flex-wrap justify-center gap-2 max-w-md">
        {activities.map((activity, i) => <li key={i} className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-lg font-semibold">
          <span aria-hidden="true">{ICONS[activity.kind]}</span>{NAMES[activity.kind]}
        </li>)}
      </ul>
      {activities.length === 0
        ? <p className="text-xl">This lesson has nothing to play yet.</p>
        : back ? <WelcomeBack what="part" at={index + 1} total={activities.length} finished={allDone} onKeep={() => (allDone ? toResults(saved.sent) : setScreen('play'))} onStartOver={startOver} />
        : <button type="button" onClick={() => setScreen('play')} data-testid="start" className="bg-yellow-300 text-orange-950 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg">Start</button>}
    </div>
  </div>

  if (screen === 'results') return <div className={shell}>
    <div className="flex items-center px-4 py-3">{exitButton}</div>
    <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center pb-10">
      <p className="text-6xl tracking-widest" aria-label={`${summary.stars} of 3 stars`} data-testid="stars">
        {[1, 2, 3].map(n => <span key={n} className={n <= summary.stars ? '' : 'opacity-30 grayscale'}>⭐</span>)}
      </p>
      <h1 className="text-4xl font-extrabold">{summary.stars === 3 ? 'Word wizard!' : 'Nice word work!'}</h1>
      {summary.total > 0 && <p className="text-2xl" data-testid="first-try">{summary.firstTry} of {summary.total} right the first time</p>}
      <MissedWords summary={summary} />
      <EarnedBanner earned={save.earned} error={save.status === 'error' ? 'Couldn’t save this step.' : null} className="text-yellow-200" />
      {pending && <p role="status">Saving your work…</p>}
      {save.status === 'error' && <button type="button" onClick={() => finish(summary)} className="bg-white text-orange-900 font-bold rounded-full px-6 py-2">Retry save</button>}
      <div className="flex flex-wrap justify-center gap-4">
        {allowReplay && <button type="button" disabled={pending} onClick={replay} className="bg-yellow-300 text-orange-950 text-xl font-extrabold rounded-full px-8 py-3 shadow-lg">Play again</button>}
        <button type="button" disabled={pending} onClick={onExit} className="bg-white/20 text-xl font-bold rounded-full px-8 py-3">Done</button>
      </div>
    </div>
  </div>

  const activity = activities[index]
  const View = VIEWS[activity.kind]
  const overall = (index + share) / activities.length
  return <div className={shell}>
    <div className="flex items-center gap-3 px-4 py-3">
      {exitButton}
      <div className="flex-1 h-4 bg-white/20 rounded-full overflow-hidden" role="progressbar" aria-label="Lesson progress" aria-valuenow={Math.round(overall * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-yellow-300 transition-all" style={{ width: `${overall * 100}%` }} />
      </div>
      <span className="text-lg font-bold tabular-nums" aria-label={`Part ${index + 1} of ${activities.length}`}>{ICONS[activity.kind]} {index + 1}/{activities.length}</span>
      <SoundToggle onDark />
    </div>
    <View key={`${round}-${index}`} activity={activity} order={orders[index]} part={part} onKeep={setPart} rng={rng}
      track={(key, word, correct) => tracker.record(`${index}:${activity.kind}:${key}`, { kind: activity.kind, word, correct, skill: wordWorkSkillFor(activity, word) })}
      onProgress={setShare} onDone={nextActivity} />
  </div>
}

// How much of an activity was done when he left it.
function partShare({ queue, placed, matched }, total) {
  const done = Array.isArray(queue) ? total - queue.length : (placed || matched)?.length || 0
  return Math.min(1, Math.max(0, done / total))
}

// Spelling words to practice offline: the ones missed today.
function MissedWords({ summary }) {
  const missed = Object.entries(summary.spelling?.results || {}).filter(([, r]) => !r.correct).map(([word]) => word)
  if (!missed.length) return null
  return <div className="rounded-2xl bg-white/15 px-5 py-3 max-w-md">
    <p className="text-lg font-bold">Words to practice on paper:</p>
    <p className="text-2xl font-extrabold tracking-wide" data-testid="practice-words">{missed.join(', ')}</p>
  </div>
}
