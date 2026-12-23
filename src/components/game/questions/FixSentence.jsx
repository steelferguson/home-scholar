import { useState } from 'react'
import { tokenize, fixIndexes, tapFix, isRightFix, fixedSentence, promptFor } from '../../../lib/grammar'
import { smallBurst, useShake } from './helpers'
import { Prompt, Explain, Hint } from './shared'
import { feelAnswer } from '../../../lib/feedback'

const HINT_AFTER = 3 // wrong taps before the mistake glows

// fix-sentence: tap the word that is wrong, then pick its fix. Each word
// carries its own punctuation, so "home" -> "home." fixes a missing period.
export default function FixSentence({ question, onMiss, onDone }) {
  const tokens = tokenize(question.sentence)
  const fixes = question.fixes || []
  const [done, setDone] = useState([]) // fix numbers already fixed
  const [open, setOpen] = useState(-1) // fix number whose choices are showing
  const [missTaps, setMissTaps] = useState(0)
  const [wrongChoices, setWrongChoices] = useState([])
  const [mistakes, setMistakes] = useState(0)
  const [hint, setHint] = useState(null)
  const [shaking, shake] = useShake()
  const finished = done.length === fixes.length

  const tapToken = index => {
    if (finished) return
    if (done.some(fixNo => fixIndexes(question)[fixNo] === index)) return // already fixed
    const fixNo = tapFix(question, index, done)
    if (fixNo >= 0) { setOpen(fixNo); setWrongChoices([]); setHint(null); return }
    shake(`t${index}`)
    feelAnswer(false)
    setMissTaps(n => n + 1)
    setMistakes(n => n + 1); onMiss?.()
    setOpen(-1)
    setHint('That word is fine. Look again.')
  }

  const choose = choice => {
    if (open < 0) return
    if (isRightFix(question, open, choice)) {
      const next = [...done, open]
      setDone(next); setOpen(-1); setHint(null); setMissTaps(0)
      if (next.length === fixes.length) smallBurst()
      else setHint('Good! There is one more mistake.')
    } else {
      shake(`c${choice}`)
      feelAnswer(false)
      setWrongChoices(w => [...w, choice])
      setMistakes(n => n + 1); onMiss?.()
      setHint('Not that one. Try another.')
    }
  }

  // Token index -> fix number, for drawing.
  const fixAt = index => tapFix(question, index, [])
  const glow = missTaps >= HINT_AFTER

  return <div className="max-w-xl mx-auto">
    <Prompt>{promptFor(question)}</Prompt>
    {fixes.length > 1 && !finished && <p className="text-center text-indigo-100 text-lg font-bold -mt-3 mb-4">
      {fixes.length - done.length} {fixes.length - done.length === 1 ? 'mistake' : 'mistakes'} to fix
    </p>}

    <div className="rounded-3xl bg-amber-50 p-4 sm:p-6 shadow-xl flex flex-wrap gap-2 sm:gap-3 justify-center" aria-label="The sentence">
      {tokens.map((token, index) => {
        const fixNo = fixAt(index)
        const isFixed = fixNo >= 0 && done.includes(fixNo)
        const isOpen = fixNo >= 0 && fixNo === open
        const glowing = glow && fixNo >= 0 && !isFixed && !isOpen
        return <button key={index} type="button" onClick={() => tapToken(index)} aria-disabled={finished || isFixed}
          className={`min-h-14 min-w-12 rounded-2xl px-3 py-2 text-2xl sm:text-3xl font-bold transition border-4 ${
            isFixed ? 'bg-green-200 border-green-500 text-green-900 animate-pop' :
            isOpen ? 'bg-indigo-600 border-indigo-600 text-white scale-105' :
            shaking === `t${index}` ? 'bg-red-100 border-red-300 text-stone-900 animate-shake' :
            glowing ? 'bg-yellow-200 border-yellow-400 text-stone-900 animate-pulse' :
            'bg-white border-white text-stone-900 shadow active:scale-95'}`}>
          {isFixed ? fixes[fixNo].fix : token}
        </button>
      })}
    </div>

    {open >= 0 && <div className="mt-6">
      <p className="text-center text-white text-xl font-bold mb-3 drop-shadow">Change &ldquo;{fixes[open].word}&rdquo; to:</p>
      <div className="flex flex-wrap justify-center gap-3">
        {fixes[open].choices.map(choice => {
          const wrong = wrongChoices.includes(choice)
          return <button key={choice} type="button" onClick={() => choose(choice)} disabled={wrong}
            className={`min-w-28 rounded-3xl px-6 py-4 text-3xl font-black shadow-lg transition ${
              shaking === `c${choice}` ? 'bg-red-200 animate-shake' :
              wrong ? 'bg-white/40 text-indigo-900/50' : 'bg-white text-indigo-900 hover:scale-105 active:scale-95'}`}>
            {choice}
          </button>
        })}
      </div>
    </div>}

    {!finished && <Hint>{hint || (glow ? 'Look at the yellow word.' : null)}</Hint>}
    {finished && <Explain good answer={fixedSentence(question)}
      why={[...fixes.map(f => f.why).filter(Boolean), question.why].filter(Boolean).join(' ')}
      onNext={() => onDone(mistakes === 0)} />}
  </div>
}
