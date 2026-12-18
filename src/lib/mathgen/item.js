// The one shape every mathgen generator returns. Items are plain data so they
// can be serialized, logged and rebuilt from their id alone:
//
//   {
//     id: 'add2.regroup:2:17',  skill, level,
//     prompt: 'Add.',            // short kid sentence shown above the picture
//     display: { kind, ... },    // what the UI draws (see DISPLAY_KINDS)
//     answerType: 'number' | 'choice' | 'compare' | 'time' | 'money' | 'order',
//     choices?: [{ text } | { text?, display }]  (choice)  [{ text, value }] (order)
//     answer,                    // number | choice index | '<' '>' '=' | { hour, minute } | cents | [values]
//     check: { type, value },    // how a response is graded, as data
//     explanation: 'one short kid sentence showing how',
//     say?: 'text for tap-to-hear',
//     tags?: { ... },            // structure tags (operation, unknown position, ...)
//   }

export const MIN_LEVEL = 1
export const MAX_LEVEL = 4
export const clampLevel = (level) => Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, Math.round(Number(level) || MIN_LEVEL)))

// Display kinds the player knows how to draw. A generator must only use these.
export const DISPLAY_KINDS = [
  'text', 'vertical', 'equation', 'base_ten', 'compare', 'order', 'number_line',
  'sequence', 'pairs', 'story', 'groups', 'clock', 'scene', 'coins', 'ruler',
  'bar_graph', 'pictograph', 'fraction', 'polygon', 'solid', 'area', 'compose', 'estimate',
]

export const ANSWER_TYPES = ['number', 'choice', 'compare', 'time', 'money', 'order']

// Numbers the way a second grade book prints them: 1,200 with a comma.
export const fmt = (n) => Number(n).toLocaleString('en-US')

export const cents = (n) => `${n}¢`
export const dollars = (n) => `$${(n / 100).toFixed(2)}`
export const clockText = (hour, minute) => `${hour}:${String(minute).padStart(2, '0')}`

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

// Word form, 0 to 1,200: "four hundred six", "one thousand one hundred fifty-two".
export function numberWords(n) {
  if (!Number.isInteger(n) || n < 0 || n > 9999) throw new Error(`numberWords out of range: ${n}`)
  if (n < 20) return ONES[n]
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : '')
  if (n < 1000) return `${ONES[Math.floor(n / 100)]} hundred` + (n % 100 ? ` ${numberWords(n % 100)}` : '')
  return `${ONES[Math.floor(n / 1000)]} thousand` + (n % 1000 ? ` ${numberWords(n % 1000)}` : '')
}

// "1 ten", "3 tens", "0 ones".
export const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// Digits by place: placeDigits(456) -> { thousands: 0, hundreds: 4, tens: 5, ones: 6 }
export const placeDigits = (n) => ({
  thousands: Math.floor(n / 1000), hundreds: Math.floor(n / 100) % 10, tens: Math.floor(n / 10) % 10, ones: n % 10,
})

// Expanded form: 456 -> "400 + 50 + 6", 1,050 -> "1,000 + 50". Zero places are left out.
export function expanded(n) {
  const d = placeDigits(n)
  const parts = [d.thousands * 1000, d.hundreds * 100, d.tens * 10, d.ones].filter((v) => v > 0)
  return parts.length ? parts.map(fmt).join(' + ') : '0'
}

const choiceKey = (c) => (c.display ? JSON.stringify(c.display) : '') + '|' + (c.text ?? '')

// Shuffle the answer in among distinct distractors. Returns null when there are
// not enough distinct wrong choices, which tells the generator to re-roll.
export function pickChoices(rng, correct, distractors, count = 4) {
  const seen = new Set([choiceKey(correct)])
  const kept = []
  for (const d of distractors) {
    if (!d) continue
    const k = choiceKey(d)
    if (seen.has(k)) continue
    seen.add(k)
    kept.push(d)
    if (kept.length === count - 1) break
  }
  if (kept.length < count - 1) return null
  const choices = rng.shuffle([correct, ...kept])
  return { choices, answer: choices.findIndex((c) => choiceKey(c) === choiceKey(correct)) }
}

// Fixed two-way choices (Even / Odd, a.m. / p.m.) keep their order, so the
// buttons never swap places between questions.
export function fixedChoices(labels, correctLabel) {
  return { choices: labels.map((text) => ({ text })), answer: labels.indexOf(correctLabel) }
}

// Build the check object from the answer, so `check` and `answer` can never disagree.
export function checkFor(answerType, answer) {
  if (answerType === 'time') return { type: 'time', hour: answer.hour, minute: answer.minute }
  if (answerType === 'order') return { type: 'sequence', value: [...answer] }
  if (answerType === 'choice') return { type: 'index', value: answer }
  if (answerType === 'compare') return { type: 'symbol', value: answer }
  return { type: 'number', value: answer } // number, money (cents)
}

// Grade a response against an item's check data. Never throws.
//   number / money: a number or a digit string
//   choice: the chosen index
//   compare: '<' | '>' | '='
//   time: { hour, minute }
//   order: the values in the order he placed them
export function checkAnswer(item, response) {
  const check = item?.check
  if (!check || response === null || response === undefined) return false
  switch (check.type) {
    case 'number': {
      if (typeof response === 'string' && response.trim() === '') return false
      return Number(response) === check.value
    }
    case 'index': return Number(response) === check.value
    case 'symbol': return response === check.value
    case 'time': return Number(response.hour) === check.hour && Number(response.minute) === check.minute
    case 'sequence': return Array.isArray(response) && response.length === check.value.length
      && response.every((v, i) => v === check.value[i])
    default: return false
  }
}

// The right answer as a kid reads it, for the "Not quite. It's ..." line.
export function answerLabel(item) {
  switch (item.answerType) {
    case 'number': return fmt(item.answer)
    case 'money': return cents(item.answer)
    case 'time': return clockText(item.answer.hour, item.answer.minute)
    case 'compare': return item.answer
    case 'order': return item.answer.map((v) => item.choices?.find((c) => c.value === v)?.text ?? fmt(v)).join(', ')
    case 'choice': return item.choices[item.answer]?.text ?? null
    default: return String(item.answer)
  }
}
