// Proof finder logic. A short text the child reads, then one of two jobs:
// - find: a question is asked; tap the sentence that proves the answer.
// - sort: one statement at a time; is it IN the text, or NOT in the text
//   (made up, or the text does not say)?
// Wrong taps only wiggle. After two misses on one item the widget points at
// the answer (reveal), so a child can never be locked out.
import { checkSentences, checkIndexes, indexes } from './text.js'

export const MODES = ['find', 'sort']
export const BINS = [
  { id: 'in', label: 'In the text', emoji: '📖' },
  { id: 'out', label: 'Not in the text', emoji: '💭' },
]
export const REVEAL_AFTER = 2

export const itemsFor = (props = {}) => ((props.mode ?? 'find') === 'sort' ? props.statements : props.questions) || []

export function initProof(props = {}) {
  return { at: 0, misses: 0, finished: 0, n: itemsFor(props).length, last: null, found: [] }
}

const finish = (state, last) => ({ ...state, at: state.at + 1, misses: 0, finished: state.finished + 1, last })

// find mode: tap sentence i for the current question.
export function tapSentence(state, i, props = {}) {
  const q = itemsFor(props)[state.at]
  if (!q || (props.mode ?? 'find') !== 'find') return state
  if (indexes(q.proof).includes(i)) return { ...finish(state, { ok: true, item: state.at, sentence: i }), found: [...state.found, i] }
  return { ...state, misses: state.misses + 1, last: { ok: false, item: state.at, sentence: i } }
}

// sort mode: put the current statement in bin 'in' or 'out'.
export function sortStatement(state, bin, props = {}) {
  const s = itemsFor(props)[state.at]
  if (!s || props.mode !== 'sort' || !['in', 'out'].includes(bin)) return state
  const right = s.inText ? 'in' : 'out'
  if (bin === right) return { ...finish(state, { ok: true, item: state.at, bin }), found: s.inText ? [...state.found, ...indexes(s.proof)] : state.found }
  return { ...state, misses: state.misses + 1, last: { ok: false, item: state.at, bin } }
}

export const revealing = state => state.misses >= REVEAL_AFTER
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
  const mode = props.mode ?? 'find'
  if (!MODES.includes(mode)) { errors.push(`mode must be one of ${MODES.join(', ')}`); return errors }
  if (props.title !== undefined && (typeof props.title !== 'string' || !props.title.trim())) errors.push('title must be text')
  if (mode === 'find') {
    const qs = props.questions
    if (!Array.isArray(qs) || qs.length < 1 || qs.length > 4) errors.push('questions must be 1 to 4 questions')
    else qs.forEach((q, i) => {
      if (typeof q?.ask !== 'string' || !q.ask.trim()) errors.push(`question ${i + 1} needs ask`)
      checkIndexes(errors, q?.proof, count, `question ${i + 1} proof`)
      if (q?.answer !== undefined && (typeof q.answer !== 'string' || !q.answer.trim())) errors.push(`question ${i + 1} answer must be text`)
    })
  } else {
    const ss = props.statements
    if (!Array.isArray(ss) || ss.length < 2 || ss.length > 8) errors.push('statements must be 2 to 8 statements')
    else {
      ss.forEach((s, i) => {
        if (typeof s?.text !== 'string' || !s.text.trim()) errors.push(`statement ${i + 1} needs text`)
        if (typeof s?.inText !== 'boolean') errors.push(`statement ${i + 1} needs inText true or false`)
        if (s?.inText) checkIndexes(errors, s.proof, count, `statement ${i + 1} proof`)
        else if (s?.proof !== undefined) errors.push(`statement ${i + 1} is not in the text, so it has no proof`)
        if (s?.why !== undefined && (typeof s.why !== 'string' || !s.why.trim())) errors.push(`statement ${i + 1} why must be text`)
      })
      if (!ss.some(s => s?.inText === true) || !ss.some(s => s?.inText === false)) errors.push('statements need some in the text and some not')
    }
  }
  return errors
}
