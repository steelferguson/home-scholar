// Math Facts: single-digit addition (0+0..9+9) and the matching subtraction
// (0-0..18-9). `max` lowers the top number for younger kids (5 gives 0+0..5+5). A set is 20 fresh questions; facts a child misses come back
// more often. Pure functions so the rules can be unit tested.
//
// Second grade options, all opt-in through content JSON fields (lessons that
// leave them out behave exactly as before):
//   max_sum / min_sum  facts within 20: sums (and subtraction minuends) up to max_sum
//   operation          multiplication | division | mixed_muldiv, with `tables`
//   strategy           a named subset of facts plus a hint shown after a miss
//   form: "missing"    7 + _ = 12 questions, recorded against the same fact key
// Keys: "3+4" and "7-4" as always, "3x4" and "12/4" for times and division.
import { isCount, isIndexList } from './lessonMemory.js'

export const SET_SIZE = 20
export const DECK_SLUG = 'math-facts'
export const FAST_MS = 4000 // a first-try right answer quicker than this is "fast"
export const FAST_DAYS = 3 // fast on this many different days makes a fact fast

const MULDIV = ['multiplication', 'division', 'mixed_muldiv']
const SIGNS = { '+': '+', '-': '-', x: '×', '/': '÷' }
export const signOf = op => SIGNS[op] || op

export function allFacts(operation, max, { maxSum, minSum, tables } = {}) {
  if (MULDIV.includes(operation)) return mulDivFacts(operation, tables, max ?? 10)
  const top = max ?? maxSum ?? 9
  const facts = []
  for (let a = 0; a <= top; a++) for (let b = 0; b <= top; b++) {
    if (maxSum != null && a + b > maxSum) continue
    if (minSum != null && a + b < minSum) continue
    if (operation !== 'subtraction') facts.push({ key: `${a}+${b}`, a, b, op: '+', answer: a + b })
    if (operation !== 'addition') facts.push({ key: `${a + b}-${b}`, a: a + b, b, op: '-', answer: a })
  }
  return facts
}

// Times tables include both orders (2x7 and 7x2). Division by a table is the
// inverse (14/2 = 7); dividing by zero never comes up.
function mulDivFacts(operation, tables, top) {
  const list = Array.isArray(tables) && tables.length ? tables : Array.from({ length: 11 }, (_, i) => i)
  const facts = new Map()
  const add = fact => { if (!facts.has(fact.key)) facts.set(fact.key, fact) }
  if (operation !== 'division') for (const t of list) for (let n = 0; n <= top; n++) {
    add({ key: `${t}x${n}`, a: t, b: n, op: 'x', answer: t * n })
    add({ key: `${n}x${t}`, a: n, b: t, op: 'x', answer: n * t })
  }
  if (operation !== 'multiplication') for (const t of list) if (t !== 0) for (let n = 0; n <= top; n++) {
    add({ key: `${t * n}/${t}`, a: t * n, b: t, op: '/', answer: n })
  }
  return [...facts.values()]
}

// ---- Strategy sets: each is a pure filter over the facts plus a hint ----
// For subtraction, a is the whole, b is taken away, answer is what is left.
const STRATEGY_FILTERS = {
  plus0and1: f => f.op === '+' ? [0, 1].includes(f.a) || [0, 1].includes(f.b) : f.op === '-' && [0, 1].includes(f.b),
  doubles: f => f.op === '+' ? f.a === f.b : f.op === '-' && f.b === f.answer,
  near_doubles: f => f.op === '+' ? Math.abs(f.a - f.b) === 1 : f.op === '-' && Math.abs(f.b - f.answer) === 1,
  make_ten: f => f.op === '+' ? f.a <= 9 && f.b <= 9 && f.answer >= 10 : f.op === '-' && f.a > 10 && f.b <= 9 && f.answer < 10,
  plus9: f => f.op === '+' ? f.a === 9 || f.b === 9 : f.op === '-' && f.b === 9 && f.a >= 10,
  plus10: f => f.op === '+' ? f.a === 10 || f.b === 10 : f.op === '-' && f.b === 10,
  fact_family: () => true,
}
export const STRATEGIES = Object.keys(STRATEGY_FILTERS)

