// alg.missing: the unknown in any position of an addition or subtraction sentence.
// Level ladder:
//   from 1: a + ? = c within 20
//   from 2: ? + b = c and a - ? = c within 20
//   from 3: any position, within 100
//   from 4: any position within 100, sometimes written backward (57 = ? + 23)
export function generateAlgMissing({ level, rng }) {
  const max = level <= 2 ? 20 : 100
  const op = level === 1 ? '+' : rng.pick(['+', '-'])
  // a op b = c, all whole numbers within max
  let a, b, c
  if (op === '+') { c = rng.int(level <= 2 ? 5 : 20, max); a = rng.int(1, c - 1); b = c - a }
  else { a = rng.int(level <= 2 ? 5 : 20, max); b = rng.int(1, a - 1); c = a - b }
  let slot
  if (level === 1) slot = 2
  else if (level === 2) slot = op === '+' ? 0 : 2
  else slot = rng.pick([0, 2, 4])
  const parts = [a, op, b, '=', c]
  const answer = parts[slot]
  parts[slot] = null
  const backward = level >= 4 && rng.next() < 0.4
  const shown = backward ? [parts[4], '=', parts[0], parts[1], parts[2]] : parts
  const how = slot === 4 ? `${a} ${op} ${b} = ${c}.`
    : op === '+' ? `Think: ${c} - ${slot === 0 ? b : a} = ${answer}. Check: ${a} + ${b} = ${c}.`
      : slot === 0 ? `Think: ${c} + ${b} = ${answer}. Check: ${a} - ${b} = ${c}.`
        : `Think: ${a} - ${c} = ${answer}. Check: ${a} - ${b} = ${c}.`
  return {
    prompt: 'What number goes in the box?',
    display: { kind: 'equation', parts: shown },
    answerType: 'number', answer,
    explanation: how,
    tags: { op, unknown: ['first', '', 'second', '', 'result'][slot] },
  }
}
