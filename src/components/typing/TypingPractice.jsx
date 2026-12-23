import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import confetti from 'canvas-confetti'
import { useKeepLesson, useSavedLesson } from '../../hooks/useLessonMemory'
import { fingerprint } from '../../lib/lessonMemory'
import EarnedBanner from '../wallet/EarnedBanner'
import WelcomeBack from '../kid/WelcomeBack'
import { KeyboardDiagram, Hands } from './KeyboardDiagram'
import { FINGERS, DEFAULT_GOAL, createTypingState, pressKey, expectedChar, keyFor, keyLabel, typingSummary, isDone, pauseTyping, restartTyping, restoreTyping, typingSnapshot } from '../../lib/typing'
import { feel } from '../../lib/feedback'
import SoundToggle from '../kid/SoundToggle'

const shell = 'min-h-screen bg-gradient-to-b from-slate-700 to-slate-900 text-white flex flex-col'
const STAGE_TIP = {
  home_row: 'Rest your fingers on the home row. Feel the little bumps on F and J.',
  top_row: 'Reach up for the top row, then come back home.',
  bottom_row: 'Reach down for the bottom row, then come back home.',
  words: 'Type each word. Your thumb taps the space bar.',
  sentences: 'Hold Shift with the other hand for a capital letter. End with a period.',
}

