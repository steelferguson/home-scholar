import { useEffect } from 'react'
import { sentenceText } from '../../lib/reading'

// Pieces for chapter stories (content.series and content.recap): the chapter
// label, "The story so far", and whether last time's prediction came true.

export function ChapterLabel({ series, className = '' }) {
  if (!series?.chapter) return null
  return <p className={`text-lg font-bold ${className}`} data-testid="chapter-label">{series.title}, Chapter {series.chapter} of {series.of}</p>
}

function RecapText({ recap }) {
  return <div className="space-y-4 text-xl leading-relaxed text-stone-900 sm:text-2xl" data-testid="recap-text">
    {(recap?.text || []).map((paragraph, i) => <p key={i}>{paragraph}</p>)}
  </div>
}

// The screen between "Before you read" and the chapter.
export function StorySoFar({ content, exitButton, shell, onDone }) {
  const { recap, series } = content
  return <div className={shell} data-testid="story-so-far">
    <div className="flex items-center gap-3 px-4 py-3">{exitButton}<ChapterLabel series={series} className="opacity-90" /></div>
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 px-4 pb-10">
      <article className="rounded-3xl bg-amber-50 p-6 shadow-2xl sm:p-8">
        <h1 className="mb-4 text-3xl font-extrabold text-purple-900">The story so far</h1>
        <RecapText recap={recap} />
        {recap.prediction && <p className="mt-5 rounded-xl bg-violet-100 px-4 py-3 text-lg font-bold text-violet-900" data-testid="recap-prediction">🔮 {recap.prediction} Will it come true? Read to find out.</p>}
      </article>
      <div className="text-center"><button type="button" onClick={onDone} className="min-h-14 rounded-full bg-yellow-300 px-10 py-4 text-2xl font-extrabold text-purple-950 shadow-lg">Read Chapter {series?.chapter}</button></div>
    </main>
  </div>
}

// The same recap over a "Before you read" question, after his first answer.
export function RecapDialog({ content, onClose }) {
  useEffect(() => {
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = before }
  }, [])
  return <div className="fixed inset-0 z-30 flex items-center justify-center bg-purple-900/70 p-3" role="dialog" aria-modal="true" aria-label="The story so far" data-testid="recap-dialog">
    <div className="flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-amber-50 shadow-2xl">
      <p className="border-b border-amber-200 bg-white px-5 py-4 text-xl font-extrabold text-purple-900">The story so far</p>
      <div className="flex-1 overflow-y-auto p-6"><RecapText recap={content.recap} /></div>
      <div className="border-t border-amber-200 bg-white p-3 text-center"><button type="button" autoFocus onClick={onClose} className="rounded-full bg-purple-700 px-6 py-3 text-lg font-extrabold text-white">Back to the question</button></div>
    </div>
  </div>
}

// Shown once, with the first question after the chapter.
export function PredictionCheck({ content }) {
  const proof = sentenceText(content.passage, content.recap?.came_true)
  if (!proof || !content.recap.prediction) return null
  return <div className="rounded-2xl bg-white/15 px-4 py-3 text-lg" data-testid="prediction-check">
    <p className="font-extrabold">🔮 {content.recap.prediction} It came true!</p>
    <p className="mt-1">The story says: {proof}</p>
  </div>
}
