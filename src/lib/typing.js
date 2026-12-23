// Typing practice (lesson_type 'typing_practice'). Pure logic: the keyboard
// map with the finger for each key, a typing session, accuracy and speed.

import { isCount } from './lessonMemory.js'

export const STAGES = ['home_row', 'top_row', 'bottom_row', 'words', 'sentences']
export const DEFAULT_GOAL = 90

// Fingers, left pinky to right pinky, plus the thumbs for the space bar.
// Colors mirror across hands, as most typing charts do.
export const FINGERS = {
  lp: { name: 'left pinky', hand: 'left', color: '#a855f7' },
  lr: { name: 'left ring finger', hand: 'left', color: '#3b82f6' },
  lm: { name: 'left middle finger', hand: 'left', color: '#22c55e' },
  li: { name: 'left pointer finger', hand: 'left', color: '#f97316' },
  ri: { name: 'right pointer finger', hand: 'right', color: '#f97316' },
  rm: { name: 'right middle finger', hand: 'right', color: '#22c55e' },
  rr: { name: 'right ring finger', hand: 'right', color: '#3b82f6' },
  rp: { name: 'right pinky', hand: 'right', color: '#a855f7' },
  th: { name: 'thumb', hand: 'both', color: '#ec4899' },
}

// Rows as drawn on screen. Each entry: [key, finger].
export const ROWS = [
  [['q', 'lp'], ['w', 'lr'], ['e', 'lm'], ['r', 'li'], ['t', 'li'], ['y', 'ri'], ['u', 'ri'], ['i', 'rm'], ['o', 'rr'], ['p', 'rp']],
  [['a', 'lp'], ['s', 'lr'], ['d', 'lm'], ['f', 'li'], ['g', 'li'], ['h', 'ri'], ['j', 'ri'], ['k', 'rm'], ['l', 'rr'], [';', 'rp']],
  [['z', 'lp'], ['x', 'lr'], ['c', 'lm'], ['v', 'li'], ['b', 'li'], ['n', 'ri'], ['m', 'ri'], [',', 'rm'], ['.', 'rr'], ['/', 'rp']],
]

export const KEY_FINGER = Object.fromEntries([...ROWS.flat(), [' ', 'th']])
export const HOME_KEYS = new Set(['a', 's', 'd', 'f', 'j', 'k', 'l', ';'])

// What a character needs: its key, its finger, and for a capital the Shift
// key on the OTHER hand (left-hand letter, right Shift; and back).
export function keyFor(char) {
  if (char === undefined || char === null) return null
  const lower = char.toLowerCase()
  const finger = KEY_FINGER[lower]
  if (!finger) return null
  const capital = char !== lower
  const shift = capital ? (FINGERS[finger].hand === 'left' ? 'right' : 'left') : null
  return { key: lower, finger, shift }
}

export const fingerFor = char => keyFor(char)?.finger ?? null

// Typed characters: space, letters, and the punctuation the lessons use.
// Phones and some layouts send curly quotes or a non-breaking space.
export function normalizeKey(key) {
  if (key === '\u00a0') return ' '
  if (key === '\u2019' || key === '\u2018') return "'"
  return key
}

export function createTypingState(lines) {
  return { lines: (lines || []).filter(l => typeof l === 'string' && l.length > 0), line: 0, pos: 0, correct: 0, wrong: 0, startedAt: null, endedAt: null, missed: {} }
}

export const isDone = state => state.line >= state.lines.length
export const expectedChar = state => (isDone(state) ? null : state.lines[state.line][state.pos])

// One key press. A wrong key counts against accuracy and does not advance.
// Returns the new state and what happened: 'right' | 'wrong' | 'line' (a line
// finished) | 'done' (the last line finished) | 'ignored'.
export function pressKey(state, rawKey, now = Date.now()) {
  if (isDone(state) || typeof rawKey !== 'string' || rawKey.length !== 1) return { state, result: 'ignored' }
  const key = normalizeKey(rawKey)
  const want = expectedChar(state)
  if (offsetOf(state) < (state.far || 0)) return retype(state, key === want)
  const startedAt = state.startedAt ?? now
  if (key !== want) {
    return { state: { ...state, startedAt, wrong: state.wrong + 1, missed: { ...state.missed, [want]: (state.missed[want] || 0) + 1 }, lastAt: now }, result: 'wrong' }
  }
  const { line, pos, result } = advance(state)
  return { state: { ...state, startedAt, line, pos, correct: state.correct + 1, lastAt: now, endedAt: result === 'done' ? now : state.endedAt }, result }
}

