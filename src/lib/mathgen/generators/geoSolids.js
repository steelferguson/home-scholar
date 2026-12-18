import { pickChoices } from '../item.js'
import { SOLIDS } from './geoShapes.js'

// geo.solids: classify and sort 3D solids by their attributes (TEKS 2.8B).
// Solids: sphere, cone, cylinder, cube, rectangular prism, triangular prism.
// A cube is a special rectangular prism, so those two are never both choices.
// Edges and vertices are only asked of the flat-faced solids.
// Level ladder:
//   from 1: which one can roll (or cannot)? picture choices; name an easy solid
//   from 2: a real thing has the shape of which solid?
//   from 3: count faces, edges or vertices (flat faces on curved solids); how many faces are triangles?
//   from 4: name the solid from clues
export const PARTS = {
  cube: { faces: 6, edges: 12, vertices: 8 },
  rect_prism: { faces: 6, edges: 12, vertices: 8 },
  tri_prism: { faces: 5, edges: 9, vertices: 6 },
}
const THINGS = [
  { text: 'a soup can', emoji: '🥫', solid: 'cylinder' },
  { text: 'a soccer ball', emoji: '⚽', solid: 'sphere' },
  { text: 'a basketball', emoji: '🏀', solid: 'sphere' },
  { text: 'a globe', emoji: '🌐', solid: 'sphere' },
  { text: 'an ice cream cone', emoji: '🍦', solid: 'cone' },
  { text: 'a party hat', emoji: '🥳', solid: 'cone' },
  { text: 'a number cube', emoji: '🎲', solid: 'cube' },
  { text: 'an ice cube', emoji: '🧊', solid: 'cube' },
  { text: 'a cereal box', emoji: '📦', solid: 'rect_prism' },
  { text: 'a brick', emoji: '🧱', solid: 'rect_prism' },
  { text: 'a tent', emoji: '⛺', solid: 'tri_prism' },
  { text: 'a cheese wedge', emoji: '🧀', solid: 'tri_prism' },
  { text: 'a drum', emoji: '🥁', solid: 'cylinder' },
  { text: 'a candle', emoji: '🕯️', solid: 'cylinder' },
]
const CLUES = [
  { solid: 'sphere', text: 'I have no flat faces. I roll every way.' },
  { solid: 'cone', text: 'I have 1 flat face shaped like a circle and 1 point on top.' },
  { solid: 'cylinder', text: 'I have 2 flat faces shaped like circles. I can roll.' },
  { solid: 'cube', text: 'I have 6 flat faces. Every face is a square.' },
  { solid: 'tri_prism', text: 'I have 5 flat faces: 2 triangles and 3 rectangles.' },
  { solid: 'rect_prism', text: 'I have 6 flat faces. Some faces are rectangles that are not squares.' },
  { solid: 'tri_prism', text: 'I have 6 vertices and 9 edges.' },
  { solid: 'cube', text: 'I have 8 vertices, 12 edges, and all my edges are the same length.' },
]
const an = (word) => (/^[aeiou]/.test(word) ? `an ${word}` : `a ${word}`)
const nameOf = (key) => SOLIDS[key].name
const KEYS = Object.keys(SOLIDS)
// Wrong solid names for a right one: never the cube and rectangular prism together.
const BOXES = ['cube', 'rect_prism']
function rivals(rng, key) {
  const out = []
  for (const k of rng.shuffle(KEYS)) {
    if (k === key) continue
    if (BOXES.includes(k) && (BOXES.includes(key) || out.some((o) => BOXES.includes(o)))) continue
    out.push(k)
  }
  return out
}
// Faces of one shape: [solid, face shape, how many].
const FACE_SHAPES = [['tri_prism', 'triangles', 2], ['tri_prism', 'rectangles', 3], ['cube', 'squares', 6], ['cylinder', 'circles', 2], ['cone', 'circles', 1]]