// Unknown strategies (newer content) leave the facts alone, and so does a
// filter that would leave nothing to practice.
export function applyStrategy(facts, strategy) {
  const keep = STRATEGY_FILTERS[strategy]
  if (!keep) return facts
  const kept = facts.filter(keep)
  return kept.length ? kept : facts
}

export function factsFor(content = {}) {
  const facts = allFacts(content.operation, content.max, { maxSum: content.max_sum, minSum: content.min_sum, tables: content.tables })
  return content.strategy ? applyStrategy(facts, content.strategy) : facts
}

// Short kid-facing sentence shown with the right answer after a miss.
export function strategyHint(fact, strategy) {
  if (!fact || !STRATEGY_FILTERS[strategy]?.(fact)) return null
  const { a, b, op, answer } = fact
  const plus = op === '+'
  if (strategy === 'plus0and1') {
    if (plus) return a === 0 || b === 0 ? 'Adding 0 keeps the number the same.' : 'Plus 1 is the next number when you count.'
    return b === 0 ? 'Taking away 0 keeps the number the same.' : 'Minus 1 is the number just before.'
  }
  if (strategy === 'doubles') return plus ? `Doubles! ${a} and ${b} make ${answer}.` : `${b} + ${b} = ${a}, so ${a} - ${b} = ${answer}.`
  if (strategy === 'near_doubles') {
    if (plus) { const small = Math.min(a, b); return `${small} + ${small} = ${small * 2}, and 1 more is ${answer}.` }
    return `${b} + ${b} = ${b * 2}. ${a} is 1 ${answer < b ? 'less' : 'more'}, so the answer is ${answer}.`
  }
  if (strategy === 'make_ten') {
    if (plus) {
      const big = Math.max(a, b), small = Math.min(a, b)
      if (answer === 10) return `${a} and ${b} make 10.`
      return `${big} and ${10 - big} make 10, then ${small - (10 - big)} more: ${answer}.`
    }
    const first = a - 10
    return `${a} take away ${first} is 10, then take away ${b - first} more: ${answer}.`
  }
  if (strategy === 'plus9') {
    if (plus) { const other = a === 9 ? b : a; return `${other} + 10 = ${other + 10}, then 1 less is ${answer}.` }
    return `${a} - 10 = ${a - 10}, then 1 more is ${answer}.`
  }
  if (strategy === 'plus10') {
    if (!plus) return `${a} take away 10 leaves ${answer}.`
    const other = a === 10 ? b : a
    return other === 10 ? `${a} + ${b} is 2 tens: ${answer}.` : `${a} + ${b} is 1 ten and ${other} ones: ${answer}.`
  }
  // fact_family: point at the partner fact
  if (op === '+') return `${a} + ${b} = ${answer}, so ${answer} - ${b} = ${a}.`
  if (op === '-') return `${answer} + ${b} = ${a}, so ${a} - ${b} = ${answer}.`
  if (op === 'x') {
    if (b !== 0) return `${a} × ${b} = ${answer}, so ${answer} ÷ ${b} = ${a}.`
    return a !== 0 ? `${a} × 0 = 0, so 0 ÷ ${a} = 0.` : '0 times any number is 0.'
  }
  return `${answer} × ${b} = ${a}, so ${a} ÷ ${b} = ${answer}.`
}

// Fact families: 8+5, 5+8, 13-5, 13-8 share one key (and 3x4, 4x3, 12/3, 12/4).
export function familyKey(fact) {
  const [x, y] = fact.op === '+' || fact.op === 'x' ? [fact.a, fact.b] : [fact.answer, fact.b]
  return `${fact.op === '+' || fact.op === '-' ? 'as' : 'md'}:${Math.min(x, y)},${Math.max(x, y)}`
}
const OP_ORDER = { '+': 0, x: 0, '-': 1, '/': 1 }

