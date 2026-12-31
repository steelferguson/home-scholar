/* eslint-disable react-refresh/only-export-components -- dev-only entry point, HMR not needed */
import { useState, useMemo, useEffect, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import VisualLessonPlayer from './components/visual/VisualLessonPlayer'
import QuestionRound from './components/game/QuestionRound'
import MathSet from './components/math/MathSet'
import { statRows } from './lib/mathFacts'
import { DEFAULT_COIN_PER_CORRECT, DEFAULT_ARCADE_SECONDS } from './components/game/constants'
import './index.css'

const ArcadeGame = lazy(() => import('./components/game/ArcadeGame'))
const ItemGallery = lazy(() => import('./components/cog/ItemGallery'))
const ReadingPassage = lazy(() => import('./components/reading/ReadingPassage'))
const WritingPrompt = lazy(() => import('./components/writing/WritingPrompt'))
const ReviewPreview = lazy(() => import('./components/family/ReviewPreview'))
const SkillPractice = lazy(() => import('./components/skill/SkillPractice'))
const CheckpointPreview = lazy(() => import('./components/checkpoint/CheckpointPreview'))

// Skill practice can also open straight from the URL, for checking one skill:
// /preview.html?skill=time.read&level=3&seed=7&questions=5
const urlSeed = () => {
  const seed = new URLSearchParams(window.location.search).get('seed')
  return seed === null ? undefined : Number(seed)
}
function skillFromUrl() {
  const q = new URLSearchParams(window.location.search)
  if (!q.get('skill')) return null
  const content = { type: 'skill_practice', title: q.get('title') || q.get('skill'), skills: q.get('skill').split(','), level: Number(q.get('level') || 1), questions: Number(q.get('questions') || 10) }
  return { key: `url/${q}`, course: 'url', file: 'url', content }
}
const CogPractice = lazy(() => import('./components/cog/CogPractice'))
const HandwritingLesson = lazy(() => import('./components/handwriting/HandwritingLesson'))
const TypingPractice = lazy(() => import('./components/typing/TypingPractice'))
const WordWork = lazy(() => import('./components/words/WordWork'))

// Dev-only harness: preview local content JSONs (content/**) through the real
// lesson components without Supabase or uploads. Run `npm run dev` and open
// http://localhost:5173/preview.html
const modules = import.meta.glob('../public/content/*/*.json', { eager: true })

const LESSONS = Object.entries(modules).map(([path, mod]) => {
  const [, course, file] = path.match(/content\/([^/]+)\/([^/]+)\.json$/)
  return { key: `${course}/${file}`, course, file, content: mod.default }
}).sort((a, b) => a.key.localeCompare(b.key))

function contentUrlFor(content) {
  return URL.createObjectURL(new Blob([JSON.stringify(content)], { type: 'application/json' }))
}

// Any lesson opens straight from the URL too: /preview.html?lesson=math-ideas/lesson_01
const lessonFromUrl = () => LESSONS.find(l => l.key === new URLSearchParams(window.location.search).get('lesson')) || null

// Math sets keep per-fact stats in memory here (fast days count per real day).
function useMemoryFactStats() {
  const [stats, setStats] = useState({})
  const record = async summary => {
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Chicago' })
    setStats(old => ({ ...old, ...Object.fromEntries(statRows(summary, old, { day }).map(row => [row.card_key, row])) }))
  }
  return { ready: true, stats, record }
}

function Preview() {
  const mathStats = useMemoryFactStats()
  const [selected, setSelected] = useState(() => skillFromUrl() || lessonFromUrl())
  const [gallery, setGallery] = useState(false)
  const [review, setReview] = useState(false)
  const [arcade, setArcade] = useState(false)
  const [roundResult, setRoundResult] = useState(null)

  // One stable blob URL per selected lesson, revoked when it changes
  const contentUrl = useMemo(
    () => (selected ? contentUrlFor(selected.content) : null),
    [selected],
  )
  useEffect(() => () => { if (contentUrl) URL.revokeObjectURL(contentUrl) }, [contentUrl])

  if (gallery) {
    return (
      <Suspense fallback={<div className="p-8 text-gray-400">Loading gallery...</div>}>
        <ItemGallery onBack={() => setGallery(false)} />
      </Suspense>
    )
  }

  if (review) {
    return (
      <Suspense fallback={<div className="p-8 text-gray-400">Loading review queue...</div>}>
        <ReviewPreview onBack={() => setReview(false)} />
      </Suspense>
    )
  }

  if (!selected) {
    return (
      <div className="min-h-screen bg-gray-50 p-8">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Content Preview</h1>
        <p className="text-sm text-gray-500 mb-6">Local files under <code>content/</code>, rendered with the real lesson components.</p>
        <button
          onClick={() => setGallery(true)}
          className="mb-6 block w-full max-w-lg rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-left font-medium text-blue-800 hover:border-blue-400"
        >
          CogAT item gallery
          <span className="ml-2 text-xs font-normal text-blue-500">generated items, by subtest and level</span>
        </button>
        <button
          onClick={() => setReview(true)}
          className="mb-6 block w-full max-w-lg rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-left font-medium text-amber-900 hover:border-amber-400"
        >
          Parent review queue
          <span className="ml-2 text-xs font-normal text-amber-600">mock data, no Supabase</span>
        </button>
        <div className="grid gap-2 max-w-lg">
          {LESSONS.map(l => (
            <button
              key={l.key}
              onClick={() => { setSelected(l); setArcade(false); setRoundResult(null) }}
              className="text-left bg-white border border-gray-200 rounded-lg px-4 py-3 hover:border-blue-400"
            >
              <span className="text-xs text-gray-400 mr-2">{l.course}</span>
              <span className="font-medium">{l.content.title || l.file}</span>
              <span className="ml-2 text-xs text-gray-400">({l.content.type})</span>
            </button>
          ))}
          {LESSONS.length === 0 && <p className="text-gray-400">No content files found.</p>}
        </div>
      </div>
    )
  }

  const back = (
    <button onClick={() => { setSelected(null); setArcade(false); setRoundResult(null) }} className="text-sm text-blue-600 hover:underline">
      &larr; All lessons
    </button>
  )

  if (selected.content.type === 'math_practice') {
    return (
      <MathSet
        key={selected.key}
        lesson={{ id: selected.key, title: selected.content.title || selected.file, content_url: contentUrl }}
        stats={mathStats}
        finishRound={async () => null}
        onExit={() => setSelected(null)}
        onComplete={async () => {}}
      />
    )
  }

  if (selected.content.type === 'quiz_game') {
    if (arcade) {
      return (
        <Suspense fallback={<div className="min-h-screen bg-indigo-950 flex items-center justify-center text-white text-2xl">Loading arcade...</div>}>
          <ArcadeGame words={selected.content.words || []} seconds={selected.content.arcade_seconds ?? DEFAULT_ARCADE_SECONDS} onEnd={() => setArcade(false)} />
        </Suspense>
      )
    }
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-400 to-indigo-600">
        <div className="p-4 flex items-center justify-between">
          <span className="bg-white/80 rounded px-2 py-1 text-sm">{back}</span>
          <button onClick={() => setArcade(true)} className="bg-yellow-400 text-yellow-900 font-bold rounded-full px-4 py-1.5 text-sm">
            🕹 Preview arcade
          </button>
        </div>
        {roundResult ? (
          <div className="text-center text-white pt-16">
            <p className="text-4xl font-black mb-2">Round done!</p>
            <p className="text-2xl">{roundResult.correct}/{roundResult.total}, +{roundResult.coins} 💎</p>
          </div>
        ) : (
          <QuestionRound
            questions={selected.content.questions}
            coinPerCorrect={selected.content.coin_per_correct ?? DEFAULT_COIN_PER_CORRECT}
            lang={selected.content.lang}
            onRoundEnd={(correct, total, coins) => setRoundResult({ correct, total, coins })}
          />
        )}
      </div>
    )
  }

  // Reading passages: the real component; finishing saves nothing and pays nothing.
  if (selected.content.type === 'reading_passage') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-purple-700 flex items-center justify-center text-white text-2xl">Loading...</div>}>
        <ReadingPassage key={selected.key} content={selected.content} onExit={() => setSelected(null)} onFinish={async () => null} />
      </Suspense>
    )
  }

  // Writing prompts: the real component; finishing saves nothing and pays nothing.
  if (selected.content.type === 'writing_prompt') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-rose-600 flex items-center justify-center text-white text-2xl">Loading...</div>}>
        <WritingPrompt key={selected.key} content={selected.content} onExit={() => setSelected(null)} onFinish={async record => { window.__lastWritingRecord = record; return null }} />
      </Suspense>
    )
  }

  // Skill practice: the real player; finishing saves nothing and pays nothing.
  // `?seed=N` on the URL (or a URL-opened skill) fixes the problems.
  if (selected.content.type === 'skill_practice') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-teal-600 flex items-center justify-center text-white text-2xl">Loading...</div>}>
        <SkillPractice key={selected.key} content={selected.content} seedBase={urlSeed()} onExit={() => setSelected(null)} onFinish={async () => null} />
      </Suspense>
    )
  }

  // Mind Quest sets: the real player at level 1 (no stored levels); finishing saves nothing and pays nothing.
  if (selected.content.type === 'cog_practice') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-indigo-700 flex items-center justify-center text-white text-2xl">Loading...</div>}>
        <CogPractice key={selected.key} content={selected.content} onExit={() => setSelected(null)} onFinish={async summary => { window.__lastCogSummary = summary; return null }} />
      </Suspense>
    )
  }

  if (selected.content.type === 'handwriting') {
    return <Suspense fallback={<p>Loading…</p>}>
      <HandwritingLesson key={selected.key} lesson={{ content_url: contentUrl }} onExit={() => setSelected(null)} />
    </Suspense>
  }

  // Typing practice: the real player; finishing saves nothing and pays nothing.
  if (selected.content.type === 'typing_practice') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-slate-800 flex items-center justify-center text-white text-2xl">Loading...</div>}>
        <TypingPractice key={selected.key} content={selected.content} onExit={() => setSelected(null)} onFinish={async summary => { window.__lastTypingSummary = summary; return null }} />
      </Suspense>
    )
  }

  // Word work: the real player; no spelling stats, finishing saves and pays nothing.
  if (selected.content.type === 'word_work') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-orange-500 flex items-center justify-center text-white text-2xl">Loading...</div>}>
        <WordWork key={selected.key} content={selected.content} onExit={() => setSelected(null)} onFinish={async () => null} />
      </Suspense>
    )
  }

  // Check-ups: the real player with runs kept in memory; finishing opens the
  // parent results for the runs taken. `?seed=N` fixes the problems.
  if (selected.content.type === 'checkpoint') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-indigo-600 flex items-center justify-center text-white text-2xl">Loading...</div>}>
        <CheckpointPreview key={selected.key} entry={selected} title={selected.content.title} seed={urlSeed()} onExit={() => setSelected(null)} />
      </Suspense>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-6 py-6">
        {back}
        <h2 className="text-2xl font-bold text-gray-900 mt-2 mb-6">{selected.content.title}</h2>
        <VisualLessonPlayer
          key={selected.key}
          lesson={{ content_url: contentUrl }}
          savedStep={0}
          isCompleted={false}
          onSaveStep={() => {}}
          onMarkComplete={() => (selected.content.theme === 'kid' ? console.info('Lesson complete') : alert('Lesson complete!'))}
          onExit={() => setSelected(null)}
        />
      </div>
    </div>
  )
}

createRoot(document.getElementById('root')).render(<Preview />)
