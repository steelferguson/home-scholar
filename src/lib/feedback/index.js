import { EVENTS, STREAK_TOP } from './events.js'
import { createSoundEngine } from './engine.js'
import { getSettings, soundOn, subscribe } from './settings.js'
import { haptic } from './haptics.js'
import { registerShellVoice } from './shellVoice.js'
import { isSpeaking } from '../speech.js'

// Sound and touch feedback for the kid screens. The whole API is one line at
// the moment something happens:
//   feel('complete')      any event in events.js
//   feelAnswer(true | false)    a graded answer; counts right ones in a row
// See docs/FEEL.md. Never throws and never blocks.

const page = typeof window !== 'undefined' && typeof document !== 'undefined' ? window : null

export const engine = createSoundEngine({
  makeContext: () => { const Audio = page?.AudioContext || page?.webkitAudioContext; return Audio ? new Audio() : null },
  speaking: isSpeaking,
  volume: () => getSettings().volume,
})

let asked = [] // what this moment asked for: { name, options }
let handled = false // the tap under way already has its own feedback
let inARow = 0

// Everything asked for by one tap is settled together, right after its
// handlers ran: the biggest moment wins, so a key tick, a right answer and
// "lesson finished" in the same instant are one sound and one buzz. It also
// means a handler that starts speaking keeps the sound quiet.
function settle() {
  const batch = asked
  asked = []
  const rank = Math.max(...batch.map(b => EVENTS[b.name].rank))
  const winners = batch.filter(b => EVENTS[b.name].rank === rank)
  const last = winners.at(-1)
  if (!last.options.quiet) haptic(EVENTS[last.name].haptic)
  if (soundOn()) for (const { name, options } of rank === 2 ? winners : [last]) engine.play(name, options)
}

export function feel(name, options = {}) {
  if (!EVENTS[name]) return
  handled = true
  if (EVENTS[name].rank > 0 && asked.some(b => b.name === name)) return // the same moment, asked twice
  if (name === 'complete') inARow = 0
  asked.push({ name, options })
  if (asked.length === 1) queueMicrotask(settle)
  page?.dispatchEvent?.(new CustomEvent('hs-feedback', { detail: { name, ...options } })) // for tests
}

export function feelAnswer(correct) {
  if (!correct) { inARow = 0; feel('wrong'); return }
  inARow++
  if (inARow === 1) feel('correct')
  else feel('streak', { step: Math.min(inARow - 1, STREAK_TOP) })
}

export const resetStreak = () => { inARow = 0 }

// A kid widget reported a change. Every widget keeps its last wrong tap in its
// state, in one of a few shapes; reaching the goal is a right answer.
export function widgetMoved(state, reachedGoal) {
  if (reachedGoal) feel('correct')
  else if (widgetMissed(state)) feel('wrong')
}
export function widgetMissed(state) {
  if (!state || typeof state !== 'object') return false
  const { last, wrong } = state
  if (last && typeof last === 'object' && (last.ok === false || last.right === false || last.action === 'too-much')) return true
  if (Array.isArray(wrong)) return wrong.length > 0 && !state.solved
  return state.lastWrong === true || typeof wrong === 'string' || typeof wrong === 'number'
}

// Money really paid: once per award, however often its banner is drawn.
const paid = new WeakSet()
export function moneyEarned(award) {
  if (!award || !(award.cents > 0) || paid.has(award)) return
  paid.add(award)
  feel('coin')
}

// A moment that shows for the rest of the day or week (a lit streak, a badge)
// but should be heard once on this device.
const ONCE_KEY = 'hs-feedback-heard'
export function feelOnce(key, name) {
  try {
    const heard = JSON.parse(localStorage.getItem(ONCE_KEY) || '[]')
    const list = Array.isArray(heard) ? heard : []
    if (list.includes(key)) return
    localStorage.setItem(ONCE_KEY, JSON.stringify([...list, key].slice(-40)))
  } catch { return } // cannot remember it, so do not repeat it on every visit
  feel(name)
}

// Every plain button on a child's screen ticks by itself, so players only
// speak up for the moments that mean something. A tap whose own handler gave
// feedback (or a keypad key, which acts on touch down) does not tick again.
let ticking = false
export const setTapTicks = on => { ticking = Boolean(on) }
const parentScreen = () => page.location.pathname.startsWith('/parent')

// Which tick, decided on the way in: by the way out the screen may have moved
// on and the button be gone or locked.
let tick = null
function beforeClick(event) {
  const target = event.target?.closest?.('button, a[href], [role=button], summary')
  const usable = target && !target.disabled && target.getAttribute('aria-disabled') !== 'true'
  tick = !ticking || !usable || parentScreen() ? null : target.hasAttribute('aria-pressed') ? 'select' : 'tap'
}
function afterClick() {
  if (tick && !handled) feel(tick)
  tick = null
  handled = false
}

if (page) {
  const wake = () => { if (soundOn()) engine.unlock() }
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(type, wake, { capture: true, passive: true })
  document.addEventListener('pointerdown', () => { handled = false }, { capture: true, passive: true })
  document.addEventListener('click', beforeClick, { capture: true, passive: true })
  document.addEventListener('click', afterClick)
  document.addEventListener('visibilitychange', () => { if (document.hidden) engine.sleep(); else if (soundOn()) engine.wake() })
  subscribe(() => { if (!soundOn()) engine.silence() })
  registerShellVoice()
}
