// Mind Quest as a kid lesson (lesson_type 'cog_practice'). Pure logic only:
// building a set from the reasoning engine in lib/cog, running it, and folding
// the result back into the child's stored progress. Uses only the engine's
// public API (generateItem, IMPLEMENTED, SUBTESTS, progress helpers), so the
// engine can grow new levels and subtests without this file changing.
import { generateItem, IMPLEMENTED, SUBTESTS } from './cog/index.js'
import { createProgress, recordAttempt, settleBite } from './cog/progress.js'
import { clampLevel } from './cog/levels.js'
import { hashString } from './cog/rng.js'
import { fingerprint, isCount } from './lessonMemory.js'

export const DEFAULT_QUESTIONS = 8
export const MAX_QUESTIONS = 20
// A miss brings back one fresh item of the same kind at the end of the set
// ("try another like it"), at most this many per set.
export const MAX_EXTRA = 3

// Kid names and a one-line "how it works" for each subtest. A subtest the
// engine adds later still plays with its engine label and a generic line.
export const KID_SUBTESTS = {
  number_series: { name: 'Number Patterns', icon: '🔢', how: 'Look at how the numbers change. What number comes next?' },
  verbal_analogies: { name: 'Word Pairs', icon: '🔗', how: 'The first two words go together. Find the word that goes with the third word in the same way.' },
  figure_matrices: { name: 'Picture Puzzles', icon: '🧩', how: 'Look at how the top picture changes going across. Make the bottom picture change the same way.' },
  verbal_classification: { name: 'Word Families', icon: '🏷️', how: 'Three words belong to the same family. Which word belongs with them?' },
  sentence_completion: { name: 'Finish the Sentence', icon: '✏️', how: 'Read the sentence. Which word fits best in the blank?' },
  number_analogies: { name: 'Number Pairs', icon: '➡️', how: 'Each pair follows the same rule. Find the rule, then finish the last pair.' },
  number_puzzles: { name: 'Number Puzzles', icon: '⚖️', how: 'Find the number that makes both sides equal.' },
  figure_classification: { name: 'Shape Families', icon: '🔷', how: 'Three shapes are alike in one way. Which answer is alike in the same way?' },
  paper_folding: { name: 'Paper Folding', icon: '📄', how: 'The paper is folded, then punched. Which picture shows it opened up?' },
}

export function kidSubtest(subtest) {
  return KID_SUBTESTS[subtest] || { name: SUBTESTS[subtest]?.label || 'Puzzle', icon: '🧠', how: 'Find the answer that fits the pattern.' }
}

// Engine explanations are written for older kids and use a long dash as a
// joiner. House rule: no long dash on screen, so it becomes a comma.
export function kidExplain(text) {
  if (!text) return ''
  return String(text).replace(/\s*\u2014\s*/g, ', ')
}

// Subtests the content asks for that this engine can generate. Unknown ones
// are dropped (newer content on an older app); none left means all of them.
export function playableSubtests(subtests) {
  const known = (Array.isArray(subtests) ? subtests : []).filter(s => IMPLEMENTED.includes(s))
  return known.length ? [...new Set(known)] : [...IMPLEMENTED]
}

export function questionCount(content) {
  const n = Number(content?.questions)
  return Number.isInteger(n) && n > 0 ? Math.min(n, MAX_QUESTIONS) : DEFAULT_QUESTIONS
}

// The level for one subtest: the lesson's fixed level when it gives one, else
// the child's stored level for that subtest, else 1.
export function levelFor(content, subtest, levels) {
  if (Number.isFinite(content?.level)) return clampLevel(content.level)
  const stored = levels?.[subtest]
  return Number.isFinite(stored) ? clampLevel(stored) : 1
}

// Seeds come from the set seed and the slot, and skip items already used, so
// one set never shows the same item twice.
function freshItem(subtest, level, seedKey, used) {
  for (let tries = 0; tries < 40; tries++) {
    const item = generateItem(subtest, level, hashString(`${seedKey}:${tries}`) % 1000000)
    if (!used.has(item.id)) { used.add(item.id); return item }
  }
  const item = generateItem(subtest, level, hashString(`${seedKey}:last`) % 1000000)
  used.add(item.id)
  return item
}

// The set: subtests take turns (round robin), so a mixed set never runs one
// kind three times in a row.
export function buildPracticeSet(content, { levels = null, seed = 0 } = {}) {
  const subtests = playableSubtests(content?.subtests)
  const count = questionCount(content)
  const used = new Set()
  return Array.from({ length: count }, (_, i) => {
    const subtest = subtests[i % subtests.length]
    return freshItem(subtest, levelFor(content, subtest, levels), `cogset:${seed}:${i}`, used)
  })
}

