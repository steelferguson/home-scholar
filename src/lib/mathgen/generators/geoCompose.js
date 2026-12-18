import { pickChoices } from '../item.js'

// geo.compose: put shapes together and take them apart (TEKS 2.8D, 2.8E).
// display: { kind: 'compose', mode, pieces: [{ points, fill }], outline }
//   mode 'pieces': the pieces fit together, each its own color
//   mode 'cut':    the whole shape in one color, the cuts as dashed lines
//   mode 'apart':  the pieces pulled a little apart, to fit together in your head
// Shapes are data: every point is listed, so the tests can check that the
// pieces really tile the whole (areas add up) and the side counts are right.
// Level ladder:
//   from 1: how many triangles (squares, pieces) make this shape?
//   from 2: these pieces make what shape?
//   from 3: cut on the dashed lines: what shapes do you get?
//   from 4: pieces pulled apart: what shape do they make? how many sides does it have?
const A = '#fb923c', B = '#60a5fa', C = '#4ade80', D = '#facc15', E = '#c084fc', F = '#f472b6'
const COLORS = [A, B, C, D, E, F]
const H = [[185, 100], [142.5, 173.6], [57.5, 173.6], [15, 100], [57.5, 26.4], [142.5, 26.4]] // hexagon
const O = [100, 100]

// whole: the name of the made shape; sides: its sides; kind: what every piece
// is (null when the pieces differ); parts: the pieces in words (null when the
// pieces have no grade 2 name); alsoTrue: other part words that are also right.
export const TEMPLATES = [
  { id: 'sq2tri', whole: 'square', sides: 4, kind: 'triangle', parts: '2 triangles',
    outline: [[30, 30], [170, 30], [170, 170], [30, 170]],
    pieces: [[[30, 30], [170, 30], [170, 170]], [[30, 30], [170, 170], [30, 170]]] },
  { id: 'rect2sq', whole: 'rectangle', sides: 4, kind: 'square', parts: '2 squares', alsoTrue: ['a square and a rectangle', '2 rectangles'],
    outline: [[10, 55], [190, 55], [190, 145], [10, 145]],
    pieces: [[[10, 55], [100, 55], [100, 145], [10, 145]], [[100, 55], [190, 55], [190, 145], [100, 145]]] },
  { id: 'rectSqRect', whole: 'rectangle', sides: 4, kind: null, parts: 'a square and a rectangle', alsoTrue: ['2 rectangles'],
    outline: [[10, 60], [190, 60], [190, 140], [10, 140]],
    pieces: [[[10, 60], [90, 60], [90, 140], [10, 140]], [[90, 60], [190, 60], [190, 140], [90, 140]]] },
  { id: 'rect2tri', whole: 'rectangle', sides: 4, kind: 'triangle', parts: '2 triangles',
    outline: [[10, 50], [190, 50], [190, 150], [10, 150]],
    pieces: [[[10, 50], [190, 50], [10, 150]], [[190, 50], [190, 150], [10, 150]]] },
  { id: 'house', whole: 'pentagon', sides: 5, kind: null, parts: 'a square and a triangle',
    outline: [[100, 15], [150, 90], [150, 190], [50, 190], [50, 90]],
    pieces: [[[50, 90], [150, 90], [150, 190], [50, 190]], [[50, 90], [100, 15], [150, 90]]] },
  { id: 'hex6', whole: 'hexagon', sides: 6, kind: 'triangle', parts: '6 triangles',
    outline: H,
    pieces: H.map((p, i) => [O, p, H[(i + 1) % 6]]) },
  { id: 'hex3', whole: 'hexagon', sides: 6, kind: null, parts: null,
    outline: H,
    pieces: [[O, H[0], H[1], H[2]], [O, H[2], H[3], H[4]], [O, H[4], H[5], H[0]]] },
  { id: 'hex2', whole: 'hexagon', sides: 6, kind: null, parts: null,
    outline: H,
    pieces: [[H[0], H[1], H[2], H[3]], [H[3], H[4], H[5], H[0]]] },
  { id: 'tri4', whole: 'triangle', sides: 3, kind: 'triangle', parts: '4 triangles',
    outline: [[100, 20], [185, 167.2], [15, 167.2]],
    pieces: [[[100, 20], [142.5, 93.6], [57.5, 93.6]], [[142.5, 93.6], [185, 167.2], [100, 167.2]],
      [[57.5, 93.6], [100, 167.2], [15, 167.2]], [[142.5, 93.6], [100, 167.2], [57.5, 93.6]]] },
  { id: 'sq4', whole: 'square', sides: 4, kind: 'square', parts: '4 squares',
    outline: [[30, 30], [170, 30], [170, 170], [30, 170]],
    pieces: [[[30, 30], [100, 30], [100, 100], [30, 100]], [[100, 30], [170, 30], [170, 100], [100, 100]],
      [[30, 100], [100, 100], [100, 170], [30, 170]], [[100, 100], [170, 100], [170, 170], [100, 170]]] },
  { id: 'tri2', whole: 'triangle', sides: 3, kind: 'triangle', parts: '2 triangles',
    outline: [[100, 20], [180, 180], [20, 180]],
    pieces: [[[100, 20], [100, 180], [20, 180]], [[100, 20], [180, 180], [100, 180]]] },
  { id: 'rect3sq', whole: 'rectangle', sides: 4, kind: 'square', parts: '3 squares',
    outline: [[10, 70], [190, 70], [190, 130], [10, 130]],
    pieces: [[[10, 70], [70, 70], [70, 130], [10, 130]], [[70, 70], [130, 70], [130, 130], [70, 130]], [[130, 70], [190, 70], [190, 130], [130, 130]]] },
  { id: 'trap3', whole: 'quadrilateral', sides: 4, kind: 'triangle', parts: '3 triangles',
    outline: [[15, 150], [185, 150], [142.5, 76.4], [57.5, 76.4]],
    pieces: [[[15, 150], [100, 150], [57.5, 76.4]], [[57.5, 76.4], [100, 150], [142.5, 76.4]], [[100, 150], [185, 150], [142.5, 76.4]]] },
  { id: 'rhombus2', whole: 'quadrilateral', sides: 4, kind: 'triangle', parts: '2 triangles',
    outline: [[100, 20], [160, 100], [100, 180], [40, 100]],
    pieces: [[[100, 20], [160, 100], [40, 100]], [[40, 100], [160, 100], [100, 180]]] },
]

