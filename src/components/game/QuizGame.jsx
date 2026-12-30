import { useFreeChoiceFinish } from '../../hooks/useFreeChoiceFinish'
import { useMemo, useRef, useState, lazy, Suspense } from 'react'
import confetti from 'canvas-confetti'
import { usePlayerState } from '../../hooks/usePlayerState'
import { useLessonContent } from '../../hooks/useLessonContent'
import { useFamily } from '../../hooks/useFamily'
import { useWallet } from '../../hooks/useWallet'
import { recordSkillResults } from '../../lib/recordSkills'
import { quizSkillResults } from '../../lib/skillResults'
import { useKeepLesson, useSavedLesson } from '../../hooks/useLessonMemory'
import { attemptMemoryKey, fingerprint, isCount } from '../../lib/lessonMemory'
import EarnedBanner from '../wallet/EarnedBanner'
import WelcomeBack from '../kid/WelcomeBack'
import RewardBar from './RewardBar'
import QuestionRound from './QuestionRound'
import { ARCADE_GEM, DEFAULT_COIN_PER_CORRECT, DEFAULT_ARCADE_COST, DEFAULT_ARCADE_SECONDS } from './constants'
import { feel } from '../../lib/feedback'

// The arcade pulls in the kaplay game engine — only load it when a round is won
const ArcadeGame = lazy(() => import('./ArcadeGame'))

// A round he left partway: { index, firsts, total }, or null when it does not
// fit these questions any more.
function restoreRound(content, saved) {
  const r = saved?.round
  const fits = content && saved?.fits === fingerprint(content.questions) && isCount(r?.total, content.questions.length) && isCount(r?.index, r.total)
    && Array.isArray(r.firsts) && r.firsts.length <= r.total && r.firsts.length >= r.index && r.firsts.every(first => typeof first === 'boolean')
  return fits && r.firsts.length ? r : null
}