// A running set. Mutable on purpose, like the reading and math sessions: the
// player bumps a counter to re-render after each call. restart() shows the
// same puzzles again from the top; a puzzle's first answer is the one that
// counts, so it is recorded once and never brings back a second extra.
export function createCogSession(items, { seed = 0, maxExtra = MAX_EXTRA } = {}) {
  const queue = items.map(item => ({ item, extra: false }))
  const used = new Set(items.map(i => i.id))
  const results = []
  let index = 0
  let extras = 0
  const session = {
    get current() { return queue[index]?.item ?? null },
    get isExtra() { return Boolean(queue[index]?.extra) },
    get index() { return index },
    get total() { return queue.length },
    get done() { return index >= queue.length },
    // Record an answer. A miss queues one fresh item of the same kind.
    answer(choiceIndex, seconds = 0) {
      const entry = queue[index]
      if (!entry) return null
      const correct = choiceIndex === entry.item.answer
      if (index < results.length) return { correct, answer: entry.item.answer } // seen before a start over
      results.push({ item: entry.item, choiceIndex, correct, seconds, extra: entry.extra })
      if (!correct && extras < maxExtra) {
        extras++
        const { subtest, level } = entry.item
        queue.push({ item: freshItem(subtest, level, `cogextra:${seed}:${extras}`, used), extra: true })
      }
      return { correct, answer: entry.item.answer }
    },
    next() { if (index < queue.length) index++ },
    get started() { return results.length > 0 },
    restart() { index = 0 },
    // `open`: the puzzle on screen is answered and only its Next is missing.
    snapshot(open = false) {
      return { items: fingerprint(items.map(i => i.id)), answers: results.map(r => [r.choiceIndex, r.seconds]), index: index + (open ? 1 : 0) }
    },
    summary() {
      const main = results.filter(r => !r.extra)
      return {
        correct: results.filter(r => r.correct).length,
        answered: results.length,
        firstSet: main.filter(r => r.correct).length,
        firstSetTotal: main.length,
        bySubtest: Object.fromEntries([...new Set(results.map(r => r.item.subtest))].map(s => {
          const rs = results.filter(r => r.item.subtest === s)
          return [s, { correct: rs.filter(r => r.correct).length, total: rs.length }]
        })),
        attempts: results.map(r => ({
          subtest: r.item.subtest, itemId: r.item.id, level: r.item.level, correct: r.correct,
          seconds: r.seconds, targetSeconds: r.item.targetSeconds,
        })),
      }
    },
  }
  return session
}

// The session a snapshot came from, over the same `items` (rebuilt from the
// saved seed and levels): the answers are given again, which also brings back
// the same extras. Null when it does not fit; then the set starts fresh.
export function restoreCogSession(items, saved, options) {
  try {
    if (!items.length || saved.items !== fingerprint(items.map(i => i.id)) || !isCount(saved.index)) return null
    const session = createCogSession(items, options)
    for (const [choice, seconds] of saved.answers) {
      if (!isCount(choice) || !Number.isFinite(seconds) || !session.answer(choice, seconds)) return null
      session.next()
    }
    if (saved.index > saved.answers.length) return null
    session.restart()
    for (let i = 0; i < saved.index; i++) session.next()
    return session
  } catch { return null }
}

// Stored progress from the database may be missing, from an older engine (no
// row for a newer subtest) or damaged. Anything unusable starts fresh at 1.
export function normalizeProgress(raw, startLevel = 1) {
  const base = createProgress(startLevel)
  if (!raw || typeof raw !== 'object' || !raw.levels || typeof raw.levels !== 'object') return base
  const out = { ...base, bites: Number.isInteger(raw.bites) ? raw.bites : 0 }
  for (const key of ['levels', 'history', 'recent', 'seen']) out[key] = { ...base[key] }
  for (const subtest of Object.keys(base.levels)) {
    if (Number.isFinite(raw.levels[subtest])) out.levels[subtest] = clampLevel(raw.levels[subtest])
    if (Array.isArray(raw.history?.[subtest])) out.history[subtest] = raw.history[subtest]
    if (Array.isArray(raw.recent?.[subtest])) out.recent[subtest] = raw.recent[subtest]
    if (typeof raw.seen?.[subtest] === 'boolean') out.seen[subtest] = raw.seen[subtest]
  }
  return out
}

// Fold one finished set into progress: every attempt, then one settle (levels
// move only between sets, never mid-set).
export function applySetResult(progress, attempts) {
  let next = normalizeProgress(progress)
  for (const attempt of attempts || []) {
    if (!next.history[attempt.subtest]) continue // a subtest this engine does not track
    next = recordAttempt(next, attempt)
  }
  return settleBite(next)
}

export function cheerFor(summary) {
  const share = summary.answered ? summary.correct / summary.answered : 0
  if (share >= 0.85) return 'Super thinking!'
  if (share >= 0.6) return 'Great thinking!'
  return 'Good work!'
}
