import { useEffect, useRef } from 'react'
import PassageText from './PassageText'
import { huntMessage, huntOver, huntParagraph, huntPrompt } from '../../lib/readingCoach'

const pill = 'rounded-full px-6 py-3 text-lg font-extrabold'

// The hunt (rules in lib/readingCoach.js): the whole text opens and he taps
// the sentence that proves the answer. One tap is one try. The question stays
// in sight, and the answer is never shown here.
//   nudge     what to say about his first answer
//   question  the question object; ask: its words
export function HuntDialog({ content, glossary, question, ask, nudge, hunt, onTap, onHelp, onDone }) {
  const heading = useRef(null)
  const over = huntOver(hunt)
  const message = huntMessage(hunt, question)
  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = before }
  }, [])
  return <div className="fixed inset-0 z-30 flex justify-center bg-purple-900/70" role="dialog" aria-modal="true" aria-labelledby="hunt-title" data-testid="coach-hunt" data-stage={hunt.stage}>
    <div className="flex h-full w-full max-w-2xl flex-col overflow-hidden bg-amber-50 text-stone-900 shadow-2xl sm:my-4 sm:h-auto sm:rounded-3xl">
      <div className="border-b border-amber-200 bg-white px-5 py-3">
        <p className="text-lg font-bold text-purple-900" data-testid="coach-nudge">{nudge}</p>
        <p className="mt-1 text-base text-stone-700"><span className="font-bold">The question:</span> {ask}</p>
        <h2 id="hunt-title" ref={heading} tabIndex={-1} className="mt-1 text-xl font-extrabold text-stone-900 outline-none">{huntPrompt(question)}</h2>
      </div>
      <div className="flex-1 overflow-y-auto p-5 sm:p-8">
        <PassageText passage={content.passage} glossary={glossary} mode="select" wrong={hunt.wrong} highlight={huntParagraph(hunt, question)} reveal={hunt.pin}
          onSelect={onTap} scrollToHighlight={hunt.stage !== 'hunt'} />
      </div>
      <div className="flex min-h-20 flex-wrap items-center justify-center gap-3 border-t border-amber-200 bg-white px-4 py-3">
        <p role="status" className={`text-lg font-bold ${over ? 'text-green-800' : 'text-purple-900'}`}>{message}</p>
        {over
          ? <button type="button" autoFocus onClick={onDone} className={`${pill} bg-purple-700 text-white`}>Back to the question</button>
          : <button type="button" onClick={onHelp} className={`${pill} bg-violet-100 text-violet-900`}>I need help</button>}
      </div>
    </div>
  </div>
}

// The sentence he brought back, kept above the choices.
export function PinnedSentence({ label, text }) {
  if (!text) return null
  return <blockquote data-testid="coach-pin" className="rounded-xl border-l-8 border-green-400 bg-green-100 px-4 py-3 text-lg leading-relaxed text-stone-900 whitespace-pre-line">
    <span className="mb-1 block text-base font-bold text-green-900">📌 {label}</span>{text}
  </blockquote>
}

// "The story says (clue). So you can tell (answer)."
export function ThinkingStep({ step }) {
  return <div className="w-full rounded-xl bg-white px-4 py-3 text-left text-lg text-stone-900" data-testid="thinking-step">
    <p><span className="font-bold text-purple-900">{step.says}</span> {step.clue}</p>
    <p className="mt-1"><span className="font-bold text-purple-900">{step.so}</span> <span className="font-bold text-green-800">{step.answer}</span></p>
  </div>
}
