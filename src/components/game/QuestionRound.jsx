import { useState, useEffect, useCallback, useMemo } from 'react'
import confetti from 'canvas-confetti'
import { speakSpanish, speakEnglish, canSpeak } from '../../lib/speech'
import { ENGLISH_QUESTIONS } from './questions'
import { feelAnswer } from '../../lib/feedback'
import { ARCADE_GEM } from './constants'

const SUPPORTED_TYPES = new Set(['tap-picture', 'listen-choose', 'match-pairs', 'word-order', 'sight-word', ...Object.keys(ENGLISH_QUESTIONS)])

function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const smallBurst = () => { feelAnswer(true); confetti({ particleCount: 40, spread: 60, origin: { y: 0.7 } }) }

/* ---------- Tap the picture / Listen and choose ---------- */
function TapPicture({ question, hidePromptText, onMiss, onDone }) {
  const [wrong, setWrong] = useState([])
  const [answered, setAnswered] = useState(false)

  const play = useCallback(() => speakSpanish(question.prompt_es, question.audio_url), [question])
  useEffect(() => { play() }, [play])

  // Audio-only questions need audio; without a Spanish voice or an MP3,
  // fall back to showing the prompt text so the question stays answerable
  const audioAvailable = !!question.audio_url || canSpeak()
  const maskPrompt = hidePromptText && audioAvailable

  const pick = (i) => {
    if (answered) return
    if (i === question.answer) {
      setAnswered(true)
      smallBurst()
      setTimeout(() => onDone(wrong.length === 0), 1100)
    } else {
      feelAnswer(false)
      setWrong(w => [...w, i]); onMiss()
      speakSpanish(question.prompt_es, question.audio_url)
    }
  }

  return (
    <div>
      <button
        onClick={play}
        className="mx-auto flex items-center gap-3 bg-white rounded-full px-6 py-3 shadow-lg text-2xl font-bold text-indigo-700 hover:scale-105 transition mb-6 animate-bounce-in"
      >
        <span className="text-3xl">🔊</span>
        {maskPrompt && !answered ? '¿ ... ?' : question.prompt_es}
      </button>
      <div className="grid grid-cols-2 gap-4 max-w-md mx-auto">
        {question.choices.map((choice, i) => {
          const isWrong = wrong.includes(i)
          const isRight = answered && i === question.answer
          return (
            <button
              key={i}
              onClick={() => pick(i)}
              disabled={isWrong || answered}
              className={`rounded-3xl p-5 shadow-lg text-center transition transform ${
                isRight ? 'bg-green-300 animate-pop' :
                isWrong ? 'bg-red-200 opacity-50 animate-shake' :
                'bg-white hover:scale-105 active:scale-95'
              }`}
            >
              <div className="text-6xl mb-1">{choice.emoji}</div>
              {(answered || isWrong) && <div className="text-sm font-bold text-gray-600">{choice.label}</div>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- Sight word: hear an English word, tap it in print ---------- */
function SightWord({ question, onMiss, onDone }) {
  const [wrong, setWrong] = useState([])
  const [answered, setAnswered] = useState(false)
  const play = useCallback(() => speakEnglish(question.word, question.audio_url), [question])
  useEffect(() => { play() }, [play])
  // No voice and no MP3: show the word so the question stays answerable (a matching game).
  const audioAvailable = !!question.audio_url || canSpeak()

  const pick = (choice) => {
    if (answered) return
    if (choice === question.word) {
      setAnswered(true)
      smallBurst()
      setTimeout(() => onDone(wrong.length === 0), 1100)
    } else {
      feelAnswer(false)
      setWrong(w => [...w, choice]); onMiss()
      play()
    }
  }

  return (
    <div>
      <button onClick={play} className="mx-auto flex items-center gap-3 bg-white rounded-full px-6 py-3 shadow-lg text-2xl font-bold text-indigo-700 hover:scale-105 transition mb-6 animate-bounce-in">
        <span className="text-3xl">🔊</span>{answered || !audioAvailable ? question.word : 'Listen'}
      </button>
      <div className="flex flex-col gap-4 max-w-sm mx-auto">
        {question.choices.map(choice => {
          const isWrong = wrong.includes(choice)
          const isRight = answered && choice === question.word
          return (
            <button key={choice} onClick={() => pick(choice)} disabled={isWrong || answered}
              className={`rounded-3xl py-5 shadow-lg text-5xl font-bold text-indigo-900 transition ${
                isRight ? 'bg-green-300 animate-pop' : isWrong ? 'bg-red-200 opacity-50 animate-shake' : 'bg-white hover:scale-105 active:scale-95'}`}>
              {choice}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/* ---------- Match the pairs ---------- */
function MatchPairs({ question, onMiss, onDone }) {
  const [left] = useState(() => shuffle(question.pairs.map(p => p.es)))
  const [right] = useState(() => shuffle(question.pairs.map(p => p.emoji)))
  const [selectedWord, setSelectedWord] = useState(null)
  const [matched, setMatched] = useState([])
  const [mistakes, setMistakes] = useState(0)
  const [shakeEmoji, setShakeEmoji] = useState(null)

  const emojiFor = (es) => question.pairs.find(p => p.es === es).emoji

  const pickEmoji = (emoji) => {
    if (!selectedWord || matched.includes(emoji)) return
    if (emojiFor(selectedWord) === emoji) {
      const next = [...matched, emoji]
      setMatched(next)
      setSelectedWord(null)
      speakSpanish(selectedWord)
      if (next.length === question.pairs.length) {
        smallBurst()
        setTimeout(() => onDone(mistakes === 0), 1100)
      }
    } else {
      feelAnswer(false)
      setMistakes(m => m + 1); onMiss()
      setShakeEmoji(emoji)
      setTimeout(() => setShakeEmoji(null), 450)
    }
  }

  return (
    <div>
      <p className="text-center text-white text-2xl font-bold mb-6 drop-shadow">Match the pairs!</p>
      <div className="grid grid-cols-2 gap-6 max-w-md mx-auto">
        <div className="space-y-3">
          {left.map(es => {
            const done = matched.includes(emojiFor(es))
            return (
              <button
                key={es}
                onClick={() => { if (!done) { setSelectedWord(es); speakSpanish(es) } }}
                disabled={done}
                className={`w-full rounded-2xl py-3 px-2 text-lg font-bold shadow transition ${
                  done ? 'bg-green-300 text-green-800' :
                  selectedWord === es ? 'bg-indigo-600 text-white scale-105' :
                  'bg-white text-indigo-700 hover:scale-105'
                }`}
              >
                {es}
              </button>
            )
          })}
        </div>
        <div className="space-y-3">
          {right.map(emoji => (
            <button
              key={emoji}
              onClick={() => pickEmoji(emoji)}
              disabled={matched.includes(emoji)}
              className={`w-full rounded-2xl py-2 text-4xl shadow transition ${
                matched.includes(emoji) ? 'bg-green-300' :
                shakeEmoji === emoji ? 'bg-red-200 animate-shake' :
                'bg-white hover:scale-105'
              }`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------- Build the sentence ---------- */
function WordOrder({ question, lang, onMiss, onDone }) {
  const [available, setAvailable] = useState(() => shuffle(question.words.map((w, i) => ({ w, id: i }))))
  const [placed, setPlaced] = useState([])
  const [status, setStatus] = useState(null) // null | 'wrong' | 'right'
  const [mistakes, setMistakes] = useState(0)

  const place = (tile) => {
    setAvailable(a => a.filter(t => t.id !== tile.id))
    setPlaced(p => [...p, tile])
    setStatus(null)
  }
  const unplace = (tile) => {
    setPlaced(p => p.filter(t => t.id !== tile.id))
    setAvailable(a => [...a, tile])
    setStatus(null)
  }

  const check = () => {
    const answer = placed.map(t => t.w).join(' ')
    if (answer === question.words.join(' ')) {
      setStatus('right')
      // English rounds (grammar) are reading practice: nothing is spoken.
      if (lang !== 'en') speakSpanish(answer)
      smallBurst()
      setTimeout(() => onDone(mistakes === 0), 1300)
    } else {
      setStatus('wrong')
      feelAnswer(false)
      setMistakes(m => m + 1); onMiss()
    }
  }

  return (
    <div className="max-w-md mx-auto">
      <p className="text-center text-white text-2xl font-bold mb-2 drop-shadow">Build the sentence!</p>
      {question.prompt_en ? <p className="text-center text-indigo-100 text-lg mb-6">&ldquo;{question.prompt_en}&rdquo;</p> : <div className="mb-4" />}

      <div className={`bg-white/90 rounded-2xl min-h-16 p-3 flex flex-wrap gap-2 items-center justify-center mb-6 shadow-inner ${status === 'wrong' ? 'animate-shake' : ''}`}>
        {placed.length === 0 && <span className="text-gray-400">Tap the words below</span>}
        {placed.map(tile => (
          <button
            key={tile.id}
            onClick={() => unplace(tile)}
            className={`rounded-xl px-3 py-2 text-lg font-bold shadow ${status === 'right' ? 'bg-green-300 text-green-900' : 'bg-indigo-600 text-white'}`}
          >
            {tile.w}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 justify-center mb-6 min-h-12">
        {available.map(tile => (
          <button
            key={tile.id}
            onClick={() => place(tile)}
            className="bg-white rounded-xl px-3 py-2 text-lg font-bold text-indigo-700 shadow hover:scale-105 transition"
          >
            {tile.w}
          </button>
        ))}
      </div>

      {available.length === 0 && status !== 'right' && (
        <button
          onClick={check}
          className="block mx-auto bg-yellow-400 hover:bg-yellow-300 text-yellow-900 text-xl font-black rounded-full px-8 py-3 shadow-lg transition hover:scale-105"
        >
          Check! ✓
        </button>
      )}
      {status === 'wrong' && <p className="text-center text-white font-bold mt-3">Almost! Tap words to move them around.</p>}
    </div>
  )
}

/* ---------- Round driver ----------
   onRoundEnd(firstTryCorrect, total, coins, answers): answers is one
   { skill, firstTry } per question asked, in order (skill null when the
   question has none), for the skill map.
   saved, onKeep: { index, firsts, total } to come back to and to keep now
   (lib/lessonMemory.js). firsts[i] is question i's first answer, right or
   wrong; it is set once, the moment it is known, so neither leaving nor
   starting over can change it. */
export default function QuestionRound({ questions: allQuestions, coinPerCorrect, lang, onRoundEnd, saved = null, onKeep }) {
  // Skip question types this app version doesn't know — newer content must
  // never soft-lock the round
  const questions = useMemo(
    () => allQuestions.filter(q => SUPPORTED_TYPES.has(q.type)),
    [allQuestions],
  )
  const [index, setIndex] = useState(saved?.index || 0)
  const [firsts, setFirsts] = useState(saved?.firsts || [])
  const [coinPop, setCoinPop] = useState(false)
  const [ended, setEnded] = useState(false)
  // What the answered questions add up to: always from the first answers.
  const totals = (list, count) => {
    const answers = questions.slice(0, count).map((q, i) => ({ skill: typeof q.skill === 'string' ? q.skill : null, firstTry: list[i] === true }))
    const correct = answers.filter(a => a.firstTry).length
    return { answers, correct, coins: correct * coinPerCorrect + (count - correct) }
  }

  const empty = questions.length === 0
  useEffect(() => {
    if (empty) onRoundEnd(0, 0, 0, [])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empty])

  // Everything was answered and only the save was missing: end the round now.
  const over = !empty && !ended && index >= questions.length
  useEffect(() => {
    if (!over) return
    const { correct, coins, answers } = totals(firsts, questions.length)
    onRoundEnd(correct, questions.length, coins, answers)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over])

  if (empty || over) return null

  const question = questions[index]
  const Grammar = ENGLISH_QUESTIONS[question.type]

  const settle = first => {
    const list = [...firsts]
    list[index] ??= Boolean(first)
    setFirsts(list)
    return list
  }
  const keep = (nextIndex, list) => onKeep?.({ index: nextIndex, firsts: list, total: questions.length })
  const handleMiss = () => keep(index, settle(false))
  const handleDone = (wasFirstTry) => {
    if (ended) return
    const list = settle(wasFirstTry)
    keep(index + 1, list)
    setCoinPop(true)
    setTimeout(() => setCoinPop(false), 400)
    if (index + 1 < questions.length) {
      setIndex(index + 1)
    } else {
      setEnded(true)
      const { correct, coins, answers } = totals(list, questions.length)
      setTimeout(() => onRoundEnd(correct, questions.length, coins, answers), 600)
    }
  }
  const { coins } = totals(firsts, ended ? questions.length : index)

  return (
    <div className="px-4 pb-8">
      {/* Round progress + coins */}
      <div className="max-w-md mx-auto flex items-center gap-3 mb-8">
        <div className="flex-1 bg-white/30 rounded-full h-4 overflow-hidden">
          <div
            className="bg-yellow-400 h-4 rounded-full transition-all duration-500"
            style={{ width: `${(index / questions.length) * 100}%` }}
          />
        </div>
        <span className={`text-white font-black text-lg ${coinPop ? 'animate-pop' : ''}`}>+{coins} {ARCADE_GEM}</span>
      </div>

      {question.type === 'tap-picture' && (
        <TapPicture key={index} question={question} hidePromptText={false} onMiss={handleMiss} onDone={handleDone} />
      )}
      {question.type === 'listen-choose' && (
        <TapPicture key={index} question={question} hidePromptText onMiss={handleMiss} onDone={handleDone} />
      )}
      {question.type === 'match-pairs' && (
        <MatchPairs key={index} question={question} onMiss={handleMiss} onDone={handleDone} />
      )}
      {question.type === 'sight-word' && (
        <SightWord key={index} question={question} onMiss={handleMiss} onDone={handleDone} />
      )}
      {question.type === 'word-order' && (
        <WordOrder key={index} question={question} lang={lang} onMiss={handleMiss} onDone={handleDone} />
      )}
      {Grammar && <Grammar key={index} question={question} onMiss={handleMiss} onDone={handleDone} />}
    </div>
  )
}
