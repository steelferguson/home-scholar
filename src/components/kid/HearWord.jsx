import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { glossarySegments } from '../../lib/reading'
import { glossaryWordsIn } from '../../lib/hardWords'
import { prepareWords, speakWord } from '../../lib/speech'
import { useHearWords } from './hearWords'

// One word he can tap to hear, with what it means in a small card. Nothing
// else on the page speaks: he does the reading.
//   word      the glossary entry; children: the text as written (or the word)
//   meaning   shown in the card; left out for a word inside a question, where
//             the meaning could give the answer away
//   look      'inline' (underlined in the text) | 'question' (as bold as the
//             question around it) | 'light' (on a dark background) | 'chip' (a button of its own, for texts where a
//             tap on the sentence already means something)
const LOOKS = {
  inline: 'inline underline decoration-violet-500 decoration-[3px] underline-offset-4 text-violet-900 font-semibold rounded hover:bg-violet-100 active:bg-violet-100',
  question: 'inline underline decoration-violet-500 decoration-[3px] underline-offset-4 text-violet-900 rounded hover:bg-violet-100 active:bg-violet-100',
  light: 'inline underline decoration-yellow-300 decoration-[3px] underline-offset-4 rounded hover:bg-white/20 active:bg-white/20',
  chip: 'inline-flex min-h-12 items-center gap-2 rounded-full bg-violet-100 px-4 text-lg font-bold text-violet-900 ring-2 ring-violet-300 active:bg-violet-200',
}

export default function HearWord({ word, meaning, children, look = 'inline' }) {
  const { glossary, onHear } = useHearWords()
  const button = useRef(null)
  const [open, setOpen] = useState(null) // { rect } while the card shows
  const [silent, setSilent] = useState(false) // no sound came out
  const text = children || word

  useEffect(() => { prepareWords() }, [])

  const speak = slow => {
    speakWord(word, { slow }).then(result => {
      if (result.reason !== 'replaced') setSilent(!result.ok)
    })
  }
  const tap = event => {
    event.stopPropagation()
    speak(false)
    // A word can wrap onto a second line: place the card by the tapped line.
    const lines = [...button.current.getClientRects()]
    const line = lines.find(r => event.clientY >= r.top && event.clientY <= r.bottom) || lines[0] || button.current.getBoundingClientRect()
    setOpen({ rect: line })
    onHear?.(word, meaning || glossary?.[word] || null)
  }
  const close = useCallback(() => {
    setOpen(null)
    button.current?.focus({ preventScroll: true })
  }, [])
  // Tapping outside closes the card. Tapping the same word again (it is
  // under the backdrop) says it slowly instead.
  const tapOutside = event => {
    event.stopPropagation()
    const again = [...button.current.getClientRects()].some(r => event.clientX >= r.left - 6 && event.clientX <= r.right + 6 && event.clientY >= r.top - 6 && event.clientY <= r.bottom + 6)
    if (again) speak(true)
    else close()
  }

  return <>
    <button ref={button} type="button" data-hear-word={word} onClick={tap} aria-haspopup="dialog" aria-expanded={Boolean(open)}
      aria-label={`${typeof text === 'string' ? text : word}: hear it${meaning ? ' and see what it means' : ''}`}
      // The tall touch area is painted by padding that an equal negative
      // margin takes back, so the line of text keeps its height.
      style={{ touchAction: 'manipulation', ...(look === 'chip' ? null : { padding: '10px 3px', margin: '-10px -3px' }) }}
      className={LOOKS[look] || LOOKS.inline}>{look === 'chip' && <span aria-hidden="true">🔊</span>}{text}</button>
    {open && <WordCard anchor={button} word={word} meaning={meaning} rect={open.rect} silent={silent} onSpeak={speak} onOutside={tapOutside} onClose={close} />}
  </>
}

// Plain text with its glossary words tappable. withMeaning={false}: sound only.
export function GlossaryText({ text, glossary, look, withMeaning = true }) {
  const shared = useHearWords()
  const words = glossary || shared.glossary
  return glossarySegments(text, words).map((segment, i) => segment.word
    ? <HearWord key={i} word={segment.word} meaning={withMeaning ? words[segment.word] : undefined} look={look}>{segment.text}</HearWord>
    : <span key={i}>{segment.text}</span>)
}

// For a text where tapping a sentence picks it: the hard words as a row of
// buttons beside the text, so hearing a word never picks a sentence.
export function WordRow({ text, glossary }) {
  const shared = useHearWords()
  const words = glossary || shared.glossary
  const found = glossaryWordsIn(text, words)
  if (!found.length) return null
  return <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Words you can hear" data-testid="word-row">
    <span className="text-base font-bold text-stone-600">Hear a word:</span>
    {found.map(word => <HearWord key={word} word={word} meaning={words[word]} look="chip" />)}
  </div>
}