// Like buildSet, but picks whole families and asks their facts back to back.
export function buildFamilySet(facts, stats = {}, size = SET_SIZE, rng = Math.random) {
  const groups = new Map()
  for (const fact of facts) { const key = familyKey(fact); groups.set(key, [...groups.get(key) || [], fact]) }
  const pool = [...groups.values()].map(members => ({
    members: members.sort((p, q) => OP_ORDER[p.op] - OP_ORDER[q.op] || p.a - q.a),
    weight: Math.max(...members.map(fact => factWeight(stats[fact.key]))),
  }))
  const set = []
  while (set.length < size && pool.length) {
    const total = pool.reduce((sum, item) => sum + item.weight, 0)
    let roll = rng() * total
    let index = pool.findIndex(item => (roll -= item.weight) < 0)
    if (index < 0) index = pool.length - 1
    set.push(...pool.splice(index, 1)[0].members)
  }
  return set.slice(0, size)
}

// ---- Question forms ----
// "missing" hides a, b or the result (blank 'a' | 'b' | 'c'). The question
// keeps the fact's key so stats land on the same fact. A blank that any
// number would fill (0 x _ = 0) is never chosen.
export function toQuestion(fact, form, rng = Math.random) {
  if (form !== 'missing') return fact
  const ambiguous = blank => (fact.op === 'x' && ((blank === 'a' && fact.b === 0) || (blank === 'b' && fact.a === 0)))
    || (fact.op === '/' && blank === 'b' && fact.a === 0)
  const blanks = ['a', 'b', 'c'].filter(blank => !ambiguous(blank))
  return withBlank(fact, blanks[Math.min(blanks.length - 1, Math.floor(rng() * blanks.length))])
}
const withBlank = (fact, blank) => ({ ...fact, fact, blank, result: fact.answer, answer: blank === 'a' ? fact.a : blank === 'b' ? fact.b : fact.answer })

// What to show: five parts (a, sign, b, =, result) and which one is the box.
export function questionParts(question) {
  const result = question.result ?? question.answer
  return { parts: [String(question.a), signOf(question.op), String(question.b), '=', String(result)], blank: { a: 0, b: 2 }[question.blank] ?? 4 }
}

export const checkAnswer = (question, value) => Number(value) === question.answer

// Keypad length: enough digits for the biggest answer a set can ask for.
export function answerDigits(facts, form) {
  const top = Math.max(0, ...facts.map(f => form === 'missing' ? Math.max(f.a, f.b, f.answer) : f.answer))
  return Math.max(2, String(top).length)
}

// Weight 1 for a fresh fact; each miss adds more than each success takes away,
// so a fact a child misses twice shows up about three times as often.
export function factWeight(stat) {
  if (!stat) return 1
  return 1 + 3 * (stat.incorrect_count || 0) / (1 + (stat.correct_count || 0))
}

// Weighted sample without replacement. rng returns [0, 1).
export function buildSet(facts, stats = {}, size = SET_SIZE, rng = Math.random) {
  const pool = facts.map(fact => ({ fact, weight: factWeight(stats[fact.key]) }))
  const set = []
  while (set.length < size && pool.length) {
    const total = pool.reduce((sum, item) => sum + item.weight, 0)
    let roll = rng() * total
    let index = pool.findIndex(item => (roll -= item.weight) < 0)
    if (index < 0) index = pool.length - 1
    set.push(pool.splice(index, 1)[0].fact)
  }
  return set
}

// A session walks the set; a wrong answer shows the right one and sends the
// fact to the end of the queue. The set is done when every fact is answered.
// `ms` (optional) is how long the child took; only the first try is kept.
// snapshot() and restoreSession() carry a set over a closed app; restart()
// asks the same set again from the top. The first answer to a fact is the one
// that counts, so neither can wipe a miss (rules in lib/lessonMemory.js).
export function createSession(set, from) {
  let queue = from ? from.queue.map(i => set[i]) : [...set]
  const results = from ? structuredClone(from.results) : {} // key -> { correct: first-try boolean, misses, ms? }
  let answered = from ? set.length - queue.length : 0
  return {
    get current() { return queue[0] || null },
    get total() { return set.length },
    get answered() { return answered },
    get done() { return queue.length === 0 },
    get started() { return Object.keys(results).length > 0 },
    restart() { queue = [...set]; answered = 0 },
    snapshot() {
      return { set: set.map(q => (q.blank ? [q.key, q.blank] : [q.key])), queue: queue.map(q => set.indexOf(q)), results: structuredClone(results) }
    },
    answer(value, ms) {
      const fact = queue.shift()
      if (!fact) return null
      const correct = checkAnswer(fact, value)
      const first = !results[fact.key]
      const entry = results[fact.key] ||= { correct, misses: 0 }
      if (first && ms !== undefined) entry.ms = ms
      if (correct) answered++
      else { entry.misses++; queue.push(fact) }
      return { fact, correct }
    },
    summary() {
      const keys = Object.keys(results)
      return { total: set.length, firstTry: keys.filter(key => results[key].correct).length, results }
    },
  }
}

