import { useState } from 'react'
import { createStepSession } from '../../lib/wordWork'

// Drives an activity made of steps: misses come back once at the end.
// `track` gets every answer so the lesson summary knows first tries.
export default function useStepDriver(makeItems, keyOf, track, onDone, onProgress) {
  const [session] = useState(() => createStepSession(makeItems(), keyOf))
  const [turn, setTurn] = useState(0)
  const finishStep = correct => {
    const out = session.answer(correct)
    if (!out) return
    track(keyOf(out.step), keyOf(out.step), correct)
    onProgress?.(session.answered / session.total)
    if (session.done) onDone()
    else setTurn(t => t + 1)
  }
  return {
    step: session.current, returning: session.returning, turn, finishStep,
    counter: `${Math.min(session.answered + 1, session.total)} / ${session.total}`,
  }
}
