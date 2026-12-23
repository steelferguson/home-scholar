// Word Work (spelling, phonics, vocabulary) for second grade. A lesson is a
// list of activities run in order. Pure functions so the rules can be unit
// tested and the content can be validated in node.
//
// Session rule (same spirit as Math Facts): a miss shows the right answer and
// the item comes back ONCE at the end of its activity. A second miss on the
// return shows the answer again and moves on, so nobody gets stuck.

import { isCount, isIndexList } from './lessonMemory.js'

export const EM_DASH = '\u2014'
export const DECK_SLUG = 'spelling-2'
export const ACTIVITY_KINDS = ['spell', 'build', 'sort', 'word_parts', 'match', 'abc_order', 'context']
export const WORD_PARTS = ['un-', 're-', 'dis-', '-s', '-es', '-ed', '-ing', '-er', '-est']
export const MATCH_RELATIONS = ['synonym', 'antonym', 'contraction', 'compound', 'meaning']
export const WORD_SKILLS = [
  'phon.vowel_team', 'phon.r_controlled', 'phon.silent_e', 'phon.syllables', 'phon.compound',
  'phon.contraction', 'phon.prefix', 'phon.suffix', 'phon.multisyllable',
  'spell.pattern', 'spell.hfw',
  'vocab.synonym', 'vocab.antonym', 'vocab.context', 'vocab.homograph', 'vocab.idiom',
  'vocab.abc_order', 'vocab.prefix', 'vocab.suffix',
]

// ---------- small helpers ----------

// Curly apostrophes (iPad autocorrect, pasted text) count as straight ones.
export const normalizeWord = text => String(text ?? '').trim().toLowerCase().replace(/[\u2018\u2019\u02bc]/g, "'")

export function shuffle(list, rng = Math.random) {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

// Shuffle, but never hand back the list in its original (answer) order when
// another order exists. Used for build tiles and abc_order words.
export function scramble(list, rng = Math.random) {
  if (list.length < 2 || new Set(list).size < 2) return [...list]
  for (let tries = 0; tries < 20; tries++) {
    const out = shuffle(list, rng)
    if (out.some((item, i) => item !== list[i])) return out
  }
  return [...list.slice(1), list[0]]
}

export function abcSorted(words) {
  return [...words].sort((a, b) => normalizeWord(a).localeCompare(normalizeWord(b), 'en'))
}

// ---------- answer checking ----------

// Compare a typed spelling with the word. Case-insensitive, trims. `wrong` is
// the list of letter positions in the right word that the child got wrong or
// left out, found by lining the two up (edit distance), so "tran" for
// "train" marks only the missing "i", not every letter after it.
export function checkSpelling(typed, word) {
  const a = normalizeWord(typed)
  const b = normalizeWord(word)
  if (a === b) return { correct: true, wrong: [], extra: false }
  const rows = a.length + 1, cols = b.length + 1
  const d = Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)))
  for (let i = 1; i < rows; i++) for (let j = 1; j < cols; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  }
  const wrong = new Set()
  let extra = false
  let i = a.length, j = b.length
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) {
      if (a[i - 1] !== b[j - 1]) wrong.add(j - 1)
      i--; j--
    } else if (j > 0 && d[i][j] === d[i][j - 1] + 1) { wrong.add(j - 1); j-- } // left out
    else { extra = true; i-- } // a letter the word does not have
  }
  return { correct: false, wrong: [...wrong].sort((x, y) => x - y), extra }
}

// ---------- sessions ----------