// Typing practice for a real keyboard (a phone's on-screen keyboard works
// too). Shows one line, lights the next key and the finger for it, and
// listens for key presses. A wrong key shakes gently and does not move on.
// No timer on screen; speed shows at the end only when accuracy met the goal.
// Presentational: no Supabase here, so /preview.html can render it.
//
// Props: content (the typing_practice JSON), onExit(), onFinish(summary) ->
//   Promise<earned | null>, waitForSave, allowReplay, memoryKey (where to keep
//   an unfinished lesson, lib/lessonMemory.js; none = not kept).
export default function TypingPractice({ content, onExit, onFinish, waitForSave = false, allowReplay = true, memoryKey = null }) {
  const saved = useSavedLesson(memoryKey)
  const [fits] = useState(() => fingerprint(content.lines))
  const [kept] = useState(() => (saved?.fits === fits ? restoreTyping(content.lines, saved.typing) : null))
  const goal = Number.isFinite(content.goal_accuracy) ? content.goal_accuracy : DEFAULT_GOAL
  const [screen, setScreen] = useState('intro') // intro | play | results
  const [state, setState] = useState(() => kept || createTypingState(content.lines))
  const [shake, setShake] = useState(0)
  const [miss, setMiss] = useState(false) // the last press was wrong
  const [summary, setSummary] = useState(null)
  const [save, setSave] = useState({ status: 'idle', earned: null })
  const stateRef = useRef(state)
  const inputRef = useRef(null)

  const finish = useCallback(async result => {
    setSave({ status: 'saving', earned: null })
    try { setSave({ status: 'done', earned: await onFinish?.(result) ?? null }) }
    catch { setSave({ status: 'error', earned: null }) }
  }, [onFinish])

  useKeepLesson(memoryKey, () => {
    if (screen === 'intro') return undefined
    if (save.status === 'done') return null
    return { fits, typing: typingSnapshot(stateRef.current) }
  }, { onReturn: () => { if (!isDone(stateRef.current)) stateRef.current = pauseTyping(stateRef.current) } })

  const toResults = useCallback(done => {
    const sum = typingSummary(done, goal)
    setSummary(sum); setScreen('results')
    confetti({ particleCount: sum.met ? 150 : 60, spread: 100, origin: { y: 0.6 } })
    finish(sum)
  }, [goal, finish])

  const press = useCallback(key => {
    const { state: nextState, result } = pressKey(stateRef.current, key)
    if (result === 'ignored') return
    stateRef.current = nextState
    setState(nextState)
    if (result === 'wrong') setShake(s => s + 1)
    setMiss(result === 'wrong')
    feel(result === 'done' ? 'complete' : result === 'wrong' ? 'wrong' : 'tap', { quiet: result !== 'done' })
    if (result === 'done') toResults(nextState)
  }, [toResults])

  const begin = useCallback(from => {
    stateRef.current = from
    // An iPad or phone opens its keyboard only for a box focused inside the tap itself.
    flushSync(() => { setState(from); setSummary(null); setSave({ status: 'idle', earned: null }); setScreen('play') })
    inputRef.current?.focus({ preventScroll: true })
  }, [])
  const start = useCallback(() => begin(createTypingState(content.lines)), [begin, content.lines])
  const back = Boolean(kept && kept.correct + kept.wrong > 0)
  const goOn = useCallback(() => (isDone(kept) ? toResults(kept) : begin(kept)), [kept, begin, toResults])

  // Physical keys, wherever focus is.
  useEffect(() => {
    if (screen === 'results') return
    const onKey = e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (screen === 'intro') {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (back) goOn(); else start() }
        return
      }
      if (e.key.length !== 1) return // Shift, arrows, Backspace and the like
      e.preventDefault()
      press(e.key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [screen, press, start, back, goOn])

  // On-screen keyboards that do not send real key events arrive here.
  const onInput = e => {
    const text = e.target.value
    e.target.value = ''
    for (const ch of text) press(ch)
  }

  const pending = waitForSave && save.status === 'saving'
  const exitButton = <button type="button" disabled={pending} onClick={onExit} aria-label="Exit" className="shrink-0 bg-white/15 hover:bg-white/25 rounded-full w-12 h-12 text-xl font-bold">✕</button>
  const lines = state.lines

  if (screen === 'intro') return <div className={shell}>
    <div className="flex items-center px-4 py-3">{exitButton}</div>
    <div className="flex-1 flex flex-col items-center justify-center gap-5 px-6 text-center pb-10">
      <p className="text-6xl" aria-hidden="true">⌨️</p>
      <h1 className="text-4xl font-extrabold">{content.title || 'Typing'}</h1>
      {back && <WelcomeBack what="line" at={kept.line + 1} total={lines.length} finished={isDone(kept)} onKeep={goOn} onStartOver={() => begin(restartTyping(kept))} />}
      {!back && <>
      <p className="text-xl opacity-90 max-w-md">{STAGE_TIP[content.stage] || STAGE_TIP.home_row}</p>
      <p className="text-lg opacity-80">{lines.length} lines. Go slow and get them right.</p>
      <Hands target={keyFor(lines[0]?.[0])} />
      <button type="button" onClick={start} className="bg-yellow-300 text-slate-900 text-2xl font-extrabold rounded-full px-12 py-4 shadow-lg">Start</button>
      </>}
    </div>
  </div>

  if (screen === 'results') return <div className={shell}>
    <div className="flex items-center px-4 py-3">{exitButton}</div>
    <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center pb-10">
      <p className="text-6xl" aria-hidden="true">{summary.met ? '🌟' : '👍'}</p>
      <h1 className="text-4xl font-extrabold">{summary.met ? 'Great typing!' : 'Nice work!'}</h1>
      <p className="text-3xl font-black" data-testid="typing-accuracy">{summary.accuracy}% right</p>
      {summary.met
        ? summary.wpm > 0 && <p className="text-2xl" data-testid="typing-speed">Speed: {summary.wpm} words a minute</p>
        : <p className="text-xl max-w-md">Your goal is {summary.goal}% right. Go slow and look at the lit key. Speed comes later.</p>}
      {summary.tricky.length > 0 && <p className="text-lg opacity-90">Keys to practice: {summary.tricky.map(k => <kbd key={k} className="mx-1 rounded bg-white/20 px-2 py-0.5 font-mono font-bold">{keyLabel(k)}</kbd>)}</p>}
      <EarnedBanner earned={save.earned} error={save.status === 'error' ? 'Couldn’t save this step.' : null} className="text-yellow-300" />
      {pending && <p role="status">Saving…</p>}
      {save.status === 'error' && <button type="button" onClick={() => finish(summary)} className="bg-white text-slate-900 font-bold rounded-full px-6 py-2">Retry save</button>}
      <div className="flex flex-wrap justify-center gap-4">
        {allowReplay && <button type="button" disabled={pending} onClick={start} className="bg-yellow-300 text-slate-900 text-xl font-extrabold rounded-full px-8 py-3 shadow-lg">Type it again</button>}
        <button type="button" disabled={pending} onClick={onExit} className="bg-white/15 text-xl font-bold rounded-full px-8 py-3">Done</button>
      </div>
    </div>
  </div>

  const want = expectedChar(state)
  const target = keyFor(want)
  const line = lines[state.line] || ''
  const fingerName = target ? FINGERS[target.finger].name : ''

  return <div className={shell}>
    <div className="flex items-center gap-3 px-4 py-3">
      {exitButton}
      <div className="flex-1 h-4 bg-white/15 rounded-full overflow-hidden" role="progressbar" aria-label="Lines typed" aria-valuenow={state.line} aria-valuemin={0} aria-valuemax={lines.length}>
        <div className="h-full bg-yellow-300 transition-all" style={{ width: `${(state.line + state.pos / Math.max(1, line.length)) / lines.length * 100}%` }} />
      </div>
      <span className="text-lg font-bold tabular-nums">{state.line + 1} / {lines.length}</span>
      <SoundToggle onDark />
    </div>

    <main className="flex-1 w-full max-w-3xl mx-auto px-3 sm:px-4 pb-6 flex flex-col gap-4">
      <input ref={inputRef} onInput={onInput} aria-label="Type here" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
        className="absolute opacity-0 w-px h-px -z-10" />
      <div onClick={() => inputRef.current?.focus()} className="rounded-3xl bg-white text-slate-800 px-4 py-5 sm:px-8 sm:py-7 shadow-xl">
        <p key={shake} className={`font-mono text-[1.7rem] sm:text-5xl leading-relaxed tracking-wide text-center break-all ${miss ? 'animate-shake' : ''}`} data-testid="typing-line">
          {[...line].map((ch, i) => {
            const done = i < state.pos
            const current = i === state.pos
            return <span key={i} data-current={current || undefined}
              className={done ? 'text-emerald-600' : current ? `rounded-md text-slate-900 border-b-4 ${miss ? 'border-amber-500 bg-amber-200' : 'border-slate-900 bg-yellow-200'}` : 'text-slate-500'}>
              {ch === ' ' ? (current ? '\u2423' : '\u00a0') : ch}
            </span>
          })}
        </p>
        {lines[state.line + 1] && <p className="mt-2 text-center font-mono text-lg sm:text-2xl text-slate-500 truncate" aria-label="Next line">{lines[state.line + 1]}</p>}
      </div>

      <p className="text-center text-xl sm:text-2xl font-bold min-h-8" data-testid="typing-tip">
        {target && <>
          {miss && <span className="block text-lg font-semibold text-amber-300">Oops! Try that key again.</span>}
          <span className="inline-block w-4 h-4 rounded-full mr-2 align-middle" style={{ background: FINGERS[target.finger].color }} />
          {target.key === ' ' ? 'Space bar: use your thumb' : <>Press <kbd className="rounded bg-white/20 px-2 font-mono">{want}</kbd> with your {fingerName}</>}
          {target.shift && <span className="block text-lg font-semibold opacity-90">Hold the {target.shift} Shift key with your {target.shift} pinky</span>}
        </>}
      </p>

      <p className="hidden pointer-coarse:block text-center text-base font-semibold opacity-80">No keyboard? Tap the white box.</p>

      <KeyboardDiagram target={target} />
      <Hands target={target} />
    </main>
  </div>
}
