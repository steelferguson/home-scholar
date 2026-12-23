import { fmt } from '../item.js'
import { THINGS, twoNames } from '../words.js'

// wp.add_sub: one-step word problems from templates.
// Structures: join, separate, compare, part-whole. Unknown: result, change, start
// (join/separate), difference, bigger, smaller (compare), whole, part (part-whole).
// Every item carries tags { structure, unknown, operation, equation: [a, op, b, c] }.
// Level ladder:
//   from 1: join and separate, result unknown, within 20
//   from 2: adds part-whole (whole and part unknown) and change unknown, within 100
//   from 3: adds start unknown and all three compare forms, within 100
//   from 4: everything, within 1,000
const STRUCTURES = [
  { structure: 'join', unknown: 'result', from: 1 },
  { structure: 'separate', unknown: 'result', from: 1 },
  { structure: 'part_whole', unknown: 'whole', from: 2 },
  { structure: 'part_whole', unknown: 'part', from: 2 },
  { structure: 'join', unknown: 'change', from: 2 },
  { structure: 'separate', unknown: 'change', from: 2 },
  { structure: 'join', unknown: 'start', from: 3 },
  { structure: 'separate', unknown: 'start', from: 3 },
  { structure: 'compare', unknown: 'difference', from: 3 },
  { structure: 'compare', unknown: 'bigger', from: 3 },
  { structure: 'compare', unknown: 'smaller', from: 3 },
]

const COLORS = [['red', 'blue'], ['big', 'small'], ['green', 'yellow'], ['striped', 'spotted']]

export function generateWpAddSub({ level, rng }) {
  const max = level === 1 ? 20 : level <= 3 ? 100 : 1000
  const min = level === 4 ? 100 : 5
  const pool = STRUCTURES.filter((s) => level >= s.from)
  // Lean on the newest structures, keep the old ones warm.
  const fresh = pool.filter((s) => s.from === level)
  const shape = fresh.length && rng.next() < 0.5 ? rng.pick(fresh) : rng.pick(pool)
  const thing = rng.pick(THINGS)
  const [p, q] = twoNames(rng)
  // big = small + diff; every story is built from these three numbers.
  const big = rng.int(min, max)
  const small = rng.int(Math.max(1, Math.floor(big / 6)), big - 1)
  const diff = big - small
  if (small < 1 || diff < 1) return null
  const N = (k) => `${fmt(k)} ${k === 1 ? thing.one : thing.many}`
  let story, question, answer, equation, operation
  const key = `${shape.structure}:${shape.unknown}`
  switch (key) {
    case 'join:result':
      story = `${p} has ${N(small)}. ${p} ${thing.get} ${fmt(diff)} more.`
      question = `How many ${thing.many} does ${p} have now?`
      answer = big; equation = [small, '+', diff, big]; operation = 'add'; break
    case 'join:change':
      story = `${p} has ${N(small)}. ${p} ${thing.get} some more. Now ${p} has ${N(big)}.`
      question = `How many more ${thing.many} did ${p} get?`
      answer = diff; equation = [small, '+', diff, big]; operation = 'sub'; break
    case 'join:start':
      story = `${p} had some ${thing.many}. Then ${p} ${thing.get} ${fmt(diff)} more. Now ${p} has ${N(big)}.`
      question = `How many ${thing.many} did ${p} have at first?`
      answer = small; equation = [small, '+', diff, big]; operation = 'sub'; break
    case 'separate:result':
      story = `${p} has ${N(big)}. ${p} ${thing.lose} ${fmt(diff)} of them.`
      question = `How many ${thing.many} does ${p} have left?`
      answer = small; equation = [big, '-', diff, small]; operation = 'sub'; break
    case 'separate:change':
      story = `${p} has ${N(big)}. ${p} ${thing.lose} some. Now ${p} has ${N(small)} left.`
      question = `How many ${thing.many} are gone?`
      answer = diff; equation = [big, '-', diff, small]; operation = 'sub'; break
    case 'separate:start':
      story = `${p} had some ${thing.many}. ${p} ${thing.lose} ${fmt(diff)} of them. Now ${p} has ${N(small)} left.`
      question = `How many ${thing.many} did ${p} have at first?`
      answer = big; equation = [big, '-', diff, small]; operation = 'add'; break
    case 'part_whole:whole': {
      const [c1, c2] = rng.pick(COLORS)
      story = `A ${thing.place} has ${fmt(small)} ${c1} ${thing.many} and ${fmt(diff)} ${c2} ${thing.many}.`
      question = `How many ${thing.many} are ${thing.place === 'shelf' ? 'on' : 'in'} the ${thing.place}?`
      answer = big; equation = [small, '+', diff, big]; operation = 'add'; break
    }
    case 'part_whole:part': {
      const [c1, c2] = rng.pick(COLORS)
      story = `A ${thing.place} has ${N(big)}. ${fmt(small)} ${small === 1 ? 'is' : 'are'} ${c1}. The rest are ${c2}.`
      question = `How many ${thing.many} are ${c2}?`
      answer = diff; equation = [small, '+', diff, big]; operation = 'sub'; break
    }
    case 'compare:difference':
      story = `${p} has ${N(big)}. ${q} has ${N(small)}.`
      question = `How many more ${thing.many} does ${p} have than ${q}?`
      answer = diff; equation = [small, '+', diff, big]; operation = 'sub'; break
    case 'compare:bigger':
      story = `${q} has ${N(small)}. ${p} has ${fmt(diff)} more than ${q}.`
      question = `How many ${thing.many} does ${p} have?`
      answer = big; equation = [small, '+', diff, big]; operation = 'add'; break
    case 'compare:smaller':
      story = `${p} has ${N(big)}. ${q} has ${fmt(diff)} fewer than ${p}.`
      question = `How many ${thing.many} does ${q} have?`
      answer = small; equation = [big, '-', diff, small]; operation = 'sub'; break
    default: return null
  }
  const [a, op, b, c] = equation
  const explanation = answer === big
    ? `Add: ${fmt(small)} + ${fmt(diff)} = ${fmt(big)}.`
    : answer === small
      ? `Subtract: ${fmt(big)} - ${fmt(diff)} = ${fmt(small)}.`
      : `Subtract: ${fmt(big)} - ${fmt(small)} = ${fmt(diff)}.`
  return {
    prompt: `${story} ${question}`,
    display: { kind: 'story', text: story, question, emoji: thing.emoji },
    answerType: 'number', answer, explanation,
    say: `${story} ${question}`,
    tags: { structure: shape.structure, unknown: shape.unknown, operation, equation: [a, op, b, c] },
  }
}

