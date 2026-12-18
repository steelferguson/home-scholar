import { fixedChoices } from '../item.js'

// meas.area: area by covering a rectangle with square units and counting (TEKS 2.9F).
// display: { kind: 'area', shapes: [{ rows, cols, fill: 'all' | 'edges', label? }] }
//   'all' draws every square; 'edges' draws the top row and left column of
//   squares and leaves the rest of the rectangle empty to finish in your head.
// Level ladder:
//   from 1: every square shown, up to 4 by 5: count them
//   from 2: every square shown, up to 5 by 6
//   from 3: only the top row and the left column shown (up to 5 by 6): how many squares cover it?
//   from 4: which of two rectangles covers more squares; rows-of-tiles stories
const rowsText = (rows, cols) => Array.from({ length: rows }, () => cols).join(' + ')

export function generateMeasArea({ level, rng }) {
  if (level <= 2) {
    const rows = rng.int(2, level === 1 ? 4 : 5)
    const cols = rng.int(level === 1 ? 2 : 3, level === 1 ? 5 : 6)
    if (level === 2 && rows * cols < 10) return null
    return {
      prompt: rng.pick(['How many squares cover the rectangle?', 'The area is how many squares? Count them.']),
      display: { kind: 'area', shapes: [{ rows, cols, fill: 'all' }] },
      answerType: 'number', answer: rows * cols, unit: 'squares',
      explanation: `Count row by row: ${rows} rows of ${cols} is ${rowsText(rows, cols)} = ${rows * cols} squares.`,
      tags: { ask: 'count', rows, cols },
    }
  }
  if (level === 3) {
    const rows = rng.int(2, 5)
    const cols = rng.int(3, 6)
    return {
      prompt: rng.pick(['Some squares are missing. How many squares would cover the whole rectangle?', 'Finish covering it in your head. How many squares in all?']),
      display: { kind: 'area', shapes: [{ rows, cols, fill: 'edges' }] },
      answerType: 'number', answer: rows * cols, unit: 'squares',
      explanation: `The top row has ${cols} squares and there are ${rows} rows. ${rowsText(rows, cols)} = ${rows * cols} squares.`,
      tags: { ask: 'finish', rows, cols },
    }
  }
  if (rng.next() < 0.5) {
    const r1 = { rows: rng.int(2, 5), cols: rng.int(2, 6) }
    const r2 = { rows: rng.int(2, 5), cols: rng.int(2, 6) }
    const [a, b] = rng.next() < 0.5 ? [r1, r2] : [r2, r1]
    const [A, B] = [a.rows * a.cols, b.rows * b.cols]
    if (Math.abs(A - B) < 2) return null
    // A long thin rectangle against a fat one, so counting beats guessing by length.
    if (rng.next() < 0.6 && Math.sign(a.cols - b.cols) === Math.sign(A - B)) return null
    const ask = rng.next() < 0.6 ? 'more' : 'fewer'
    const winner = (ask === 'more') === (A > B) ? 'A' : 'B'
    return {
      prompt: `Which rectangle is covered by ${ask} squares?`,
      display: { kind: 'area', shapes: [{ ...a, fill: 'all', label: 'A' }, { ...b, fill: 'all', label: 'B' }] },
      answerType: 'choice', ...fixedChoices(['A', 'B'], winner),
      explanation: `A has ${A} squares and B has ${B} squares, so ${winner} has ${ask}.`,
      tags: { ask, areas: [A, B] },
    }
  }
  const rows = rng.int(3, 5)
  const cols = rng.int(3, 6)
  const thing = rng.pick(['patio', 'kitchen floor', 'garden path', 'bathroom wall', 'game board', 'quilt'])
  const tile = thing === 'quilt' ? 'square patches' : thing === 'game board' ? 'square spaces' : 'square tiles'
  const story = `A ${thing} is covered with ${tile}. There are ${rows} rows with ${cols} ${tile} in each row.`
  const question = `How many ${tile} cover the ${thing}?`
  return {
    prompt: `${story} ${question}`,
    say: `${story} ${question}`,
    display: { kind: 'story', emoji: thing === 'quilt' ? '🧵' : thing === 'game board' ? '🎲' : '🟫', text: story, question },
    answerType: 'number', answer: rows * cols,
    explanation: `${rows} rows of ${cols}: ${rowsText(rows, cols)} = ${rows * cols}.`,
    tags: { ask: 'story', rows, cols },
  }
}
