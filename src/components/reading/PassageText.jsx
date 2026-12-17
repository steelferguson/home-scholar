import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { sentenceMap, glossarySegments } from '../../lib/reading'
import { speakEnglish } from '../../lib/speech'

// The passage, paragraph by paragraph. Two modes:
// - read: glossary words are underlined; a tap says that one word and shows
//   its meaning. Nothing else speaks (he does the reading).
// - select: every sentence is a button (find_evidence questions).
// highlight: a paragraph id to mark in yellow (after a miss);
// reveal: a sentence id to mark in green (the answer, after a second miss).
export default function PassageText({ passage, glossary, mode = 'read', highlight, reveal, selected, wrong, onSelect, scrollToHighlight }) {
  const map = useMemo(() => sentenceMap(passage), [passage])
  const [popover, setPopover] = useState(null) // { word, meaning, rect }
  const highlightRef = useRef(null)

  useEffect(() => {
    if (scrollToHighlight && highlightRef.current) highlightRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [scrollToHighlight, highlight, reveal])

  const closePopover = useCallback(() => setPopover(null), [])
  const tapWord = (word, event) => {
    speakEnglish(word)
    setPopover({ word, meaning: glossary[word], rect: event.currentTarget.getBoundingClientRect() })
  }

  return (
    <div className={`space-y-5 text-xl sm:text-2xl text-stone-900 ${mode === 'select' ? 'leading-loose' : 'leading-relaxed sm:leading-loose'}`}>
      {map.map(paragraph => {
        const lit = highlight === paragraph.id
        const holdsReveal = reveal && reveal.startsWith(`${paragraph.id}.`)
        return (
          <p key={paragraph.id} data-paragraph={paragraph.id}
            ref={lit || holdsReveal ? highlightRef : undefined}
            className={`rounded-xl transition-colors whitespace-pre-line ${lit ? 'bg-yellow-200 ring-4 ring-yellow-300 -mx-2 px-2' : ''}`}>
            {paragraph.sentences.map((sentence, i) => {
              const space = i === paragraph.sentences.length - 1 ? '' : sentence.breakAfter ? '\n' : ' '
              if (mode === 'select') {
                const isSelected = selected === sentence.id
                const isWrong = wrong?.includes(sentence.id)
                const isReveal = reveal === sentence.id
                // A span, not a button: a button cannot wrap mid-line, so
                // every sentence would start on its own line.
                return <span key={sentence.id}>
                  <span role="button" tabIndex={0} aria-pressed={isSelected} data-sentence={sentence.id}
                    onClick={() => onSelect?.(sentence.id)}
                    onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect?.(sentence.id) } }}
                    className={`cursor-pointer rounded-md py-0.5 box-decoration-clone transition-colors ${
                      isReveal ? 'bg-green-300 ring-2 ring-green-500' :
                      isSelected ? 'bg-sky-200 ring-2 ring-sky-500' :
                      isWrong ? 'bg-stone-200 text-stone-500 line-through decoration-stone-400' :
                      'hover:bg-sky-100 active:bg-sky-100'}`}>
                    {sentence.text}
                  </span>{space}
                </span>
              }
              const isReveal = reveal === sentence.id
              return <span key={sentence.id} data-sentence={sentence.id}
                className={isReveal ? 'bg-green-200 rounded-md box-decoration-clone px-0.5' : undefined}>
                {glossarySegments(sentence.text, glossary).map((segment, j) => segment.word
                  ? <button key={j} type="button" onClick={event => tapWord(segment.word, event)}
                      className="inline underline decoration-violet-500 decoration-[3px] underline-offset-4 text-violet-900 font-semibold rounded hover:bg-violet-100 active:bg-violet-100"
                      aria-label={`${segment.text}: hear it and see what it means`}>{segment.text}</button>
                  : <span key={j}>{segment.text}</span>)}
                {space}
              </span>
            })}
          </p>
        )
      })}
      {popover && <WordPopover {...popover} onClose={closePopover} />}
    </div>
  )
}

const POPOVER_WIDTH = 288

// A small card under (or above) the tapped word. Tapping anywhere closes it.
function WordPopover({ word, meaning, rect, onClose }) {
  // It is placed from where the word was; once the page moves, put it away.
  useEffect(() => {
    window.addEventListener('scroll', onClose, true)
    window.addEventListener('resize', onClose)
    return () => { window.removeEventListener('scroll', onClose, true); window.removeEventListener('resize', onClose) }
  }, [onClose])
  const width = Math.min(POPOVER_WIDTH, window.innerWidth - 16)
  const left = Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8))
  const below = rect.bottom + 150 < window.innerHeight
  const style = below ? { top: rect.bottom + 8, left, width } : { bottom: window.innerHeight - rect.top + 8, left, width }
  return <>
    <div className="fixed inset-0 z-40" onClick={onClose} aria-hidden="true" />
    <div role="dialog" aria-label={`What ${word} means`} style={style}
      className="fixed z-50 rounded-2xl bg-white shadow-2xl ring-2 ring-violet-300 p-4 text-left animate-bounce-in">
      <div className="flex items-center justify-between gap-2 mb-1">
        <button type="button" onClick={() => speakEnglish(word)} className="flex items-center gap-2 text-2xl font-extrabold text-violet-900">
          <span aria-hidden="true">🔊</span>{word}
        </button>
        <button type="button" onClick={onClose} aria-label="Close" className="w-10 h-10 rounded-full bg-violet-100 text-violet-900 font-bold text-lg">✕</button>
      </div>
      <p className="text-lg leading-snug text-stone-800">{meaning}</p>
    </div>
  </>
}
