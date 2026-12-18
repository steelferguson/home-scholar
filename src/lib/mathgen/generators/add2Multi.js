import { addNeedsRegroup, addExplanation, vertical } from './arith.js'

// add2.multi: add three or four two-digit numbers (TEKS 2.4B).
// Level ladder:
//   from 1: three two-digit numbers, no new ten, sum under 100
//   from 2: three two-digit numbers with a new ten, sum up to 150
//   from 3: four two-digit numbers, sum up to 250
//   from 4: four two-digit numbers in a row, two pairs that make whole tens (look for tens first)
const sum = (ns) => ns.reduce((s, n) => s + n, 0)

export function generateAdd2Multi({ level, rng }) {
  if (level === 4) {
    // Two pairs whose ones make ten: 37 + 15 + 23 + 45 -> (37 + 23) + (15 + 45).
    const pair = () => {
      const o = rng.int(1, 9)
      return [rng.int(1, 6) * 10 + o, rng.int(1, 3) * 10 + (10 - o)]
    }
    const [a, c] = pair()
    const [b, d] = pair()
    const addends = [a, b, c, d]
    if (new Set(addends).size < 4 || addends.some((n) => n < 10 || n > 99)) return null
    const total = sum(addends)
    if (total > 300) return null
    return {
      prompt: 'Add. Look for numbers that make a ten.',
      display: { kind: 'equation', parts: [a, '+', b, '+', c, '+', d, '=', null] },
      answerType: 'number', answer: total,
      explanation: `${a} + ${c} = ${a + c} and ${b} + ${d} = ${b + d}. Then ${a + c} + ${b + d} = ${total}.`,
      say: `${addends.join(' plus ')}`,
      tags: { operation: 'add', addends: 4, pairs: [[a, c], [b, d]] },
    }
  }
  return rng.attempt(() => {
    const n = level === 3 ? 4 : 3
    const addends = Array.from({ length: n }, () => rng.int(level === 1 ? 10 : 11, level === 1 ? 45 : 69))
    const total = sum(addends)
    const cap = [99, 150, 250][level - 1]
    if (total > cap) return null
    if (level === 1 && addNeedsRegroup(addends)) return null
    if (level >= 2 && !addNeedsRegroup(addends)) return null
    return vertical('+', addends, total, addExplanation(addends), { operation: 'add', addends: n })
  }, (it) => it !== null, 300)
}