export function generateGeoSolids({ level, rng }) {
  if (level === 1) {
    if (rng.next() < 0.5) {
      const rolls = rng.next() < 0.5 // ask which one CAN roll
      const pool = KEYS.filter((k) => SOLIDS[k].rolls === rolls)
      const others = KEYS.filter((k) => SOLIDS[k].rolls !== rolls)
      const key = rng.pick(pool)
      const picked = pickChoices(rng, { display: { kind: 'solid', solid: key } }, rng.shuffle(others).map((k) => ({ display: { kind: 'solid', solid: k } })), 3)
      if (!picked) return null
      return {
        prompt: rolls ? 'Which one can roll?' : 'Which one cannot roll?',
        display: null,
        answerType: 'choice', ...picked,
        explanation: rolls ? `${an(nameOf(key))} has a curved surface, so it can roll.` : `${an(nameOf(key))} has only flat faces, so it slides but does not roll.`,
        tags: { ask: rolls ? 'rolls' : 'no_roll', solid: key },
      }
    }
    const easy = ['sphere', 'cube', 'cylinder', 'cone']
    const key = rng.pick(easy)
    const picked = pickChoices(rng, { text: nameOf(key) }, easy.filter((k) => k !== key).map((k) => ({ text: nameOf(k) })), 3)
    if (!picked) return null
    return {
      prompt: 'What is the name of this solid?',
      display: { kind: 'solid', solid: key },
      answerType: 'choice', ...picked,
      explanation: `This is ${an(nameOf(key))}.`,
      tags: { ask: 'name', solid: key },
    }
  }
  if (level === 2) {
    const t = rng.pick(THINGS)
    const picked = pickChoices(rng, { text: nameOf(t.solid) }, rivals(rng, t.solid).map((k) => ({ text: nameOf(k) })), 3)
    if (!picked) return null
    return {
      prompt: `${t.text[0].toUpperCase()}${t.text.slice(1)} has the shape of which solid?`,
      display: { kind: 'scene', emoji: t.emoji, text: t.text },
      answerType: 'choice', ...picked,
      explanation: `${t.text[0].toUpperCase()}${t.text.slice(1)} is shaped like ${an(nameOf(t.solid))}.`,
      tags: { ask: 'thing', solid: t.solid, thing: t.text },
    }
  }
  if (level === 3 && rng.next() < 0.3) {
    const [key, shape, answer] = rng.pick(FACE_SHAPES)
    return {
      prompt: `How many flat faces of ${an(nameOf(key))} are ${shape}?`,
      display: { kind: 'solid', solid: key },
      answerType: 'number', answer,
      explanation: `${an(nameOf(key))[0].toUpperCase()}${an(nameOf(key)).slice(1)} has ${answer} ${answer === 1 ? shape.replace(/s$/, '') : shape} for flat faces.`,
      tags: { ask: 'face_shape', solid: key, shape },
    }
  }
  if (level === 3) {
    const key = rng.pick(KEYS)
    const flat = !PARTS[key]
    const ask = flat ? 'faces' : rng.pick(['faces', 'edges', 'vertices'])
    const answer = flat ? SOLIDS[key].flat : PARTS[key][ask]
    const how = { faces: 'Count every flat side, even the ones in the back', edges: 'Edges are where two faces meet. Count the ones in the back too', vertices: 'Vertices are the corners. Count the ones in the back too' }[ask]
    return {
      prompt: `How many ${ask === 'faces' && flat ? 'flat faces' : ask} does ${an(nameOf(key))} have?`,
      display: { kind: 'solid', solid: key },
      answerType: 'number', answer,
      explanation: `${how}: ${an(nameOf(key))} has ${answer} ${ask === 'faces' && flat ? 'flat faces' : ask}.`.replace(/ 1 (flat faces|faces)/, ' 1 flat face'),
      tags: { ask, solid: key },
    }
  }
  const clue = rng.pick(CLUES)
  const picked = pickChoices(rng, { text: nameOf(clue.solid) }, rivals(rng, clue.solid).map((k) => ({ text: nameOf(k) })), 4)
  if (!picked) return null
  return {
    prompt: `${clue.text} What am I?`,
    say: `Guess the solid. ${clue.text} What am I?`,
    display: null,
    answerType: 'choice', ...picked,
    explanation: `${an(nameOf(clue.solid))[0].toUpperCase()}${an(nameOf(clue.solid)).slice(1)} matches every clue.`,
    tags: { ask: 'clue', solid: clue.solid, clue: clue.text },
  }
}
