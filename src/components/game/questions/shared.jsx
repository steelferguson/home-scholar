import { useEffect, useRef } from 'react'

// Pieces shared by the grammar question types. None of them speak: these are
// English reading tasks, so the child reads the prompt and the sentence.

export function Prompt({ children }) {
  return <p className="text-center text-white text-2xl sm:text-3xl font-black mb-5 drop-shadow leading-snug">{children}</p>
}

// After the answer: what was right, why, and a big Next button. Grammar
// answers come with a reason worth reading, so the round waits for a tap.
export function Explain({ good, answer, why, onNext }) {
  // Bring the whole card, Next included, onto the screen once it has popped in.
  const card = useRef(null)
  useEffect(() => {
    const timer = setTimeout(() => card.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }), 480)
    return () => clearTimeout(timer)
  }, [])
  return <div ref={card} role="status" className="mt-6 rounded-3xl bg-white text-stone-900 p-5 shadow-xl animate-bounce-in flex flex-col gap-3 scroll-mb-3">
    <p className={`text-2xl font-black ${good ? 'text-green-700' : 'text-indigo-800'}`}>{good ? 'Yes! 🎉' : answer ? 'Here is the answer.' : 'You got there!'}</p>
    {answer && <p className="text-2xl font-bold leading-snug bg-green-100 border-l-8 border-green-400 rounded-xl px-4 py-3">{answer}</p>}
    {why && <p className="text-xl leading-snug">{why}</p>}
    <button type="button" onClick={onNext} autoFocus
      className="self-center mt-1 bg-yellow-400 hover:bg-yellow-300 text-yellow-900 text-2xl font-black rounded-full px-14 py-4 shadow-lg transition active:scale-95">
      Next
    </button>
  </div>
}

export function Hint({ children }) {
  if (!children) return null
  return <p role="status" className="text-center text-white text-xl font-bold mt-4 drop-shadow">{children}</p>
}

// A big picture above a practice question (a few emoji), if it has one.
export function Picture({ emoji }) {
  if (!emoji) return null
  return <p className="text-center text-6xl sm:text-7xl mb-5 drop-shadow" aria-hidden="true">{emoji}</p>
}

// The inside of a picture card: the emoji big, the label under (or beside)
// it. A picture-only card shows its emoji bigger.
export function CardFace({ card, small = false }) {
  if (!card?.label) return <span className={small ? 'text-4xl' : 'text-6xl'} role="img" aria-label={card?.alt || card?.emoji}>{card?.emoji}</span>
  return <>
    {card.emoji && <span className={small ? 'text-3xl' : 'text-5xl'} aria-hidden="true">{card.emoji}</span>}
    <span className={`${small ? 'text-lg' : 'text-xl sm:text-2xl'} font-black leading-tight`}>{card.label}</span>
  </>
}
