import { speakEnglish } from '../../lib/speech'

// Shared pieces for the word work activities.

// The instruction line. Tap 🔊 to hear it (instructions are not the skill).
export function Prompt({ text, counter }) {
  return <div className="flex items-center gap-3">
    <button type="button" onClick={() => speakEnglish(text)} aria-label="Hear the directions"
      className="shrink-0 w-12 h-12 rounded-full bg-white/25 hover:bg-white/35 text-2xl">🔊</button>
    <h1 className="flex-1 text-xl sm:text-2xl font-extrabold leading-snug drop-shadow-sm">{text}</h1>
    {counter && <span className="shrink-0 text-base font-bold opacity-90 tabular-nums">{counter}</span>}
  </div>
}

// Pinned to the bottom of the screen: green for right, warm white for "not
// quite". Never red-alarm; a miss just shows the answer.
export function FeedbackBar({ tone, title, children, actionLabel, onAction }) {
  const good = tone === 'good'
  return <div className="fixed bottom-0 inset-x-0 z-20 px-3 pb-3 pt-2 flex justify-center pointer-events-none">
    <div role="status" data-testid={good ? 'feedback-good' : 'feedback-oops'}
      className={`pointer-events-auto w-full max-w-2xl rounded-3xl p-4 sm:p-5 shadow-2xl flex flex-col sm:flex-row sm:items-center gap-3 ${good ? 'bg-green-100 text-green-950' : 'bg-amber-50 text-stone-900'}`}>
      <div className="flex-1 min-w-0">
        <p className={`text-2xl font-extrabold ${good ? 'text-green-800' : 'text-orange-800'}`}>{title}</p>
        {children && <div className="text-lg mt-1">{children}</div>}
      </div>
      {onAction && <button type="button" onClick={onAction} autoFocus data-testid="next"
        className={`shrink-0 text-2xl font-extrabold rounded-full px-10 py-3 shadow-lg ${good ? 'bg-green-700 text-white' : 'bg-orange-700 text-white'}`}>{actionLabel || 'Next'}</button>}
    </div>
  </div>
}

// Big answer buttons. `missed` index is shown crossed, `right` index green.
export function Choices({ choices, right = null, missed = null, locked, onPick }) {
  return <div className="grid gap-3">
    {choices.map((choice, i) => {
      const isRight = right === i
      const isMissed = missed === i
      return <button key={i} type="button" disabled={locked} onClick={() => onPick(i)} data-choice={i}
        className={`text-left rounded-2xl px-5 py-4 text-xl sm:text-2xl font-bold shadow-md transition ${
          isRight ? 'bg-green-300 text-green-950 ring-4 ring-green-100 animate-pop' :
          isMissed ? 'bg-stone-200 text-stone-500 line-through animate-shake' :
          'bg-white text-stone-900 hover:bg-yellow-50 active:scale-[0.98]'} disabled:cursor-default disabled:opacity-100!`}>{choice}</button>
    })}
  </div>
}
