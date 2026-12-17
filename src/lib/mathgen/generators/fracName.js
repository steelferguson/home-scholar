import { pickChoices } from '../item.js'

// frac.name: halves, fourths and eighths of a shape.
// Level ladder:
//   from 1: one part of 2 or 4 shaded: one half or one fourth?
//   from 2: which picture shows one half, one fourth or one eighth? (picture choices)
//   from 3: several parts shaded ("three fourths"); how many fourths make a whole?
//   from 4: count parts past one whole (two shapes, "five fourths"); more parts means smaller parts
export const PART_NAMES = { 2: ['half', 'halves'], 4: ['fourth', 'fourths'], 8: ['eighth', 'eighths'] }
const COUNT = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen']
export const fractionWords = (shaded, parts) => `${COUNT[shaded]} ${PART_NAMES[parts][shaded === 1 ? 0 : 1]}`

const shapeFor = (rng, parts) => (parts === 8 ? rng.pick(['circle', 'rect']) : rng.pick(['circle', 'rect', 'square']))

export function generateFracName({ level, rng }) {
  if (level === 1) {
    const parts = rng.pick([2, 4])
    const picked = pickChoices(rng, { text: fractionWords(1, parts) },
      [2, 4, 8].filter((p) => p !== parts).map((p) => ({ text: fractionWords(1, p) })), 3)
    if (!picked) return null
    return {
      prompt: 'What part is shaded?',
      display: { kind: 'fraction', shape: shapeFor(rng, parts), parts, shaded: 1 },
      answerType: 'choice', ...picked,
      explanation: `The shape has ${parts} equal parts and 1 is shaded: ${fractionWords(1, parts)}.`,
      tags: { shaded: 1, parts },
    }
  }
  if (level === 2) {
    const parts = rng.pick([2, 4, 8])
    const shape = shapeFor(rng, 8)
    const correct = { display: { kind: 'fraction', shape, parts, shaded: 1 } }
    const wrong = [[1, 3], [2, 4], [1, 8], [1, 4], [1, 2], [3, 4], [1, 6]]
      .filter(([s, p]) => !(s === 1 && p === parts))
      .map(([s, p]) => ({ display: { kind: 'fraction', shape, parts: p, shaded: s } }))
    const picked = pickChoices(rng, correct, rng.shuffle(wrong))
    if (!picked) return null
    return {
      prompt: `Which picture shows ${fractionWords(1, parts)} shaded?`,
      display: null,
      answerType: 'choice', ...picked,
      explanation: `${fractionWords(1, parts)} means ${parts} equal parts with 1 shaded.`,
      tags: { shaded: 1, parts },
    }
  }
  if (level === 3) {
    if (rng.next() < 0.3) {
      const parts = rng.pick([2, 4, 8])
      return {
        prompt: `How many ${PART_NAMES[parts][1]} make one whole?`,
        display: { kind: 'fraction', shape: shapeFor(rng, parts), parts, shaded: parts },
        answerType: 'number', answer: parts,
        explanation: `A whole cut into ${PART_NAMES[parts][1]} has ${parts} equal parts.`,
        tags: { ask: 'whole', parts },
      }
    }
    const parts = rng.pick([4, 8])
    const shaded = rng.int(2, parts - 1)
    const wrong = [fractionWords(parts - shaded, parts), fractionWords(shaded, parts === 4 ? 8 : 4), fractionWords(1, parts),
      fractionWords(shaded - 1, parts), fractionWords(Math.min(parts, shaded + 1), parts)]
    const picked = pickChoices(rng, { text: fractionWords(shaded, parts) }, rng.shuffle(wrong).filter((w) => w !== fractionWords(shaded, parts)).map((text) => ({ text })))
    if (!picked) return null
    return {
      prompt: 'What part is shaded?',
      display: { kind: 'fraction', shape: shapeFor(rng, parts), parts, shaded },
      answerType: 'choice', ...picked,
      explanation: `${shaded} of the ${parts} equal parts are shaded: ${fractionWords(shaded, parts)}.`,
      tags: { shaded, parts },
    }
  }
  if (rng.next() < 0.35) {
    // More parts means smaller parts.
    const [p1, p2] = rng.sample([2, 4, 8], 2)
    const wantBig = rng.next() < 0.5
    const answerParts = wantBig ? Math.min(p1, p2) : Math.max(p1, p2)
    const picked = pickChoices(rng, { text: fractionWords(1, answerParts) }, [{ text: fractionWords(1, answerParts === p1 ? p2 : p1) }], 2)
    if (!picked) return null
    return {
      prompt: `Which part is ${wantBig ? 'bigger' : 'smaller'}?`,
      display: { kind: 'fraction', shape: 'rect', parts: p1, shaded: 1, also: { parts: p2, shaded: 1 } },
      answerType: 'choice', ...picked,
      explanation: `More parts means smaller parts, so one ${PART_NAMES[Math.min(p1, p2)][0]} is bigger than one ${PART_NAMES[Math.max(p1, p2)][0]}.`,
      tags: { ask: wantBig ? 'bigger' : 'smaller', parts: [p1, p2] },
    }
  }
  const parts = rng.pick([2, 4, 8])
  const shaded = rng.int(parts + 1, 2 * parts - 1)
  return {
    prompt: `How many ${PART_NAMES[parts][1]} are shaded?`,
    display: { kind: 'fraction', shape: shapeFor(rng, parts), parts, shaded, wholes: 2 },
    answerType: 'number', answer: shaded,
    explanation: `One whole is ${parts} ${PART_NAMES[parts][1]}, plus ${shaded - parts} more: ${fractionWords(shaded, parts)}.`,
    tags: { shaded, parts },
  }
}
