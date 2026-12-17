import { fixedChoices, pickChoices } from '../item.js'

// alg.even_odd: even and odd numbers, by pairing, up to 40.
// Level ladder:
//   from 1: a picture of dots in pairs (up to 20): even or odd?
//   from 2: a number up to 20, no picture
//   from 3: a number up to 40
//   from 4: which number is even (or odd)? four numbers up to 40
export function generateAlgEvenOdd({ level, rng }) {
  if (level === 4 && rng.next() < 0.7) {
    const wantEven = rng.next() < 0.5
    const pickOf = (even) => { let n; do n = rng.int(1, 40); while ((n % 2 === 0) !== even); return n }
    const correct = pickOf(wantEven)
    const wrong = Array.from({ length: 12 }, () => pickOf(!wantEven))
    const picked = pickChoices(rng, { text: String(correct) }, wrong.map((n) => ({ text: String(n) })))
    if (!picked) return null
    const word = wantEven ? 'even' : 'odd'
    return {
      prompt: `Which number is ${word}?`,
      display: null,
      answerType: 'choice', ...picked,
      explanation: `${correct} is ${word}: its ones digit is ${correct % 10}${wantEven ? ', and even numbers end in 0, 2, 4, 6 or 8' : ', and odd numbers end in 1, 3, 5, 7 or 9'}.`,
      tags: { ask: word },
    }
  }
  const n = rng.int(level === 1 ? 2 : 1, level >= 3 ? 40 : 20)
  const even = n % 2 === 0
  const why = even ? `${n} makes pairs with none left over, so it is even.` : `${n} has one left over after making pairs, so it is odd.`
  return {
    prompt: level === 1 ? 'Even or odd? Look for pairs.' : `Is ${n} even or odd?`,
    display: level === 1 ? { kind: 'pairs', count: n } : { kind: 'text', text: String(n) },
    answerType: 'choice', ...fixedChoices(['Even', 'Odd'], even ? 'Even' : 'Odd'),
    explanation: why,
    tags: { ask: 'which', number: n },
  }
}
