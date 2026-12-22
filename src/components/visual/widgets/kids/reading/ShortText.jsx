// The short text a reading widget shows, as a "page" of sentences. When
// onTap is given every sentence is tappable (it wraps mid-line like normal
// text). marks: { [index]: 'found' | 'clue' | 'wrong' | 'reveal' }.
// The child reads the text himself. Only the lesson's glossary words speak: in
// the text when sentences are not tappable, else as a row of buttons under it.
import { GlossaryText, WordRow } from '../../../../kid/HearWord'

const LOOK = {
  found: 'bg-emerald-200 ring-2 ring-emerald-500',
  clue: 'bg-amber-200 ring-2 ring-amber-500',
  wrong: 'bg-slate-200 text-slate-500',
  reveal: 'bg-yellow-100 ring-4 ring-yellow-400 animate-pulse',
}

export default function ShortText({ title, sentences = [], onTap, marks = {}, shake }) {
  return <div className="w-full rounded-2xl border-4 border-amber-100 bg-amber-50/60 px-4 py-3 text-left" data-testid="short-text">
    {title && <p className="mb-1 text-lg font-black text-slate-800">{title}</p>}
    <p className="text-xl leading-loose text-slate-900 sm:text-2xl">
      {sentences.map((s, i) => {
        const look = LOOK[marks[i]] || ''
        const space = i < sentences.length - 1 ? ' ' : ''
        if (!onTap) return <span key={i} className={`rounded-md box-decoration-clone ${look}`}><GlossaryText text={s} />{space}</span>
        return <span key={i}>
          <span role="button" tabIndex={0} data-sentence={i} aria-pressed={marks[i] === 'found' || marks[i] === 'clue'}
            onClick={() => onTap(i)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(i) } }}
            style={{ touchAction: 'manipulation' }}
            className={`cursor-pointer rounded-md py-0.5 box-decoration-clone transition-colors ${look || 'hover:bg-sky-100 active:bg-sky-100'} ${marks[i] === 'wrong' && shake ? 'animate-shake inline-block' : ''}`}>
            {s}
          </span>{space}
        </span>
      })}
    </p>
    {onTap && <div className="mt-2 empty:hidden"><WordRow text={sentences.join(' ')} /></div>}
  </div>
}

export function Prompt({ children, tone = 'ask' }) {
  const look = tone === 'ask' ? 'bg-sky-50 border-sky-300 text-sky-950' : 'bg-violet-50 border-violet-300 text-violet-950'
  return <p className={`w-full rounded-2xl border-4 px-4 py-2 text-center text-xl font-extrabold leading-snug sm:text-2xl ${look}`}>{children}</p>
}

export function Feedback({ tone, children }) {
  const look = tone === 'good' ? 'text-emerald-700' : tone === 'oops' ? 'text-amber-700' : 'text-slate-600'
  return <p aria-live="polite" className={`min-h-7 text-center text-lg font-bold leading-snug ${look}`}>{children}</p>
}
