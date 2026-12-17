import { fmt } from '../item.js'
import { THINGS, twoNames } from '../words.js'

// wp.two_step: two-step word problems. Tags carry the two steps as equations.
// Level ladder:
//   from 1: add three groups, total within 20
//   from 2: get some, then lose some, within 50
//   from 3: compare then combine ("B has 8 more than A. How many together?"), within 100
//   from 4: all of the above plus lose-then-lose, within 1,000
const KINDS = [
  { name: 'three_parts', from: 1 },
  { name: 'gain_then_lose', from: 2 },
  { name: 'compare_then_total', from: 3 },
  { name: 'lose_twice', from: 4 },
]

export function generateWpTwoStep({ level, rng }) {
  const max = [20, 50, 100, 1000][level - 1]
  const lo = level === 4 ? 40 : 1
  const kinds = KINDS.filter((k) => level >= k.from)
  const kind = rng.pick(kinds)
  const thing = rng.pick(THINGS)
  const [p, q] = twoNames(rng)
  const N = (k) => `${fmt(k)} ${k === 1 ? thing.one : thing.many}`
  let story, question, answer, steps
  if (kind.name === 'three_parts') {
    const a = rng.int(lo, Math.floor(max / 3)), b = rng.int(lo, Math.floor(max / 3)), c = rng.int(lo, Math.floor(max / 3))
    story = `${p} has ${N(a)}. ${q} has ${N(b)}. Then ${p} ${thing.get} ${fmt(c)} more.`
    question = `How many ${thing.many} do ${p} and ${q} have in all?`
    answer = a + b + c; steps = [[a, '+', b, a + b], [a + b, '+', c, answer]]
  } else if (kind.name === 'gain_then_lose') {
    const a = rng.int(Math.max(lo, 5), Math.floor(max / 2)), b = rng.int(lo, Math.floor(max / 2))
    const c = rng.int(1, a + b - 1)
    story = `${p} has ${N(a)}. ${p} ${thing.get} ${fmt(b)} more. Then ${p} ${thing.lose} ${fmt(c)}.`
    question = `How many ${thing.many} does ${p} have now?`
    answer = a + b - c; steps = [[a, '+', b, a + b], [a + b, '-', c, answer]]
  } else if (kind.name === 'compare_then_total') {
    const a = rng.int(Math.max(lo, 3), Math.floor(max / 3)), d = rng.int(1, Math.floor(max / 3))
    story = `${p} has ${N(a)}. ${q} has ${fmt(d)} more than ${p}.`
    question = `How many ${thing.many} do they have together?`
    answer = a + (a + d); steps = [[a, '+', d, a + d], [a, '+', a + d, answer]]
  } else {
    const a = rng.int(Math.floor(max / 2), max), b = rng.int(lo, Math.floor(a / 3)), c = rng.int(lo, Math.floor(a / 3))
    story = `${p} has ${N(a)}. ${p} ${thing.lose} ${fmt(b)}. Later ${p} ${thing.lose} ${fmt(c)} more.`
    question = `How many ${thing.many} does ${p} have left?`
    answer = a - b - c; steps = [[a, '-', b, a - b], [a - b, '-', c, answer]]
  }
  if (answer < 1 || answer > max) return null
  const explanation = `First ${steps[0][0]} ${steps[0][1]} ${steps[0][2]} = ${steps[0][3]}. Then ${steps[1][0]} ${steps[1][1]} ${steps[1][2]} = ${fmt(answer)}.`
  return {
    prompt: `${story} ${question}`,
    display: { kind: 'story', text: story, question, emoji: thing.emoji },
    answerType: 'number', answer, explanation,
    say: `${story} ${question}`,
    tags: { structure: kind.name, steps },
  }
}