const WHOLES = ['triangle', 'square', 'rectangle', 'pentagon', 'hexagon', 'quadrilateral']
// Names that would also be right (a square is a rectangle and a quadrilateral),
// so they are never offered as wrong answers.
const ALSO = { square: ['rectangle', 'quadrilateral'], rectangle: ['quadrilateral', 'square'], quadrilateral: ['square', 'rectangle'] }
const PART_WORDS = [...new Set(TEMPLATES.map((t) => t.parts).filter(Boolean)), '2 rectangles', '5 triangles']
const an = (word) => (/^[aeiou]/.test(word) ? `an ${word}` : `a ${word}`)

const display = (t, mode, rng) => ({
  kind: 'compose', mode, outline: t.outline,
  pieces: t.pieces.map((points, i) => ({ points, fill: mode === 'cut' ? '#7dd3fc' : COLORS[(i + rng.int(0, 5)) % COLORS.length] })),
})

function nameWhole(t, mode, rng, prompt) {
  const wrong = WHOLES.filter((w) => w !== t.whole && !(ALSO[t.whole] || []).includes(w)).map((text) => ({ text }))
  const picked = pickChoices(rng, { text: t.whole }, rng.shuffle(wrong), 4)
  if (!picked) return null
  return {
    prompt,
    display: display(t, mode, rng),
    answerType: 'choice', ...picked,
    explanation: `Trace around the outside: it has ${t.sides} sides and ${t.sides} vertices, so it is ${an(t.whole)}.`,
    tags: { ask: 'whole', template: t.id, mode },
  }
}

export function generateGeoCompose({ level, rng }) {
  if (level === 1) {
    const t = rng.pick(TEMPLATES)
    const n = t.pieces.length
    const what = t.kind ? `${t.kind}s` : 'pieces'
    return {
      prompt: `How many ${what} make this shape?`,
      display: display(t, 'pieces', rng),
      answerType: 'number', answer: n,
      explanation: `Count each colored piece: ${n} ${what} make ${an(t.whole)}.`,
      tags: { ask: 'count', template: t.id },
    }
  }
  if (level === 2) {
    const t = rng.pick(TEMPLATES)
    return nameWhole(t, 'pieces', rng, `The ${t.pieces.length} pieces make what shape?`)
  }
  if (level === 3) {
    const t = rng.pick(TEMPLATES.filter((x) => x.parts))
    const wrong = PART_WORDS.filter((w) => w !== t.parts && !(t.alsoTrue || []).includes(w)).map((text) => ({ text }))
    const picked = pickChoices(rng, { text: t.parts }, rng.shuffle(wrong), 3)
    if (!picked) return null
    return {
      prompt: 'Cut on the dashed lines. What shapes do you get?',
      display: display(t, 'cut', rng),
      answerType: 'choice', ...picked,
      explanation: `The dashed lines cut ${an(t.whole)} into ${t.parts}.`,
      tags: { ask: 'parts', template: t.id },
    }
  }
  const t = rng.pick(TEMPLATES)
  if (rng.next() < 0.5) return nameWhole(t, 'apart', rng, 'Slide these pieces together. What shape do they make?')
  return {
    prompt: 'The pieces fit together. How many sides does the new shape have?',
    display: display(t, 'pieces', rng),
    answerType: 'number', answer: t.sides,
    explanation: `Count only the sides around the outside: ${an(t.whole)} has ${t.sides} sides.`,
    tags: { ask: 'sides', template: t.id },
  }
}
