import { useEffect, useMemo, useRef } from 'react'
import { sentenceMap } from '../../lib/reading'
import { GlossaryText, WordRow } from '../kid/HearWord'

// The passage, paragraph by paragraph. Two modes:
// - read: glossary words are underlined; a tap says that one word and shows
//   its meaning. Nothing else speaks (he does the reading).
// - select: every sentence is a button (find_evidence questions); the glossary
//   words are a row of buttons on top, so hearing one never picks a sentence.
// highlight: a paragraph id to mark in yellow (after a miss);
// reveal: a sentence id to mark in green (the answer, after a second miss).
export default function PassageText({ passage, glossary, mode = 'read', highlight, reveal, selected, wrong, onSelect, scrollToHighlight }) {
  const map = useMemo(() => sentenceMap(passage), [passage])
  const highlightRef = useRef(null)

  useEffect(() => {
    if (scrollToHighlight && highlightRef.current) highlightRef.current.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [scrollToHighlight, highlight, reveal])

  return (
    <div className={`space-y-5 text-xl sm:text-2xl text-stone-900 ${mode === 'select' ? 'leading-loose' : 'leading-relaxed sm:leading-loose'}`}>
      {mode === 'select' && <WordRow text={passage.map(p => p.text).join(' ')} glossary={glossary} />}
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
                <GlossaryText text={sentence.text} glossary={glossary} />
                {space}
              </span>
            })}
          </p>
        )
      })}
    </div>
  )
}