// A queue of steps for one activity. answer(correct) records the outcome for
// the current step. A first miss sends the step to the end of the queue; a
// miss on its return does not send it back again. `saved` is a snapshot() of
// the same steps; one that does not fit is ignored.
export function createStepSession(steps, keyOf = step => step.key, saved = null) {
  const kept = stepQueueFits(steps, saved) ? saved.queue : null
  const queue = kept ? kept.map(([i, returning]) => ({ step: steps[i], returning: Boolean(returning) })) : steps.map(step => ({ step, returning: false }))
  const results = {} // key -> { correct: first-try boolean, misses }
  let answered = steps.length - queue.length
  return {
    snapshot: () => ({ queue: queue.map(q => [steps.indexOf(q.step), q.returning ? 1 : 0]) }),
    get current() { return queue[0]?.step || null },
    get returning() { return queue[0]?.returning || false },
    get total() { return steps.length },
    get answered() { return answered },
    get done() { return queue.length === 0 },
    answer(correct) {
      const entry = queue.shift()
      if (!entry) return null
      const key = keyOf(entry.step)
      const result = results[key] ||= { correct: true, misses: 0 }
      let comesBack = false
      if (!correct) {
        result.correct = false
        result.misses++
        if (!entry.returning) { queue.push({ step: entry.step, returning: true }); comesBack = true }
      }
      if (!comesBack) answered++
      return { step: entry.step, correct: Boolean(correct), comesBack }
    },
    results: () => results,
  }
}

const stepQueueFits = (steps, saved) => Array.isArray(saved?.queue) && saved.queue.length > 0
  && saved.queue.every(q => Array.isArray(q) && (q[1] === 0 || q[1] === 1)) && isIndexList(saved.queue.map(q => q[0]), steps.length)

// Collects first-try results across a whole lesson (with the skill each
// answer practises, when given). Keys are namespaced by
// activity so the same word in two activities counts twice (once each). The
// first answer to a key settles `correct`, so asking it again after a start
// over can neither wipe a miss nor spoil a right answer.
export function createTracker(saved) {
  const results = structuredClone(saved || {}) // key -> { kind, word, correct, misses }
  return {
    get results() { return results },
    record(key, { kind, word, correct, skill }) {
      const entry = results[key] ||= { kind, word, ...(skill ? { skill } : {}), correct: Boolean(correct), misses: 0 }
      if (!correct) entry.misses++
      return entry
    },
    summary() {
      const entries = Object.values(results)
      const total = entries.length
      const firstTry = entries.filter(e => e.correct).length
      // Spelling results keyed by the word itself, for flashcard_progress.
      const spelling = {}
      for (const e of entries) if (e.kind === 'spell') {
        const key = normalizeWord(e.word)
        const s = spelling[key] ||= { correct: true, misses: 0 }
        if (!e.correct) s.correct = false
        s.misses += e.misses
      }
      return { total, firstTry, stars: starsFor(firstTry, total), results, spelling: { results: spelling } }
    },
  }
}

export function starsFor(firstTry, total) {
  if (!total) return 3
  const share = firstTry / total
  return share >= 0.9 ? 3 : share >= 0.6 ? 2 : 1
}

// Merge spelling results into stored flashcard_progress rows (same shape as
// mathFacts.statRows): card_key is the word.
export function statRows(spellingSummary, existing = {}) {
  return Object.entries(spellingSummary?.results || {}).map(([key, entry]) => ({
    card_key: key,
    correct_count: (existing[key]?.correct_count || 0) + (entry.correct ? 1 : 0),
    incorrect_count: (existing[key]?.incorrect_count || 0) + entry.misses,
  }))
}

// ---------- choosing words ----------

// Same curve as Math Facts: a word missed twice shows up about 3x as often.
export function wordWeight(stat) {
  if (!stat) return 1
  return 1 + 3 * (stat.incorrect_count || 0) / (1 + (stat.correct_count || 0))
}

// Weighted sample without replacement of `size` items (all when size is not
// set). Words missed before are more likely to be picked and to come early.
export function pickWords(items, stats = {}, size = items.length, rng = Math.random, wordOf = item => item.word) {
  const pool = items.map(item => ({ item, weight: wordWeight(stats[normalizeWord(wordOf(item))]) }))
  const picked = []
  const want = Math.min(size ?? items.length, items.length)
  while (picked.length < want && pool.length) {
    const total = pool.reduce((sum, entry) => sum + entry.weight, 0)
    let roll = rng() * total
    let index = pool.findIndex(entry => (roll -= entry.weight) < 0)
    if (index < 0) index = pool.length - 1
    picked.push(pool.splice(index, 1)[0].item)
  }
  return picked
}