function advance({ lines, line, pos }) {
  if (pos + 1 < lines[line].length) return { line, pos: pos + 1, result: 'right' }
  return { line: line + 1, pos: 0, result: line + 1 >= lines.length ? 'done' : 'line' }
}

// ---- Coming back to a lesson (rules in lib/lessonMemory.js) ----
// How many letters lie before where he is.
export const offsetOf = state => state.lines.slice(0, state.line).reduce((n, l) => n + l.length, 0) + state.pos

// Letters he typed before he tapped Start over move along but count for
// nothing, right or wrong: the first time he typed them is the one that counts.
function retype(state, right) {
  if (!right) return { state, result: 'wrong' }
  const { line, pos, result } = advance(state)
  return { state: { ...state, line, pos }, result }
}
export const restartTyping = state => ({ ...pauseTyping(state), line: 0, pos: 0, far: Math.max(state.far || 0, offsetOf(state)) })

// Stop the clock at his last key; the next key starts it again. Time away
// from the lesson never makes him slower.
export function pauseTyping(state) {
  if (state.startedAt == null) return state
  return { ...state, ms: (state.ms || 0) + Math.max(0, (state.endedAt ?? state.lastAt ?? state.startedAt) - state.startedAt), startedAt: null, endedAt: null, lastAt: null }
}

export function typingSnapshot(state) {
  const { line, pos, correct, wrong, missed, ms = 0, far = 0 } = pauseTyping(state)
  return { line, pos, correct, wrong, missed, ms, far }
}
export function restoreTyping(lines, saved) {
  try {
    const { line, pos, correct, wrong, missed, ms, far } = saved
    const fresh = createTypingState(lines)
    const length = fresh.lines[line]?.length ?? 1 // past the last line: finished
    const fits = isCount(line, fresh.lines.length) && isCount(pos, length - 1) && [correct, wrong, far].every(n => isCount(n)) && Number.isFinite(ms) && ms >= 0
      && Object.values(missed).every(n => isCount(n))
    return fits ? { ...fresh, line, pos, correct, wrong, missed: { ...missed }, ms, far } : null
  } catch { return null }
}

// Share of presses that were right, 0 to 100 (whole number).
export function accuracy(state) {
  const presses = state.correct + state.wrong
  return presses ? Math.round(state.correct / presses * 100) : 100
}

// Words a minute, counting five characters as a word (the usual measure).
export function wordsPerMinute(chars, ms) {
  if (!ms || ms <= 0 || !chars) return 0
  return Math.round(chars / 5 / (ms / 60000))
}

export function typingSummary(state, goal = DEFAULT_GOAL) {
  const acc = accuracy(state)
  const ms = (state.ms || 0) + (state.startedAt != null && state.endedAt != null ? state.endedAt - state.startedAt : 0)
  const met = acc >= goal
  // Keys missed twice or more are worth naming; a single slip is not.
  const tricky = Object.entries(state.missed).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k)
  return { accuracy: acc, goal, met, wpm: met ? wordsPerMinute(state.correct, ms) : null, correct: state.correct, wrong: state.wrong, tricky }
}

// Content checks shared with the content test: which characters a line may
// use once a set of keys has been learned. Capitals need 'shift' learned.
export function charsAllowed(line, learned) {
  const bad = []
  for (const ch of line) {
    if (ch === ' ') continue
    const lower = ch.toLowerCase()
    if (!learned.has(lower)) bad.push(ch)
    else if (ch !== lower && !learned.has('shift')) bad.push(ch)
  }
  return bad
}

export const keyLabel = char => (char === ' ' ? 'space' : char)
