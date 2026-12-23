import { useState } from 'react'
import confetti from 'canvas-confetti'
import { feelAnswer } from '../../../lib/feedback'

// Helpers shared by the grammar question types.

export const smallBurst = () => { feelAnswer(true); confetti({ particleCount: 40, spread: 60, origin: { y: 0.7 } }) }

// A short-lived flag for the shake animation on one target.
export function useShake() {
  const [target, setTarget] = useState(null)
  const shake = id => {
    setTarget(id)
    setTimeout(() => setTarget(t => (t === id ? null : t)), 450)
  }
  return [target, shake]
}
