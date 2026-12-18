// Grammar rounds: answer checks and the content validator for the four
// grammar question types that live inside quiz_game lessons. Pure functions,
// so the rules can be unit tested (tests/grammar.test.js) and the content
// test (tests/grammar-content.test.js) can reuse the validator.
//
// Question shapes (all English, the child reads them; nothing is spoken):
//
//   fix-sentence     { type, skill, prompt?, sentence, fixes: [{ word, at?, fix, choices, why? }], why? }
//     1 to 3 fixes (MAX_FIXES); the child taps each wrong word, then its fix.
//     sentence is the WRONG sentence, words split on single spaces. Each fix
//     points at one word token (punctuation travels with its word, so a
//     missing period is fixed on the last word: "home" -> "home."). `at` is
//     the 0-based token index, needed only when `word` appears twice.
//   sort-words       { type, skill, prompt?, bins: [label, ...], items: [{ word, bin }] }
//   choose-word      { type, skill, prompt?, sentence: "... ___ ...", choices: [..], answer: index, why? }
//   sentence-or-not  { type, skill, prompt?, text, answer: true|false, why }

// Skill ids for grammar and conventions (plan section 4.2, `gram.*`).
export const GRAMMAR_SKILLS = [
  'gram.sentences', 'gram.nouns', 'gram.capitals', 'gram.proper_nouns', 'gram.verbs', 'gram.tense',
  'gram.agreement', 'gram.end_marks', 'gram.apostrophes', 'gram.adjectives', 'gram.adverbs', 'gram.pronouns',
  'gram.prepositions', 'gram.conjunctions', 'gram.commas_series', 'gram.commas_dates_letters', 'gram.plurals',
]
export const GRAMMAR_TYPES = ['fix-sentence', 'sort-words', 'choose-word', 'sentence-or-not']
export const BLANK = '___'
// Editing rounds ("Editor's Challenge") fix up to three words in one sentence.
export const MAX_FIXES = 3
export const EM_DASH = '\u2014'

export const DEFAULT_PROMPTS = {
  'fix-sentence': 'Tap the mistake. Then fix it.',
  'sort-words': 'Sort the words.',
  'choose-word': 'Pick the word that fits.',
  'sentence-or-not': 'Is this a complete sentence?',
}

export const promptFor = question => question?.prompt || DEFAULT_PROMPTS[question?.type] || ''

/* ---------- fix-sentence ---------- */

export const tokenize = sentence => String(sentence || '').trim().split(/ +/).filter(Boolean)

// Token index of each fix: its `at`, or the only place its word appears.
export function fixIndexes(question) {
  const tokens = tokenize(question?.sentence)
  return (question?.fixes || []).map(fix => {
    if (Number.isInteger(fix.at)) return tokens[fix.at] === fix.word ? fix.at : -1
    const hits = tokens.reduce((list, token, i) => (token === fix.word ? [...list, i] : list), [])
    return hits.length === 1 ? hits[0] : -1
  })
}

// Which fix (by its position in `fixes`) a tap on token `index` finds, or -1.
// Fixes already done do not count again.
export function tapFix(question, index, done = []) {
  const at = fixIndexes(question)
  const hit = at.findIndex((tokenIndex, fixNo) => tokenIndex === index && !done.includes(fixNo))
  return hit
}

export const isRightFix = (question, fixNo, choice) => question?.fixes?.[fixNo]?.fix === choice

// The sentence with the given fixes applied (all of them by default).
export function fixedSentence(question, done) {
  const tokens = tokenize(question?.sentence)
  const at = fixIndexes(question)
  ;(question?.fixes || []).forEach((fix, fixNo) => {
    if ((done === undefined || done.includes(fixNo)) && at[fixNo] >= 0) tokens[at[fixNo]] = fix.fix
  })
  return tokens.join(' ')
}

/* ---------- sort-words ---------- */

export const isRightBin = (question, word, bin) =>
  (question?.items || []).some(item => item.word === word && item.bin === bin)

/* ---------- choose-word ---------- */

// [before, after] around the blank.
export function splitBlank(sentence) {
  const text = String(sentence || '')
  const i = text.indexOf(BLANK)
  return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i + BLANK.length)]
}

export const fillBlank = (question, choiceIndex) => {
  const [before, after] = splitBlank(question?.sentence)
  return `${before}${question?.choices?.[choiceIndex] ?? BLANK}${after}`
}

export const isRightChoice = (question, choiceIndex) => question?.answer === choiceIndex

/* ---------- sentence-or-not ---------- */

