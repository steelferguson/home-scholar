import { pickChoices } from '../item.js'

// geo.shapes: sides and vertices of polygons; name the 3D solid.
// Level ladder:
//   from 1: count the sides of a triangle, square, rectangle, pentagon or hexagon
//   from 2: count vertices (3 to 8 sides); name a polygon by its sides
//   from 3: polygons up to 12 sides; name a 3D solid from a picture
//   from 4: name a shape from a description ("8 sides"), 3D solid faces and rolling
export const POLYGON_NAMES = { 3: 'triangle', 4: 'quadrilateral', 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon', 9: 'nonagon', 10: 'decagon', 12: 'dodecagon' }
export const SOLIDS = {
  sphere: { name: 'sphere', rolls: true, flat: 0 },
  cone: { name: 'cone', rolls: true, flat: 1 },
  cylinder: { name: 'cylinder', rolls: true, flat: 2 },
  cube: { name: 'cube', rolls: false, flat: 6 },
  rect_prism: { name: 'rectangular prism', rolls: false, flat: 6 },
  tri_prism: { name: 'triangular prism', rolls: false, flat: 5 },
}
const TEXT_NAMES = [3, 4, 5, 6, 8]
const an = (word) => (/^[aeiou]/.test(word) ? `an ${word}` : `a ${word}`)

export function generateGeoShapes({ level, rng }) {
  const roll = rng.next()
  if (level >= 3 && roll < (level === 3 ? 0.4 : 0.35)) {
    const key = rng.pick(Object.keys(SOLIDS))
    const solid = SOLIDS[key]
    const picked = pickChoices(rng, { text: solid.name }, rng.shuffle(Object.values(SOLIDS).filter((s) => s !== solid)).map((s) => ({ text: s.name })))
    if (!picked) return null
    return {
      prompt: 'What is the name of this solid?',
      display: { kind: 'solid', solid: key },
      answerType: 'choice', ...picked,
      explanation: `This is ${an(solid.name)}. It has ${solid.flat === 0 ? 'no flat faces' : `${solid.flat} flat face${solid.flat === 1 ? '' : 's'}`}${solid.rolls ? ' and it can roll' : ''}.`,
      tags: { ask: 'solid', solid: key },
    }
  }
  if (level === 4 && roll < 0.55) {
    const key = rng.pick(Object.keys(SOLIDS))
    const solid = SOLIDS[key]
    return {
      prompt: `How many flat faces does ${an(solid.name)} have?`,
      display: { kind: 'solid', solid: key },
      answerType: 'number', answer: solid.flat,
      explanation: `${an(solid.name)} has ${solid.flat} flat face${solid.flat === 1 ? '' : 's'}.`,
      tags: { ask: 'faces', solid: key },
    }
  }
  const sidesPool = level === 1 ? [3, 4, 5, 6] : level === 2 ? [3, 4, 5, 6, 7, 8] : [3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
  const sides = rng.pick(sidesPool)
  const variant = sides === 4 ? rng.pick(['square', 'rect', 'quad']) : rng.pick(['regular', 'regular', 'irregular'])
  const display = { kind: 'polygon', sides, variant, rotate: rng.int(0, 3) * 15 }
  const nameOf = (s) => POLYGON_NAMES[s] || `${s}-sided shape`
  if (level >= 2 && TEXT_NAMES.includes(sides) && rng.next() < 0.35) {
    const wrong = TEXT_NAMES.filter((s) => s !== sides).map((s) => ({ text: POLYGON_NAMES[s] }))
    const fromText = level === 4
    const picked = pickChoices(rng, { text: POLYGON_NAMES[sides] }, rng.shuffle(wrong))
    if (!picked) return null
    return {
      prompt: fromText ? `A shape has ${sides} sides and ${sides} vertices. What is it?` : 'What is the name of this shape?',
      display: fromText ? null : display,
      answerType: 'choice', ...picked,
      explanation: `${an(POLYGON_NAMES[sides])} has ${sides} sides and ${sides} vertices.`,
      tags: { ask: 'name', sides },
    }
  }
  const ask = level === 1 ? 'sides' : rng.pick(['sides', 'vertices'])
  return {
    prompt: `How many ${ask} does this shape have?`,
    display, answerType: 'number', answer: sides,
    explanation: `Count each ${ask === 'sides' ? 'straight side' : 'corner'}: ${an(nameOf(sides))} has ${sides} ${ask}.`,
    tags: { ask, sides },
  }
}