// ---------- dealing and resuming a lesson ----------

// The order things come in for every activity of one play: positions into its
// list. Decided once at the start, so a lesson left partway (or started over)
// asks the same words in the same order.
const listOf = activity => activity.words || activity.items || activity.pairs || activity.sets || []
export function dealLesson(activities, stats = {}, rng = Math.random) {
  return activities.map(activity => {
    const list = listOf(activity), all = list.map((_, i) => i)
    if (activity.kind === 'spell') return pickWords(activity.words, stats, activity.count, rng).map(word => list.indexOf(word))
    return activity.kind === 'sort' || activity.kind === 'match' ? scramble(all, rng) : all
  })
}

// Checks what was saved of a lesson: { orders, index, part, results }, or null
// when it does not fit these activities. `part` (inside the current activity)
// is checked by the activity itself.
export function restoreLesson(activities, saved) {
  try {
    const { orders, index, part, results } = saved
    const fits = orders.length === activities.length && orders.every((order, i) => order.length > 0 && isIndexList(order, listOf(activities[i]).length))
      && isCount(index, activities.length)
      && Object.values(results).every(r => typeof r.kind === 'string' && typeof r.word === 'string' && typeof r.correct === 'boolean' && isCount(r.misses))
    return fits ? { orders, index, part: part && typeof part === 'object' ? part : null, results } : null
  } catch { return null }
}

// ---------- sentences ----------

// Forms of a word that a sentence may use: the word itself, plus -s, -es,
// -ed, -d, -ing, -er, -est with drop-e, doubling and y to i.
export function wordForms(word) {
  const w = normalizeWord(word)
  const forms = new Set([w])
  const endings = ['s', 'es', 'ed', 'd', 'ing', 'er', 'est', 'r', 'st']
  for (const end of endings) forms.add(w + end)
  if (w.endsWith('e')) for (const end of ['ing', 'ed', 'er', 'est']) forms.add(w.slice(0, -1) + end)
  if (w.endsWith('y')) for (const end of ['ies', 'ied', 'ier', 'iest']) forms.add(w.slice(0, -1) + end)
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(w)) for (const end of ['ing', 'ed', 'er', 'est']) forms.add(w + w.at(-1) + end)
  return forms
}

