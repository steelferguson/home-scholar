import { pickChoices, fixedChoices } from '../item.js'
import { PART_NAMES, fractionWords } from './fracName.js'
import { twoNames } from '../words.js'

// frac.compare: more equal parts means smaller parts (TEKS 2.3B), and what
// counts as equal parts at all (2.3D: examples and non-examples).
// Level ladder:
//   from 1: two same-size shapes cut into 2, 4 or 8: tap the one with bigger (or smaller) parts
//   from 2: one half, one fourth, one eighth: which part is bigger or smaller? (bars shown)
//   from 3: which shape shows halves, fourths or eighths? (a non-example cut into unequal parts)
//   from 4: share stories ("who gets more?") and put one half, one fourth, one eighth in order
const STORIES = [
  { whole: 'pizza', emoji: '🍕', verb: 'eats' },
  { whole: 'sandwich', emoji: '🥪', verb: 'eats' },
  { whole: 'pan of brownies', emoji: '🍫', verb: 'gets' },
  { whole: 'garden', emoji: '🌻', verb: 'plants' },
  { whole: 'pie', emoji: '🥧', verb: 'eats' },
  { whole: 'poster', emoji: '🖼️', verb: 'paints' },
]

export function generateFracCompare({ level, rng }) {
  if (level === 1) {
    const [p1, p2] = rng.sample([2, 4, 8], 2)
    const shape = rng.pick(['circle', 'rect'])
    const wantBig = rng.next() < 0.5
    const right = wantBig ? Math.min(p1, p2) : Math.max(p1, p2)
    const wrong = right === p1 ? p2 : p1
    const pic = (parts) => ({ display: { kind: 'fraction', shape, parts, shaded: 1 } })
    const picked = pickChoices(rng, pic(right), [pic(wrong)], 2)
    if (!picked) return null
    return {
      prompt: `Both shapes are the same size. Tap the one with ${wantBig ? 'bigger' : 'smaller'} parts.`,
      display: null,
      answerType: 'choice', ...picked,
      explanation: `A whole cut into ${right} equal parts has ${wantBig ? 'bigger' : 'smaller'} parts than the same whole cut into ${wrong}. ${wantBig ? 'Fewer parts means bigger parts.' : 'More parts means smaller parts.'}`,
      tags: { ask: wantBig ? 'bigger' : 'smaller', parts: [p1, p2], right },
    }
  }
  if (level === 2) {
    const [p1, p2] = rng.sample([2, 4, 8], 2)
    const wantBig = rng.next() < 0.5
    const right = wantBig ? Math.min(p1, p2) : Math.max(p1, p2)
    const wrong = right === p1 ? p2 : p1
    const picked = pickChoices(rng, { text: fractionWords(1, right) }, [{ text: fractionWords(1, wrong) }], 2)
    if (!picked) return null
    return {
      prompt: `Which is ${wantBig ? 'bigger' : 'smaller'}: ${fractionWords(1, p1)} or ${fractionWords(1, p2)} of the same bar?`,
      display: { kind: 'fraction', shape: 'rect', parts: p1, shaded: 1, also: { parts: p2, shaded: 1 } },
      answerType: 'choice', ...picked,
      explanation: `One ${PART_NAMES[Math.min(p1, p2)][0]} is cut from fewer parts, so it is bigger than one ${PART_NAMES[Math.max(p1, p2)][0]}.`,
      tags: { ask: wantBig ? 'bigger' : 'smaller', parts: [p1, p2], right },
    }
  }
  if (level === 3) {
    const parts = rng.pick([2, 4, 8])
    const shape = parts === 8 ? 'rect' : rng.pick(['circle', 'rect'])
    const right = { display: { kind: 'fraction', shape, parts, shaded: 0 } }
    const wrong = [
      { display: { kind: 'fraction', shape, parts, shaded: 0, unequal: true } },
      ...[2, 4, 8].filter((p) => p !== parts).map((p) => ({ display: { kind: 'fraction', shape, parts: p, shaded: 0 } })),
    ]
    // The unequal non-example is always one of the choices: it is the point.
    const picked = pickChoices(rng, right, [wrong[0], ...rng.shuffle(wrong.slice(1))], 3)
    if (!picked) return null
    return {
      prompt: `Which shape is cut into ${PART_NAMES[parts][1]}?`,
      display: null,
      answerType: 'choice', ...picked,
      explanation: `${PART_NAMES[parts][1][0].toUpperCase()}${PART_NAMES[parts][1].slice(1)} means ${parts} equal parts. Same number of parts is not enough: they must be the same size.`,
      tags: { ask: 'equal', parts },
    }
  }
  if (rng.next() < 0.6) {
    const s = rng.pick(STORIES)
    const [p, q] = twoNames(rng)
    const [a, b] = rng.sample([2, 4, 8], 2)
    const wantMore = rng.next() < 0.6
    const winner = (wantMore ? a < b : a > b) ? p : q
    const story = `Two ${s.whole === 'pan of brownies' ? 'pans of brownies' : `${s.whole}s`} are the same size. ${p} ${s.verb} ${fractionWords(1, a)} of one. ${q} ${s.verb} ${fractionWords(1, b)} of the other.`
    const question = `Who ${s.verb} ${wantMore ? 'more' : 'less'}?`
    return {
      prompt: `${story} ${question}`,
      say: `${story} ${question}`,
      display: { kind: 'story', emoji: s.emoji, text: story, question },
      answerType: 'choice', ...fixedChoices([p, q], winner),
      explanation: `One ${PART_NAMES[Math.min(a, b)][0]} is bigger than one ${PART_NAMES[Math.max(a, b)][0]}, so ${winner} ${s.verb} ${wantMore ? 'more' : 'less'}.`,
      tags: { ask: wantMore ? 'more' : 'less', parts: [a, b], winner },
    }
  }
  const up = rng.next() < 0.5 // smallest first
  const order = up ? [8, 4, 2] : [2, 4, 8]
  const shown = rng.shuffle([2, 4, 8])
  if (shown.every((v, i) => v === order[i])) shown.reverse()
  return {
    prompt: `Put the parts of the same whole in order from ${up ? 'smallest to biggest' : 'biggest to smallest'}.`,
    display: { kind: 'order', direction: up ? 'up' : 'down', first: up ? 'smallest' : 'biggest', last: up ? 'biggest' : 'smallest' },
    answerType: 'order',
    choices: shown.map((v) => ({ text: fractionWords(1, v), value: v })),
    answer: order,
    explanation: 'One half is the biggest part, then one fourth, then one eighth. More parts means smaller parts.',
    tags: { ask: 'order', up },
  }
}
