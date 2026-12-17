// alg.skip_count: skip count by 2, 5, 10 and 100; what number comes next?
// Level ladder:
//   from 1: by 10 from a multiple of 10, by 2 from an even number, within 100
//   from 2: by 5 from a multiple of 5; by 2 and 10 too
//   from 3: by 10 from any number (13, 23, 33), by 100 from a multiple of 100; the blank can be in the middle
//   from 4: by 100 from any number up to 1,200, and counting backward by 2, 5, 10 or 100
export function generateAlgSkipCount({ level, rng }) {
  const steps = level === 1 ? [2, 10] : level === 2 ? [2, 5, 10] : [2, 5, 10, 100]
  const step = rng.pick(steps)
  const back = level >= 4 && rng.next() < 0.4
  const length = 5
  let start
  if (step === 100) start = level >= 4 ? rng.int(1, 700) : rng.int(0, 7) * 100
  else if (step === 10 && level >= 3) start = rng.int(1, 50)
  else start = rng.int(0, Math.floor(50 / step)) * step
  if (back) start += step * (length - 1)
  const terms = Array.from({ length }, (_, i) => start + (back ? -i : i) * step)
  if (terms.some((t) => t < 0 || t > 1200)) return null
  const blank = level >= 3 && rng.next() < 0.4 ? rng.int(1, length - 2) : length - 1
  const answer = terms[blank]
  const shown = terms.map((t, i) => (i === blank ? null : t))
  return {
    prompt: blank === length - 1 ? 'What number comes next?' : 'What number is missing?',
    display: { kind: 'sequence', terms: shown },
    answerType: 'number', answer,
    explanation: `Count ${back ? 'back ' : ''}by ${step}s: ${terms.join(', ')}.`,
    tags: { step: back ? -step : step },
  }
}