export const isRightSentenceCall = (question, saysYes) => question?.answer === saysYes

/* ---------- validator ---------- */

const capitalStart = s => /^[A-Z"]/.test(s)
const endMark = s => /[.!?]["\u201d]?$/.test(s)
// Letter greetings and closings ("Dear Grandma,") end with a comma.
const endMarkOrComma = s => endMark(s) || /,$/.test(s)

// Problems with one question, as strings; [] means it is fine. Checks the
// shape and that there is exactly one right answer to find.
export function validateGrammarQuestion(q) {
  const errors = []
  const add = msg => errors.push(msg)
  if (!q || typeof q !== 'object') return ['not an object']
  if (JSON.stringify(q).includes(EM_DASH)) add('contains an em dash')
  if (typeof q.skill !== 'string' || !q.skill.startsWith('gram.')) add('skill must be a gram.* id')

  if (q.type === 'fix-sentence') {
    const tokens = tokenize(q.sentence)
    if (tokens.length < 3) add('sentence too short')
    if (!Array.isArray(q.fixes) || q.fixes.length < 1 || q.fixes.length > MAX_FIXES) add(`needs 1 to ${MAX_FIXES} fixes`)
    const at = fixIndexes(q)
    ;(q.fixes || []).forEach((fix, n) => {
      if (at[n] < 0) add(`fix ${n}: "${fix.word}" is not exactly one word of the sentence (set "at")`)
      if (fix.fix === fix.word) add(`fix ${n}: fix is the same as the word`)
      if (!Array.isArray(fix.choices) || fix.choices.length < 2 || fix.choices.length > 3) add(`fix ${n}: needs 2 or 3 choices`)
      else {
        if (fix.choices.filter(c => c === fix.fix).length !== 1) add(`fix ${n}: the fix must be one of the choices, once`)
        if (new Set(fix.choices).size !== fix.choices.length) add(`fix ${n}: duplicate choices`)
        if (fix.choices.includes(fix.word)) add(`fix ${n}: the wrong word cannot be a choice`)
      }
    })
    if (new Set(at).size !== at.length) add('two fixes point at the same word')
    const fixed = fixedSentence(q)
    if (!capitalStart(fixed)) add('fixed sentence must start with a capital')
    if (!endMarkOrComma(fixed)) add('fixed sentence must end with . ! ? or a letter comma')
  } else if (q.type === 'sort-words') {
    if (!Array.isArray(q.bins) || q.bins.length < 2 || q.bins.length > 3) add('needs 2 or 3 bins')
    else if (new Set(q.bins).size !== q.bins.length) add('duplicate bins')
    if (!Array.isArray(q.items) || q.items.length < 4 || q.items.length > 8) add('needs 4 to 8 items')
    else {
      for (const item of q.items) if (!q.bins?.includes(item.bin)) add(`"${item.word}" is in an unknown bin "${item.bin}"`)
      if (new Set(q.items.map(i => i.word)).size !== q.items.length) add('duplicate words (each word must have one bin)')
      for (const bin of q.bins || []) if (!q.items.some(i => i.bin === bin)) add(`bin "${bin}" has no words`)
    }
  } else if (q.type === 'choose-word') {
    const blanks = String(q.sentence || '').split(BLANK).length - 1
    if (blanks !== 1) add('sentence needs exactly one ___')
    if (!Array.isArray(q.choices) || q.choices.length < 2 || q.choices.length > 3) add('needs 2 or 3 choices')
    else if (new Set(q.choices).size !== q.choices.length) add('duplicate choices')
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.choices?.length || 0)) add('answer out of range')
    else {
      const full = fillBlank(q, q.answer)
      if (!capitalStart(full)) add('filled sentence must start with a capital')
      if (!endMarkOrComma(full)) add('filled sentence must end with . ! ? or a letter comma')
    }
  } else if (q.type === 'sentence-or-not') {
    if (typeof q.text !== 'string' || !q.text.trim()) add('needs text')
    if (typeof q.answer !== 'boolean') add('answer must be true or false')
    if (typeof q.why !== 'string' || !q.why.trim()) add('needs a why')
  } else if (q.type === 'word-order') {
    if (!Array.isArray(q.words) || q.words.length < 3) add('needs at least 3 words')
    else {
      const sentence = q.words.join(' ')
      if (!capitalStart(sentence)) add('sentence must start with a capital')
      if (!endMark(sentence)) add('sentence must end with . ! or ?')
    }
  } else add(`unknown type ${q.type}`)
  return errors
}
