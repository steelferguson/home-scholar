// pv.number_line: which number is at the mark on an open number line.
// Level ladder:
//   from 1: from 0 by twos, fives or tens (0 to 20, 50 or 100), the ends and the middle labeled
//   from 2: a run of ten ones (40 to 50), ends labeled
//   from 3: a hundred by tens (300 to 400) or 0 to 1,000 by hundreds, ends labeled
//   from 4: up to 1,200: by fives over 50, by twenties over 200, or by fifties over 500
export function generatePvNumberLine({ level, rng }) {
  let start, step
  const ticks = 10
  if (level === 1) { start = 0; step = rng.pick([2, 5, 10]) }
  else if (level === 2) { start = rng.int(0, 19) * 10; step = 1 }
  else if (level === 3) {
    if (rng.next() < 0.7) { start = rng.int(0, 11) * 100; step = 10 } else { start = 0; step = 100 }
  } else {
    const kind = rng.int(0, 2)
    if (kind === 0) { start = rng.int(0, 23) * 50; step = 5 }
    else if (kind === 1) { start = rng.int(0, 10) * 100; step = 20 }
    else { start = rng.int(0, 7) * 100; step = 50 }
  }
  const end = start + ticks * step
  if (end > 1200) return null
  const k = rng.int(1, ticks - 1)
  const labels = level === 1 ? [start, start + 5 * step, end] : [start, end]
  const mark = start + k * step
  if (labels.includes(mark)) return null
  return {
    prompt: 'What number is at the arrow?',
    display: { kind: 'number_line', start, end, step, labels, mark },
    answerType: 'number', answer: mark,
    explanation: `Each jump is ${step}. Count ${k} jumps from ${start} to get ${mark}.`,
  }
}
