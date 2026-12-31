import { useEffect, useId, useRef, useState } from 'react'
import { glyphs } from '../../lib/handwriting/glyphs'
import { measureStroke, startTrace, moveTrace, reachedEnd } from '../../lib/handwriting/trace'
import { feel } from '../../lib/feedback'
import { soundOn } from '../../lib/feedback/settings'
import { speakEnglish } from '../../lib/speech'
import './handwriting.css'

// Keep a single finger's current position in memory only during the stroke.
function Copybook({ character, strokes, index, advance, restart, next, last }) {
  const marker = useId()
  const lane = useRef(null)
  const pad = useRef(null)
  useEffect(() => {
    // A drawing gesture must not turn into a delayed click on the next control.
    const paper = pad.current
    const draw = event => event.preventDefault()
    paper.addEventListener('touchstart', draw, { passive: false })
    return () => paper.removeEventListener('touchstart', draw)
  }, [])
  const finger = useRef(null)
  const [ink, setInk] = useState(0)
  const [hint, setHint] = useState('')
  const [demo, setDemo] = useState(0)
  const active = strokes[index]
  const dot = active?.dot
  const label = (/\d/.test(character) ? 'Number ' : /[A-Z]/.test(character) ? 'Capital ' : 'Lowercase ') + character

  function press(event) {
    if (!active || finger.current || event.button !== 0 || !event.isPrimary) return
    const paper = event.currentTarget
    const inverse = paper.getScreenCTM().inverse()
    const trace = startTrace(measureStroke(lane.current), new DOMPoint(event.clientX, event.clientY).matrixTransform(inverse))
    setDemo(0)
    if (!trace) return setHint('Start on the blue circle.')
    paper.setPointerCapture(event.pointerId)
    finger.current = { id: event.pointerId, trace, inverse }
    setHint('')
  }

  function cancel(event) {
    if (finger.current?.id !== event.pointerId) return
    finger.current = null
    setInk(0)
    setHint('Try the blue circle again.')
  }

  function move(event) {
    const pen = finger.current
    if (pen?.id !== event.pointerId) return
    const samples = event.nativeEvent.getCoalescedEvents?.()
    for (const sample of samples?.length ? samples : [event.nativeEvent]) {
      pen.trace = moveTrace(pen.trace, new DOMPoint(sample.clientX, sample.clientY).matrixTransform(pen.inverse))
      if (!pen.trace) return cancel(event)
    }
    setInk(pen.trace.progress)
  }

  function lift(event) {
    move(event)
    if (finger.current?.id !== event.pointerId) return
    if (!reachedEnd(finger.current.trace)) return cancel(event)
    finger.current = null
    feel(index + 1 === strokes.length ? 'correct' : 'step')
    setInk(0)
    advance()
  }

  function show() {
    if (finger.current) return
    setHint('')
    setDemo(n => n + 1)
    if (soundOn()) speakEnglish(label + '. ' + active.cue)
  }

  return <>
    <div className="hw-instruction" aria-live="polite" aria-atomic="true">
      <span>{label} · {active ? 'Stroke ' + (index + 1) + ' of ' + strokes.length : '✓ Great work!'}</span>
      <strong>
        <span style={hint ? { visibility: 'hidden' } : undefined}>{active?.cue || 'You wrote ' + character + '!'}</span>
        {hint && <span>{hint}</span>}
      </strong>
    </div>
    <svg ref={pad} className="hw-pad" viewBox="0 0 300 340" data-trace-pad=""
      aria-label={active ? 'Trace ' + character + '. ' + active.cue : 'Finished ' + character}
      onPointerDown={press} onPointerMove={move} onPointerUp={lift}
      onPointerCancel={cancel} onLostPointerCapture={cancel}>
      <defs>
        <marker id={marker} orient="auto" markerUnits="userSpaceOnUse" markerWidth="42" markerHeight="42" refX="21" refY="21">
          <circle cx="21" cy="21" r="17" fill="#1956ce" stroke="white" strokeWidth="3" />
          {dot ? <circle cx="21" cy="21" r="5" fill="white" /> :
            <path d="M 14 21 H 28 M 22 15 L 28 21 L 22 27" stroke="white" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        </marker>
      </defs>
      <path d="M 0 50 H 300 M 0 250 H 300" stroke="#96b9d6" strokeWidth="1.2" />
      <path d="M 0 150 H 300" stroke="#9cbfd9" strokeDasharray="7 5" />
      <path d="M 0 310 H 300" stroke="#dfa5a5" strokeDasharray="3 4" />
      <g strokeLinecap="round" strokeLinejoin="round" fill="none" strokeWidth="26">
        {strokes.map(({ d }, i) => <path key={i} d={d} stroke={i < index ? '#04796b' : '#e1e8ef'} />)}
        {active && <>
          <path ref={lane} data-trace-active="" d={active.d} stroke="#b3d3ff" />
          <path d={active.d} stroke="#3b6cb6" strokeWidth="4" strokeDasharray="1 10" />
          {!!demo && <path key={demo} d={active.d} className={dot ? 'hw-tap' : 'hw-demo'}
            stroke="#1956ce" pathLength="1" onAnimationEnd={() => setDemo(0)} />}
          {ink > 0 ? <path d={active.d} stroke="#04796b" pathLength="1" strokeDasharray="1 1" strokeDashoffset={1 - ink} /> :
            <path d={active.d} stroke="none" markerStart={'url(#' + marker + ')'} />}
        </>}
      </g>
    </svg>
    <div className="hw-tools">
      <button type="button" onClick={restart}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M 4 4 V 10 H 10 M 4 10 A 8 8 0 1 1 5 16" /></svg>
        Try again
      </button>
      {active ? <button type="button" onClick={show}>
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M 7 4 L 20 12 L 7 20 Z" fill="currentColor" /></svg>
        Show me
      </button> : <button type="button" className="hw-next" onClick={next}>
        {last ? 'Finish' : 'Next'}
        <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M 4 12 H 20 M 13 5 L 20 12 L 13 19" /></svg>
      </button>}
    </div>
  </>
}

export default function HandwritingPlayer({ characters, rounds = 1, startIndex = 0, onAdvance, onComplete }) {
  const [position, setPosition] = useState(startIndex)
  const [stroke, setStroke] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const finished = useRef(false)
  const total = characters.length * rounds
  const character = characters[position % characters.length]
  const strokes = glyphs[character]
  const last = position === total - 1
  const done = stroke === strokes.length

  function next() {
    if (finished.current) return
    if (last) {
      finished.current = true
      onComplete()
    } else {
      setStroke(0)
      setPosition(position + 1)
      onAdvance?.(position + 1)
    }
  }

  return <section className="hw-player" aria-label="Handwriting practice">
    <div className="hw-progress">
      <span>{position + 1} of {total}</span>
      <progress value={position + Number(done)} max={total} aria-label="Characters traced" />
    </div>
    <Copybook key={position + '-' + attempt} character={character} strokes={strokes}
      index={stroke} advance={() => setStroke(stroke + 1)}
      restart={() => { setStroke(0); setAttempt(attempt + 1) }} next={next} last={last} />
  </section>
}
