import { fmt } from '../item.js'

// pv.more_less: 10 more, 10 less, 100 more, 100 less.
// Level ladder:
//   from 1: 10 more or 10 less, within 100, no crossing into a new hundred
//   from 2: 10 or 100 more or less, within 1,000
//   from 3: changes that cross a hundred (296 + 10 = 306), up to 1,200
//   from 4: find the start ("10 more than ? is 610")
export function generatePvMoreLess({ level, rng }) {
  const step = level === 1 ? 10 : rng.pick([10, 100])
  const more = rng.next() < 0.5
  let n
  if (level === 1) n = more ? rng.int(10, 89) : rng.int(20, 99)
  else if (level === 2) n = more ? rng.int(100, 999 - step) : rng.int(100 + step, 999)
  else if (step === 10) {
    // Tens digit 9 going up, or 0 going down, so the hundreds change too.
    const h = rng.int(1, 10)
    n = more ? h * 100 - rng.int(1, 9) : h * 100 + rng.int(0, 9)
    if (!more && n - 10 < 0) return null
  } else n = more ? rng.int(100, 1100) : rng.int(200, 1200)
  const result = more ? n + step : n - step
  if (result < 0 || result > 1200 || n > 1200) return null
  const dir = more ? 'more' : 'less'
  if (level >= 4 && rng.next() < 0.6) {
    // Unknown start: step more than ? is result  ->  ? = n
    return {
      prompt: `${step} ${dir} than what number is ${fmt(result)}?`,
      display: { kind: 'text', text: `${step} ${dir} than ? is ${fmt(result)}` },
      answerType: 'number', answer: n,
      explanation: `Go back the other way: ${fmt(result)} ${more ? '-' : '+'} ${step} = ${fmt(n)}.`,
      tags: { step, dir, unknown: 'start' },
    }
  }
  const place = step === 10 ? 'tens' : 'hundreds'
  return {
    prompt: `What is ${step} ${dir} than ${fmt(n)}?`,
    display: { kind: 'text', text: `${step} ${dir} than ${fmt(n)}` },
    answerType: 'number', answer: result,
    explanation: `${step} ${dir} changes the ${place}: ${fmt(n)} ${more ? '+' : '-'} ${step} = ${fmt(result)}.`,
    tags: { step, dir, unknown: 'result' },
  }
}
