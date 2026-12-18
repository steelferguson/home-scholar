// Clue and know logic: an inference is a clue from the text plus something
// you already know. Each puzzle has three stages:
//   clue  tap the sentence that holds the clue
//   know  pick what you already know that goes with it (optional stage)
//   so    pick what you can figure out
// A "so" choice can be marked madeUp: it might sound fine, but no clue in
// the text points to it. Wrong taps only wiggle; after two misses on a stage
// the widget points at the answer, so a child is never locked out.
import { checkSentences, checkIndexes, checkChoices, indexes } from './text.js'

export const REVEAL_AFTER = 2

export function initClues(props = {}) {
  const n = Array.isArray(props.puzzles) ? props.puzzles.length : 0
  return { at: 0, stage: 'clue', misses: 0, finished: 0, n, clue: null, last: null }
}

const firstStage = 'clue'
const stageAfterClue = puzzle => (puzzle?.know ? 'know' : 'so')

export function tapClue(state, i, props = {}) {
  const p = props.puzzles?.[state.at]
  if (!p || state.stage !== 'clue') return state
  if (indexes(p.clue).includes(i)) return { ...state, stage: stageAfterClue(p), misses: 0, clue: i, last: { ok: true, stage: 'clue', choice: i } }
  return { ...state, misses: state.misses + 1, last: { ok: false, stage: 'clue', choice: i } }
}

export function pickKnow(state, c, props = {}) {
  const p = props.puzzles?.[state.at]
  if (!p?.know || state.stage !== 'know') return state
  if (c === p.know.answer) return { ...state, stage: 'so', misses: 0, last: { ok: true, stage: 'know', choice: c } }
  return { ...state, misses: state.misses + 1, last: { ok: false, stage: 'know', choice: c } }
}

export function pickSo(state, c, props = {}) {
  const p = props.puzzles?.[state.at]
  if (!p || state.stage !== 'so') return state
  if (c === p.so.answer) {
    return { ...state, at: state.at + 1, stage: firstStage, misses: 0, finished: state.finished + 1, clue: null, last: { ok: true, stage: 'so', choice: c, item: state.at } }
  }
  const madeUp = (p.madeUp || []).includes(c)
  return { ...state, misses: state.misses + 1, last: { ok: false, stage: 'so', choice: c, madeUp } }
}

export const revealing = state => state.misses >= 2
export const allDone = state => state.n > 0 && state.finished >= state.n

export const goalTypes = ['done', 'count']
export function goalMet(goal, state) {
  if (!Number.isInteger(state?.finished) || !Number.isInteger(state?.n)) return false
  if (goal?.type === 'done') return allDone(state)
  if (goal?.type === 'count') return state.finished >= goal.value
  return false
}

export function validate(props = {}) {
  const errors = []
  const count = checkSentences(errors, props.sentences)
  if (props.title !== undefined && (typeof props.title !== 'string' || !props.title.trim())) errors.push('title must be text')
  const puzzles = props.puzzles
  if (!Array.isArray(puzzles) || puzzles.length < 1 || puzzles.length > 3) { errors.push('puzzles must be 1 to 3 puzzles'); return errors }
  puzzles.forEach((p, i) => {
    const where = `puzzle ${i + 1}`
    if (typeof p?.ask !== 'string' || !p.ask.trim()) errors.push(`${where} needs ask`)
    checkIndexes(errors, p?.clue, count, `${where} clue`)
    if (p?.know !== undefined) checkChoices(errors, p.know?.choices, p.know?.answer, `${where} know`)
    checkChoices(errors, p?.so?.choices, p?.so?.answer, `${where} so`)
    const madeUp = p?.madeUp ?? []
    if (!Array.isArray(madeUp) || madeUp.some(m => !Number.isInteger(m) || m < 0 || m >= (p?.so?.choices?.length ?? 0) || m === p?.so?.answer)) {
      errors.push(`${where} madeUp must list wrong "so" choices`)
    }
  })
  return errors
}