const CARD_WIDTH = 330
const GAP = 10

// The card sits under the tapped line, or above it when there is no room, and
// never on it.
function WordCard({ anchor, word, meaning, rect, silent, onSpeak, onOutside, onClose }) {
  const card = useRef(null)
  const first = useRef(null)
  const [help, setHelp] = useState(null) // { parts, say } from lib/respell.js
  const [style, setStyle] = useState({ opacity: 0, top: 0, left: 0 })

  useLayoutEffect(() => {
    const height = card.current.offsetHeight
    const width = Math.min(CARD_WIDTH, window.innerWidth - 16)
    const left = Math.max(8, Math.min(rect.left + rect.width / 2 - width / 2, window.innerWidth - width - 8))
    const roomBelow = window.innerHeight - rect.bottom - GAP - 8
    const roomAbove = rect.top - GAP - 8
    const below = height <= roomBelow || roomBelow >= roomAbove
    setStyle(below
      ? { top: rect.bottom + GAP, left, width, maxHeight: roomBelow }
      : { bottom: window.innerHeight - rect.top + GAP, left, width, maxHeight: roomAbove })
  }, [rect, silent, help])

  useEffect(() => { first.current?.focus({ preventScroll: true }) }, [])
  // It is placed from where the word was; once the word moves away, put it
  // away too. A few pixels do not count: a tap that stops a gliding page would
  // otherwise close the card it just opened.
  useEffect(() => {
    const start = anchor.current?.getBoundingClientRect().top ?? 0
    const scrolled = () => { if (Math.abs((anchor.current?.getBoundingClientRect().top ?? 0) - start) > 16) onClose() }
    window.addEventListener('scroll', scrolled, true)
    window.addEventListener('resize', onClose)
    return () => { window.removeEventListener('scroll', scrolled, true); window.removeEventListener('resize', onClose) }
  }, [onClose, anchor])
  useEffect(() => {
    if (!silent) return
    let stale = false
    import('../../lib/respell').then(m => { if (!stale) setHelp(m.respell(word)) }, () => {})
    return () => { stale = true }
  }, [silent, word])

  const onKeyDown = event => {
    event.stopPropagation()
    if (event.key === 'Escape') { onClose(); return }
    if (event.key !== 'Tab') return
    const buttons = [...card.current.querySelectorAll('button')]
    const at = buttons.indexOf(document.activeElement)
    event.preventDefault()
    buttons[(at + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus()
  }
  const control = 'flex min-h-12 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-2 text-lg font-bold active:translate-y-0.5'

  // React events bubble through a portal to the sentence or step the word is
  // in, so clicks stop here.
  return createPortal(<div onClick={event => event.stopPropagation()}>
    <div className="fixed inset-0 z-[70]" onClick={onOutside} aria-hidden="true" data-testid="word-backdrop" />
    <div ref={card} role="dialog" aria-label={meaning ? `What ${word} means` : `Hear ${word}`} style={style} onKeyDown={onKeyDown} data-testid="word-card"
      className="fixed z-[71] overflow-y-auto rounded-2xl bg-white p-4 text-left text-stone-900 shadow-2xl ring-2 ring-violet-300 animate-bounce-in">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-2xl font-extrabold text-violet-900 break-words min-w-0">{word}</p>
        <button type="button" onClick={onClose} aria-label="Close" className="h-12 w-12 shrink-0 rounded-full bg-violet-100 text-lg font-bold text-violet-900">✕</button>
      </div>
      {meaning && <p className="text-lg leading-snug text-stone-800">{meaning}</p>}
      {silent && <div role="status" data-testid="word-parts" className="mt-2 rounded-xl bg-amber-50 px-3 py-2">
        {help
          ? <><p className="text-base font-semibold text-amber-900">No sound right now. Say the parts:</p>
            <p className="text-2xl font-extrabold tracking-wide text-stone-900">{help.parts.join(' · ')}</p>
            <p className="text-lg text-stone-700">It sounds like {help.say}</p></>
          : <p className="text-base font-semibold text-amber-900">No sound right now. Ask a grown-up to say this word.</p>}
      </div>}
      <div className="mt-3 flex gap-2">
        <button ref={first} type="button" onClick={() => onSpeak(false)} className={`${control} bg-violet-600 text-white`}><span aria-hidden="true">🔊</span>Hear it again</button>
        <button type="button" onClick={() => onSpeak(true)} className={`${control} max-w-28 bg-violet-100 text-violet-900`}><span aria-hidden="true">🐢</span>Slow</button>
      </div>
    </div>
  </div>, document.body)
}