const TOKEN = /[A-Za-z]+(?:['\u2019][A-Za-z]+)*/g

// Where the spelling word sits in its sentence: { before, form, after }, or
// null when the sentence does not use it. Used to blank the word on screen.
export function findWordInSentence(sentence, word) {
  const forms = wordForms(word)
  for (const match of String(sentence).matchAll(TOKEN)) {
    if (forms.has(normalizeWord(match[0]))) {
      return { before: sentence.slice(0, match.index), form: match[0], after: sentence.slice(match.index + match[0].length) }
    }
  }
  return null
}

// ---------- word parts ----------

// What adding a part to a base can give. Content states the real result; the
// content test uses this to catch typos (it allows drop-e, doubling, y to i).
export function possibleResults(base, part) {
  const b = normalizeWord(base)
  if (part.endsWith('-')) return new Set([part.slice(0, -1) + b])
  const end = part.slice(1)
  const out = new Set([b + end])
  if (b.endsWith('e') && /^[aeiouy]/.test(end)) out.add(b.slice(0, -1) + end)
  if (b.endsWith('e') && end === 'es') out.add(b + 's')
  if (/[^aeiou]y$/.test(b) && end !== 'ing') out.add(b.slice(0, -1) + 'i' + (end === 's' ? 'es' : end))
  if (/[^aeiou][aeiou][^aeiouwxy]$/.test(b) && /^[aeiou]/.test(end)) out.add(b + b.at(-1) + end)
  return out
}

// ---------- content ----------

const isText = value => typeof value === 'string' && value.trim().length > 0
const isWordList = value => Array.isArray(value) && value.every(isText)

// Problems with a word_work content file, as readable strings. An empty list
// means the file is good. The player skips activities whose kind it does not
// know; the validator insists on known kinds so typos are caught.
export function validateWordWork(content) {
  const errors = []
  const add = message => errors.push(message)
  if (!content || typeof content !== 'object') return ['content is not an object']
  if (content.type !== 'word_work') add('type must be "word_work"')
  if (!isText(content.title)) add('title is missing')
  if (!isText(content.pattern)) add('pattern is missing')
  if (JSON.stringify(content).includes(EM_DASH)) add('contains an em dash')
  if (!Array.isArray(content.activities) || content.activities.length === 0) { add('activities must be a non-empty list'); return errors }
  content.activities.forEach((activity, index) => {
    const label = `activity ${index + 1} (${activity?.kind})`
    if (!ACTIVITY_KINDS.includes(activity?.kind)) { add(`${label} has an unknown kind`); return }
    if (!WORD_SKILLS.includes(activity.skill)) add(`${label} skill ${JSON.stringify(activity.skill)} is not a word work skill id`)
    if (activity.prompt !== undefined && !isText(activity.prompt)) add(`${label} prompt is empty`)
    const check = VALIDATORS[activity.kind]
    for (const problem of check(activity)) add(`${label}: ${problem}`)
  })
  return errors
}

const VALIDATORS = {
  spell(a) {
    const out = []
    if (!Array.isArray(a.words) || a.words.length === 0) return ['words must be a non-empty list']
    a.words.forEach((w, i) => {
      if (!isText(w?.word)) { out.push(`word ${i + 1} is missing`); return }
      if (!/^[a-z']+$/.test(w.word)) out.push(`"${w.word}" must be lower case letters (and apostrophes)`)
      if (!isText(w.sentence)) out.push(`"${w.word}" has no sentence`)
      else if (!findWordInSentence(w.sentence, w.word)) out.push(`the sentence for "${w.word}" does not use it`)
      if (w.skill !== undefined && !WORD_SKILLS.includes(w.skill)) out.push(`"${w.word}" skill ${w.skill} is not known`)
    })
    if (a.count !== undefined && !(Number.isInteger(a.count) && a.count > 0 && a.count <= a.words.length)) out.push('count must be between 1 and the number of words')
    if (a.keyboard !== undefined && !['qwerty', 'abc'].includes(a.keyboard)) out.push('keyboard must be "qwerty" or "abc"')
    return out
  },
  build(a) {
    const out = []
    if (!Array.isArray(a.words) || a.words.length === 0) return ['words must be a non-empty list']
    a.words.forEach((w, i) => {
      if (!isText(w?.word) || !isWordList(w.tiles)) { out.push(`word ${i + 1} needs word and tiles`); return }
      if (w.tiles.join('') !== w.word) out.push(`tiles ${JSON.stringify(w.tiles)} do not spell "${w.word}"`)
      if (w.tiles.length < 2) out.push(`"${w.word}" needs at least two tiles`)
      if (w.extra !== undefined && !isWordList(w.extra)) out.push(`"${w.word}" extra must be a list of tiles`)
      if (!isText(w.clue)) out.push(`"${w.word}" needs a clue`)
    })
    return out
  },
  sort(a) {
    const out = []
    if (!Array.isArray(a.bins) || a.bins.length < 2 || a.bins.length > 3) return ['sort needs two or three bins']
    const ids = a.bins.map(b => b?.id)
    if (!ids.every(isText) || new Set(ids).size !== ids.length) out.push('bins need unique ids')
    if (!a.bins.every(b => isText(b.label))) out.push('every bin needs a label')
    if (!Array.isArray(a.items) || a.items.length < 4) return [...out, 'sort needs at least four items']
    a.items.forEach((item, i) => {
      if (!isText(item?.word)) out.push(`item ${i + 1} has no word`)
      else if (!ids.includes(item.bin)) out.push(`"${item.word}" goes in bin "${item.bin}", which is not declared`)
    })
    for (const id of ids) if (!a.items.some(item => item.bin === id)) out.push(`bin "${id}" has no words`)
    return out
  },
  word_parts(a) {
    const out = []
    if (!Array.isArray(a.items) || a.items.length === 0) return ['items must be a non-empty list']
    a.items.forEach((item, i) => {
      const name = `item ${i + 1} (${item?.base} ${item?.part})`
      if (!isText(item?.base) || !WORD_PARTS.includes(item.part)) { out.push(`${name} needs a base and a part from ${WORD_PARTS.join(' ')}`); return }
      if (!isText(item.result)) { out.push(`${name} has no result`); return }
      if (!possibleResults(item.base, item.part).has(item.result)) out.push(`${name}: "${item.result}" is not a way to add ${item.part} to ${item.base}`)
      if (!isWordList(item.result_choices) || !item.result_choices.includes(item.result)) out.push(`${name}: result_choices must include "${item.result}"`)
      else if (new Set(item.result_choices).size !== item.result_choices.length) out.push(`${name}: result_choices repeat`)
      if (!isWordList(item.meaning_choices) || item.meaning_choices.length < 2) out.push(`${name}: needs meaning_choices`)
      else if (!Number.isInteger(item.meaning_answer) || item.meaning_answer < 0 || item.meaning_answer >= item.meaning_choices.length) out.push(`${name}: meaning_answer out of range`)
    })
    return out
  },
  match(a) {
    const out = []
    if (!MATCH_RELATIONS.includes(a.relation)) out.push(`relation must be one of ${MATCH_RELATIONS.join(', ')}`)
    if (!Array.isArray(a.pairs) || a.pairs.length < 3 || a.pairs.length > 6) return [...out, 'match needs three to six pairs']
    if (!a.pairs.every(p => Array.isArray(p) && p.length === 2 && isWordList(p))) return [...out, 'every pair is two words']
    const all = a.pairs.flat().map(normalizeWord)
    if (new Set(all).size !== all.length) out.push('a word appears twice, so a match would be ambiguous')
    return out
  },
  abc_order(a) {
    const out = []
    if (!Array.isArray(a.sets) || a.sets.length === 0) return ['sets must be a non-empty list']
    a.sets.forEach((set, i) => {
      if (!isWordList(set?.words) || set.words.length < 3 || set.words.length > 5) { out.push(`set ${i + 1} needs three to five words`); return }
      if (new Set(set.words.map(normalizeWord)).size !== set.words.length) out.push(`set ${i + 1} repeats a word`)
      if (!isWordList(set.answer) || JSON.stringify(abcSorted(set.words)) !== JSON.stringify(set.answer)) out.push(`set ${i + 1} answer is not the words in ABC order`)
    })
    return out
  },
  context(a) {
    const out = []
    if (!Array.isArray(a.items) || a.items.length === 0) return ['items must be a non-empty list']
    a.items.forEach((item, i) => {
      const name = `item ${i + 1} (${item?.word})`
      if (!isText(item?.word) || !isText(item.sentence)) { out.push(`${name} needs a word and a sentence`); return }
      if (!item.sentence.includes(item.word)) out.push(`${name}: the sentence does not contain "${item.word}" exactly`)
      if (!isWordList(item.choices) || item.choices.length < 2 || item.choices.length > 4) out.push(`${name}: needs two to four choices`)
      else if (!Number.isInteger(item.answer) || item.answer < 0 || item.answer >= item.choices.length) out.push(`${name}: answer out of range`)
    })
    return out
  },
}

// Activities the player can run: known kinds with enough shape to play.
// Anything else (a newer kind, a broken entry) is skipped, never a crash.
export function playableActivities(content) {
  const list = Array.isArray(content?.activities) ? content.activities : []
  return list.filter(activity => ACTIVITY_KINDS.includes(activity?.kind) && VALIDATORS[activity.kind](activity).length === 0)
}

// Words each activity practices, for "no repeats in a lesson" checks.
export function activityWords(activity) {
  switch (activity.kind) {
    case 'spell': case 'build': return activity.words.map(w => w.word)
    case 'sort': return activity.items.map(i => i.word)
    case 'word_parts': return activity.items.map(i => i.result)
    case 'context': return activity.items.map(i => i.word)
    default: return []
  }
}