// The session a snapshot came from, or null when it does not fit these facts
// (changed content, a damaged entry): then the set starts fresh.
export function restoreSession(facts, saved) {
  try {
    const byKey = new Map(facts.map(fact => [fact.key, fact]))
    const set = saved.set.map(([key, blank]) => {
      const fact = byKey.get(key)
      if (!fact || (blank !== undefined && !['a', 'b', 'c'].includes(blank))) throw new Error('changed')
      return blank ? withBlank(fact, blank) : fact
    })
    const keys = new Set(set.map(q => q.key))
    const fits = set.length && isIndexList(saved.queue, set.length)
      && Object.entries(saved.results).every(([key, r]) => keys.has(key) && typeof r.correct === 'boolean' && isCount(r.misses) && (r.ms === undefined || Number.isFinite(r.ms)))
    return fits ? createSession(set, saved) : null
  } catch { return null }
}

// Merge a session's results into stored stats rows for upsert. With `day`
// (YYYY-MM-DD) the rows also carry the speed columns: a first-try right answer
// under FAST_MS adds one fast day, at most once per day.
export function statRows(summary, existing = {}, { day } = {}) {
  return Object.entries(summary.results).map(([key, entry]) => {
    const prev = existing[key]
    const row = {
      card_key: key,
      correct_count: (prev?.correct_count || 0) + (entry.correct ? 1 : 0),
      incorrect_count: (prev?.incorrect_count || 0) + entry.misses,
    }
    if (day === undefined) return row
    const fast = entry.correct && entry.ms != null && entry.ms < FAST_MS && prev?.last_fast_day !== day
    return { ...row, fast_days: (prev?.fast_days || 0) + (fast ? 1 : 0), last_fast_day: fast ? day : prev?.last_fast_day ?? null }
  })
}

export const isFast = stat => (stat?.fast_days || 0) >= FAST_DAYS

// Grid state of one fact: new (never answered), learning, known, fast.
export function factState(stat) {
  const right = stat?.correct_count || 0, wrong = stat?.incorrect_count || 0
  if (right + wrong === 0) return 'new'
  if (isFast(stat)) return 'fast'
  return right >= 2 && right >= 2 * wrong ? 'known' : 'learning'
}

// ---- Fact grid ----
// An 11 x 11 table (0 to 10). Every kind looks like the addition or times
// table; subtraction and division color each square by its inverse fact
// (row = number taken away or divided by, column = what is left).
export const GRID_KINDS = ['addition', 'subtraction', 'multiplication', 'division']
export function gridCells(kind, size = 10) {
  const rows = []
  for (let row = 0; row <= size; row++) {
    const cells = []
    for (let col = 0; col <= size; col++) {
      if (kind === 'subtraction') cells.push({ key: `${row + col}-${row}`, label: String(row + col), title: `${row + col} - ${row} = ${col}` })
      else if (kind === 'multiplication') cells.push({ key: `${row}x${col}`, label: String(row * col), title: `${row} × ${col} = ${row * col}` })
      else if (kind === 'division') cells.push(row === 0 ? null : { key: `${row * col}/${row}`, label: String(row * col), title: `${row * col} ÷ ${row} = ${col}` })
      else cells.push({ key: `${row}+${col}`, label: String(row + col), title: `${row} + ${col} = ${row + col}` })
    }
    rows.push(cells)
  }
  return rows
}

export function gridKindFor(content = {}) {
  if (GRID_KINDS.includes(content.grid)) return content.grid
  const op = content.operation
  if (op === 'subtraction' || op === 'division') return op
  return op === 'multiplication' || op === 'mixed_muldiv' ? 'multiplication' : 'addition'
}
