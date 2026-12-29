// Slots 0–9 and 10–19 are two ten-frames. Keep each block at the same
// array index across steps so its color and identity travel with it.
const blocks = n => n === 1 ? '1 block' : `${n} blocks`
const left = n => n === 1 ? '1 is left.' : `${n} are left.`

export function factBlocks({ a, b, op, answer }) {
  const problem = `${a} ${op === '+' ? '+' : '−'} ${b}`
  const start = `${problem} = ?`
  const end = `${problem} = ${answer}`
  if (op === '-') {
    // For 15 − 7 first remove the five ones, then take two from the ten.
    const split = a > 10 && answer < 10
    const first = split ? a - 10 : b
    const rest = b - first
    const board = (count, take) => Array.from({ length: a }, (_, slot) => ({
      slot, orange: slot >= answer, gone: slot >= count, marked: slot < count && slot >= count - take,
    }))
    const steps = [{
      equation: start, board: board(a, first), action: first ? `Take away ${first}` : 'Show answer',
      caption: split ? `Take away ${first} to get to 10.` : b ? `Take away ${blocks(b)} from ${a}.` : 'Take away nothing. The blocks stay put.',
    }]
    if (split) steps.push({
      equation: `10 − ${rest} = ?`, board: board(10, rest), action: `Take away ${rest} more`,
      caption: `You took away ${first}. Now take away ${rest} more.`,
    })
    steps.push({
      equation: end, board: board(answer, 0),
      caption: split ? `${first} and ${rest} make ${b}. ${left(answer)}` : `You took away ${b}. ${left(answer)}`,
    })
    return steps
  }

  // When an addend already contains a ten, put its full ten on the left.
  // The other frame holds all remaining ones, in their original colors.
  const big = Math.max(a, b)
  const full = big >= 10
  const move = full ? 0 : Math.min(10 - a, b)
  const rest = b - move
  const board = joined => Array.from({ length: answer }, (_, i) => {
    const moving = i >= a + rest
    const orange = b >= 10 && a < 10 ? i < b : i >= a
    const slot = full || i < a ? i : joined && moving ? i - rest : 10 + i - a
    return { slot, orange, marked: !joined && moving, target: !joined && moving ? i - rest : null }
  })
  const split = move > 0 && rest > 0
  const steps = [{
    equation: start, board: board(false), action: move ? `Move ${blocks(move)}` : 'Show answer',
    caption: !a || !b ? 'Adding zero keeps the number the same.'
      : big > 10 ? `${big} is 10 and ${big - 10}. Add ${Math.min(a, b)} to the ${big - 10}.`
      : full ? 'Find the full ten. Count the other blocks.'
      : split ? `Move ${move} from the ${b} to make 10.`
      : answer >= 10 ? `${a} needs ${move} more to make 10.` : `Put ${blocks(b)} next to the ${a}.`,
  }]
  if (split) steps.push({
    equation: `10 + ${rest} = ?`, board: board(true), action: 'Show total',
    caption: `${a} + ${move} = 10. That leaves ${rest} to add.`,
  })
  steps.push({
    equation: end, board: board(true),
    caption: answer > 10 ? `10 + ${answer - 10} = ${answer}` : answer === 10 ? 'One full ten!' : `${blocks(answer)} in all.`,
  })
  return steps
}
