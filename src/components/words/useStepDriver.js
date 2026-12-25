import { useState } from 'react'
import { createStepSession } from '../../lib/wordWork'

// Drives an activity made of steps: misses come back once at the end.
// `track` gets every answer so the lesson summary knows first tries.
//   items    the steps in the order they are asked
//   part     what onKeep gave for this activity before he left, or null
//   onKeep   told after every answer: what to keep ({ done: true } at the end)
// A step calls miss() the moment an answer is wrong, so leaving while the
// right answer is on screen does not wipe it; finishStep(correct) moves on.
export default function useStepDriver(items, keyOf, { track, onDone, onProgress, part, onKeep }) {
  const [session] = useState(() => createStepSession(items, keyOf, part))
  const view = () => ({
    step: session.current, returning: session.returning,
    counter: `${Math.min(session.answered + 1, session.total)} / ${session.total}`,
  })
  const [shown, setShown] = useState(() => ({ ...view(), turn: 0 }))
  const [missed, setMissed] = useState(false)
  const settle = correct => {
    const out = session.answer(correct)
    if (!out) return
    track(keyOf(out.step), keyOf(out.step), correct)
    onProgress?.(session.answered / session.total)
    onKeep?.(session.done ? { done: true } : session.snapshot())
  }
  const miss = () => { if (!missed) { setMissed(true); settle(false) } }
  const finishStep = correct => {
    if (!missed) settle(correct)
    setMissed(false)
    if (session.done) onDone()
    else setShown(s => ({ ...view(), turn: s.turn + 1 }))
  }
  return { ...shown, finishStep, miss }
}
