import { fmt, expanded } from '../item.js'

// pv.compare: >, <, = between two numbers.
// Level ladder:
//   from 1: two-digit numbers
//   from 2: three-digit numbers, often with the same hundreds digit
//   from 3: up to 1,200 with the same digits in a new order (546 vs 564), and equal pairs
//   from 4: one side written another way ("400 + 7" or "4 hundreds, 7 ones") vs a number
const symbol = (a, b) => (a > b ? '>' : a < b ? '<' : '=')

export function generatePvCompare({ level, rng }) {
  let a, b
  const equal = level >= 3 && rng.next() < 0.15
  if (level === 1) { a = rng.int(10, 99); b = equal ? a : rng.int(10, 99) }
  else if (level === 2) {
    a = rng.int(100, 999)
    b = rng.next() < 0.5 ? Math.floor(a / 100) * 100 + rng.int(0, 99) : rng.int(100, 999)
  } else {
    a = rng.int(100, level >= 4 ? 1200 : 1200)
    const s = String(a)
    const roll = rng.next()
    if (equal) b = a
    else if (roll < 0.4 && s.length === 3 && s[1] !== s[2]) b = Number(s[0] + s[2] + s[1])
    else if (roll < 0.6 && s.length === 3 && s[0] !== s[1] && s[1] !== '0') b = Number(s[1] + s[0] + s[2])
    else b = Math.floor(a / 100) * 100 + rng.int(0, 99)
    if (b > 1200) b = a - rng.int(1, 9)
  }
  if (level <= 2 && a === b) return null
  let left = { text: fmt(a) }
  let right = { text: fmt(b) }
  if (level >= 4 && rng.next() < 0.6) {
    // Write one side another way.
    const other = rng.next() < 0.5 || b >= 1000 ? expanded(b) : placeNames(b)
    if (other.includes('+') || other.includes('hundred')) right = { text: other }
  }
  if (rng.next() < 0.5) { [a, b] = [b, a]; [left, right] = [right, left] }
  const ans = symbol(a, b)
  const word = ans === '>' ? 'is greater than' : ans === '<' ? 'is less than' : 'is equal to'
  return {
    prompt: 'Pick >, < or =.',
    display: { kind: 'compare', left, right },
    answerType: 'compare', answer: ans,
    explanation: `${fmt(a)} ${word} ${fmt(b)}. Compare the biggest place first.`,
    say: `Which sign goes between ${left.text} and ${right.text}?`,
  }
}

function placeNames(n) {
  const h = Math.floor(n / 100), t = Math.floor(n / 10) % 10, o = n % 10
  const parts = []
  if (h) parts.push(`${h} hundred${h === 1 ? '' : 's'}`)
  if (t) parts.push(`${t} ten${t === 1 ? '' : 's'}`)
  if (o) parts.push(`${o} one${o === 1 ? '' : 's'}`)
  return parts.join(', ')
}