// Full-screen kids experience: intro → question round → results → arcade reward
export default function QuizGame({ user, lesson, onExit, onComplete, finishPlan, extraPractice }) {
  const { content, error } = useLessonContent(lesson.content_url)
  const [screen, setScreen] = useState('intro') // intro | round | results | arcade
  const [roundResult, setRoundResult] = useState(null)
  const [saveError, setSaveError] = useState(null)
  const [unbanked, setUnbanked] = useState(null) // { coins, key } of a round whose coins did not save
  const { playerState, bankCoins, recordQuizResult, spendCoins } = usePlayerState(user.id)
  const { active } = useFamily()
  const wallet = useWallet()
  const freeFinish = useFreeChoiceFinish({ withCoins: false }) // the round banks its own coins
  const attempt = useRef(null)
  const memoryKey = attemptMemoryKey(active, lesson.id, { finishPlan, extraPractice })
  const saved = useSavedLesson(memoryKey)
  const [coinsBanked, setCoinsBanked] = useState(Boolean(saved?.banked))
  const back = useMemo(() => restoreRound(content, saved), [content, saved])
  const [from, setFrom] = useState(null) // where the round on screen starts
  const [playing, setPlaying] = useState(null) // where it is now
  const [settled, setSettled] = useState(false) // this round is saved and paid
  const skillsSent = useRef(Boolean(saved?.sent || saved?.banked)) // the first finished round only: a replay asks the same questions
  const finishRound = () => {
    attempt.current ??= crypto.randomUUID()
    if (freeFinish) return freeFinish(lesson.id, attempt.current)
    if (finishPlan) return finishPlan(lesson.id)
    return wallet.award(active, 'lesson', lesson.id)
  }
  const [earned, setEarned] = useState(null)
  const [earnError, setEarnError] = useState(null)

  const arcadeCost = content?.arcade_cost ?? DEFAULT_ARCADE_COST
  const arcadeSeconds = content?.arcade_seconds ?? DEFAULT_ARCADE_SECONDS

  useKeepLesson(memoryKey, () => {
    if (!content || screen === 'intro' || !playing) return undefined
    if (settled) return null
    return { fits: fingerprint(content.questions), round: playing, sent: screen === 'results', banked: coinsBanked }
  })
  const cheered = useRef(false) // this round's finish sound has played: not again for a retry or a saved finish
  const startRound = round => { cheered.current = Boolean(saved?.sent) && round?.index >= round?.total; setFrom(round); setPlaying(round); setSettled(false); setScreen('round') }

  const bankRound = async round => {
    setUnbanked(null)
    try { await bankCoins(round.coins, round.key) }
    catch { setUnbanked(round) }
  }

  const handleRoundEnd = async (correct, total, coinsEarned, answers) => {
    // Grammar questions carry a skill; rounds without any report nothing.
    if (answers && !skillsSent.current) { skillsSent.current = true; void recordSkillResults(active?.id, lesson.id, quizSkillResults(answers)) }
    // Replays are practice: results still celebrate, but coins bank only once
    const banked = !coinsBanked
    setRoundResult({ correct, total, coinsEarned, banked })
    if (!cheered.current) { cheered.current = true; feel('complete') }
    setScreen('results'); setEarned(null); setEarnError(null)
    confetti({ particleCount: 150, spread: 100, origin: { y: 0.6 } })
    // Real money: the database pays 10 cents the first time and 5 for a replay, under the daily cap.
    try { setEarned(await finishRound()) }
    catch { setEarnError('Couldn’t save this step.'); return }
    setSettled(true)
    if (banked) {
      setCoinsBanked(true)
      if (coinsEarned > 0) void bankRound({ coins: coinsEarned, key: attempt.current })
      try {
        await recordQuizResult(lesson.id, correct, total, coinsEarned)
        if (!freeFinish) onComplete()
      } catch { setSaveError('Your result could not be fully saved. Please ask a parent to check your connection.') }
    }
  }

  const pending = (finishPlan || freeFinish) && screen === 'results' && !earned && !earnError
  const startArcade = async () => {
    try {
      if (await spendCoins(arcadeCost)) { feel('unlock'); setScreen('arcade') }
    } catch { setSaveError('Your gems could not be loaded or saved. Please try again.') }
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-400 to-indigo-600 flex flex-col items-center justify-center text-white gap-4">
        <p className="text-2xl font-bold">Oops! This lesson wouldn&apos;t load.</p>
        <button onClick={onExit} className="bg-white text-indigo-700 font-bold rounded-full px-6 py-2">Go back</button>
      </div>
    )
  }

  if (!content) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-400 to-indigo-600 flex items-center justify-center">
        <div className="text-white text-3xl animate-bounce">🎈 Loading...</div>
      </div>
    )
  }

  if (screen === 'arcade') {
    return (
      <Suspense fallback={
        <div className="min-h-screen bg-indigo-950 flex items-center justify-center text-white text-3xl animate-bounce">
          🕹 Loading arcade...
        </div>
      }>
        <ArcadeGame
          words={content.words || []}
          seconds={arcadeSeconds}
          lang={content.lang}
          onEnd={() => setScreen('results')}
        />
      </Suspense>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-400 to-indigo-600">
      <RewardBar coins={playerState.coins} streak={playerState.streak_days} onExit={pending ? undefined : onExit} />

      {saveError && <p role="alert" className="p-4 text-center text-white">{saveError}</p>}

      {screen === 'intro' && (
        <div className="flex flex-col items-center justify-center px-6 pt-16 text-center">
          <div className="text-7xl mb-4 animate-bounce-in">{content.icon || '⭐'}</div>
          <h1 className="text-4xl font-black text-white drop-shadow mb-3">{content.title}</h1>
          {back && <WelcomeBack at={back.index + 1} total={back.total} finished={back.index >= back.total}
            onKeep={() => startRound(back)} onStartOver={() => startRound({ ...back, index: 0 })} />}
          {!back && <>
          <p className="text-indigo-100 text-xl mb-2">{content.questions.length} questions</p>
          <p className="text-indigo-100 text-lg mb-10">
            Earn {ARCADE_GEM} for each answer. Then play the arcade!
          </p>
          <button
            onClick={() => startRound(null)}
            className="bg-yellow-400 hover:bg-yellow-300 text-yellow-900 text-2xl font-black rounded-full px-12 py-4 shadow-xl transition hover:scale-105 animate-bounce-in"
          >
            Let&apos;s go! 🚀
          </button>
          </>}
        </div>
      )}

      {screen === 'round' && (
        <QuestionRound
          questions={content.questions}
          coinPerCorrect={content.coin_per_correct ?? DEFAULT_COIN_PER_CORRECT}
          lang={content.lang}
          onRoundEnd={handleRoundEnd}
          saved={from} onKeep={setPlaying}
        />
      )}

      {screen === 'results' && roundResult && (
        <div className="flex flex-col items-center justify-center px-6 pt-12 text-center">
          <div className="text-7xl mb-4 animate-bounce-in">
            {roundResult.correct === roundResult.total ? '🏆' : roundResult.correct >= roundResult.total / 2 ? '🌟' : '💪'}
          </div>
          <h1 className="text-4xl font-black text-white drop-shadow mb-2">
            {content.lang === 'en'
              ? (roundResult.correct === roundResult.total ? 'Perfect!' : 'Great job!')
              : (roundResult.correct === roundResult.total ? '¡Perfecto!' : '¡Muy bien!')}
          </h1>
          <p className="text-white text-2xl font-bold mb-1">
            {roundResult.correct} / {roundResult.total} first try
          </p>
          {roundResult.banked && !saveError && !unbanked ? (
            <p className="text-yellow-300 text-3xl font-black mb-10 animate-pop">+{roundResult.coinsEarned} {ARCADE_GEM}</p>
          ) : (
            <p className="text-indigo-100 text-xl font-bold mb-10">Great practice! 💪</p>
          )}
          <EarnedBanner earned={earned} error={earnError} className="text-green-200 -mt-6 mb-8" />

          {pending && <p role="status">Saving your lesson…</p>}
          {earnError && (finishPlan || freeFinish) && <button onClick={() => handleRoundEnd(roundResult.correct, roundResult.total, roundResult.coinsEarned)}>Retry save</button>}
          {unbanked && <>
            <p role="alert" className="text-xl font-bold text-green-200">Couldn’t save this step.</p>
            <button onClick={() => bankRound(unbanked)}>Retry save</button>
          </>}
          <div className="flex flex-col gap-4 w-full max-w-xs">
            <button
              onClick={startArcade}
              disabled={pending || playerState.coins < arcadeCost}
              className="bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 disabled:hover:bg-yellow-400 text-yellow-900 text-xl font-black rounded-full px-8 py-4 shadow-xl transition hover:scale-105"
            >
              🕹 Play Arcade! ({arcadeCost} {ARCADE_GEM})
            </button>
            {playerState.coins < arcadeCost && (
              <p className="text-indigo-100 text-sm">Earn {arcadeCost - playerState.coins} more {ARCADE_GEM} to unlock the arcade</p>
            )}
            {(!finishPlan || extraPractice) && <button
              disabled={pending} onClick={() => { attempt.current = null; startRound(null); setRoundResult(null) }}
              className="bg-white/20 hover:bg-white/30 text-white text-lg font-bold rounded-full px-8 py-3 transition"
            >
              Practice again
            </button>}
            <button
              disabled={pending}
              onClick={onExit}
              className="min-h-12 text-lg text-white font-bold py-2"
            >
              All done for today
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
