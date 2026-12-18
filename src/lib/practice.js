// Science and social studies practice rounds: answer checks and the content
// validator for the four picture question types that live inside quiz_game
// lessons (science-practice, social-practice). Pure functions, so the rules
// are unit tested (tests/practice.test.js) and the content test
// (tests/practice-content.test.js) reuses the validator. Like grammar rounds
// these are read, not heard (Steel, 2026-12-17: he does the reading).
//
// Question shapes (a "card" is { label?, emoji? } with at least one of them;
// emoji carry meaning where they can, a picture-only card is fine where the
// picture is the answer, like "mountain" -> 🏔️):
//
//   pick-one      { type, skill, prompt, picture?, choices: [card, ...2 to 4], answer: index, why }
//   true-or-not   { type, skill, prompt?, text, picture?, answer: true|false, why }
//   put-in-order  { type, skill, prompt, items: [card, ...3 to 5] (in the right order), why }
//   match-up      { type, skill, prompt?, pairs: [{ left: card, right: card }, ...3 to 4], why? }
//
// The rounds also use the grammar types sort-words and choose-word
// (src/lib/grammar.js) with science and social studies skills.

export const PRACTICE_TYPES = ['pick-one', 'true-or-not', 'put-in-order', 'match-up']
export const SHARED_TYPES = ['sort-words', 'choose-word']
export const EM_DASH = '\u2014'

export const DEFAULT_PROMPTS = {
  'pick-one': 'Pick the best answer.',
  'true-or-not': 'Is this true?',
  'put-in-order': 'Tap them in order.',
  'match-up': 'Match each one to its partner.',
}
export const promptFor = question => question?.prompt || DEFAULT_PROMPTS[question?.type] || ''

const cardText = card => (card && typeof card === 'object' ? String(card.label || card.emoji || '') : '')
export const cardKey = card => `${card?.emoji || ''}|${cardText(card)}`

/* ---------- pick-one ---------- */
export const isRightPick = (question, index) => question?.answer === index

/* ---------- true-or-not ---------- */
export const isRightCall = (question, saysTrue) => question?.answer === saysTrue

/* ---------- put-in-order ---------- */
// The items are stored in the right order; `placed` is how many are already
// down. A tap on item `index` (its index in `items`) is right when it is next.
export const isNextInOrder = (placed, index) => index === placed

/* ---------- match-up ---------- */
// Pairs are matched by index: left i goes with right i.
export const isPair = (leftIndex, rightIndex) => Number.isInteger(leftIndex) && leftIndex === rightIndex

/* ---------- validator ---------- */
const validCard = c => Boolean(c && typeof c === 'object'
  && (c.label === undefined || (typeof c.label === 'string' && c.label.trim().length > 0 && c.label.length <= 60))
  && (c.emoji === undefined || (typeof c.emoji === 'string' && c.emoji.trim().length > 0 && c.emoji.length <= 16))
  && (c.label !== undefined || c.emoji !== undefined))

// Problems with one question, as strings; [] means it is fine. Checks the
// shape and that there is exactly one right answer to find.
export function validatePracticeQuestion(q) {
  const errors = []
  const add = msg => errors.push(msg)
  if (!q || typeof q !== 'object') return ['not an object']
  if (JSON.stringify(q).includes(EM_DASH)) add('contains an em dash')
  if (typeof q.skill !== 'string' || !/^(sci|soc)\.[a-z]+\.[a-z_-]+$/.test(q.skill)) add('skill must be a sci.* or soc.* id')
  if (q.prompt !== undefined && (typeof q.prompt !== 'string' || !q.prompt.trim())) add('prompt must be text')
  if (q.picture !== undefined && (typeof q.picture !== 'string' || !q.picture.trim() || q.picture.length > 24)) add('picture must be a few emoji')
  const needsWhy = () => { if (typeof q.why !== 'string' || !q.why.trim()) add('needs a why') }

  if (q.type === 'pick-one') {
    if (typeof q.prompt !== 'string') add('needs a prompt (the question)')
    if (!Array.isArray(q.choices) || q.choices.length < 2 || q.choices.length > 4) add('needs 2 to 4 choices')
    else {
      q.choices.forEach((c, i) => { if (!validCard(c)) add(`choice ${i}: needs a label or a picture`) })
      if (new Set(q.choices.map(c => cardText(c).toLowerCase())).size !== q.choices.length) add('duplicate choices')
    }
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.choices?.length || 0)) add('answer out of range')
    needsWhy()
  } else if (q.type === 'true-or-not') {
    if (typeof q.text !== 'string' || !q.text.trim()) add('needs text')
    if (typeof q.answer !== 'boolean') add('answer must be true or false')
    needsWhy()
  } else if (q.type === 'put-in-order') {
    if (typeof q.prompt !== 'string') add('needs a prompt (what order)')
    if (!Array.isArray(q.items) || q.items.length < 3 || q.items.length > 5) add('needs 3 to 5 items')
    else {
      q.items.forEach((c, i) => { if (!validCard(c)) add(`item ${i}: needs a label or a picture`) })
      if (new Set(q.items.map(c => cardText(c).toLowerCase())).size !== q.items.length) add('duplicate items')
    }
    needsWhy()
  } else if (q.type === 'match-up') {
    if (!Array.isArray(q.pairs) || q.pairs.length < 3 || q.pairs.length > 4) add('needs 3 or 4 pairs')
    else {
      q.pairs.forEach((p, i) => { if (!validCard(p?.left) || !validCard(p?.right)) add(`pair ${i}: needs a left and a right card`) })
      if (new Set(q.pairs.map(p => cardText(p.left).toLowerCase())).size !== q.pairs.length) add('duplicate left cards')
      if (new Set(q.pairs.map(p => cardKey(p.right).toLowerCase())).size !== q.pairs.length) add('duplicate right cards')
    }
  } else add(`unknown type ${q.type}`)
  return errors
}
