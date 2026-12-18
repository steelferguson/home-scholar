import { cents, dollars, numberWords, pickChoices } from '../item.js'

// money.notation: the cent sign, the dollar sign and the decimal point (TEKS 2.5B).
// Level ladder:
//   from 1: an amount in words ("forty-five cents"): pick the way with the cent sign
//   from 2: cents to dollars: 45¢ is $0.45 (not $45.00 or $4.50)
//   from 3: dollars to cents: $0.68 is how many cents? (up to $1.00)
//   from 4: compare an amount in cents with one in dollars ($0.75 ? 57¢)
const flip = (n) => (n >= 10 && n % 10 !== 0 ? Number(String(n).split('').reverse().join('')) : null)
const centsWords = (n) => `${numberWords(n)} ${n === 1 ? 'cent' : 'cents'}`

export function generateMoneyNotation({ level, rng }) {
  if (level === 1) {
    const n = rng.int(5, 99)
    const tens = Math.floor(n / 10) * 10
    // "forty-five" written the way it sounds: 405¢. Only when it reads that way.
    const sounded = n > 20 && n % 10 !== 0 ? Number(`${tens}${n % 10}`) : null
    const wrong = [flip(n), sounded, n * 10].filter((v) => v && v !== n).map((v) => ({ text: cents(v) }))
    wrong.push({ text: `$${n}` })
    const picked = pickChoices(rng, { text: cents(n) }, rng.shuffle(wrong))
    if (!picked) return null
    return {
      prompt: 'Which one shows this much money?',
      say: `Which one shows ${centsWords(n)}?`,
      display: { kind: 'text', text: centsWords(n), words: true },
      answerType: 'choice', ...picked,
      explanation: `${centsWords(n)} is written ${cents(n)}. The cent sign goes after the number.`,
      tags: { ask: 'cent_sign', total: n },
    }
  }
  if (level === 2) {
    const n = rng.int(1, 99)
    const wrong = [`$${n}.00`, `$${Math.floor(n / 10)}.${n % 10}0`, flip(n) && dollars(flip(n)), n < 10 && `$0.${n}0`, `$${n}`]
      .filter((t) => t && t !== dollars(n)).map((text) => ({ text }))
    const picked = pickChoices(rng, { text: dollars(n) }, rng.shuffle(wrong))
    if (!picked) return null
    return {
      prompt: 'Which shows the same amount with a dollar sign?',
      say: `${centsWords(n)}. Which shows the same amount with a dollar sign?`,
      display: { kind: 'text', text: cents(n) },
      answerType: 'choice', ...picked,
      explanation: `No whole dollars, so write $0, then the decimal point, then two digits for the cents: ${dollars(n)}.`,
      tags: { ask: 'to_dollars', total: n },
    }
  }
  if (level === 3) {
    const n = rng.next() < 0.1 ? 100 : rng.int(1, 99)
    return {
      prompt: 'How many cents is this?',
      display: { kind: 'text', text: dollars(n) },
      answerType: 'money', answer: n,
      explanation: n === 100 ? '$1.00 is one whole dollar. One dollar is 100 cents.'
        : `The digits after the decimal point are the cents. ${dollars(n)} is ${cents(n)}.`,
      tags: { ask: 'to_cents', total: n },
    }
  }
  const a = rng.int(5, 100)
  const roll = rng.next()
  let b = roll < 0.2 ? a : roll < 0.55 && flip(a) ? flip(a) : rng.int(Math.max(1, a - 20), Math.min(100, a + 20))
  if (b === a && roll >= 0.2) b = a + (a < 100 ? 1 : -1)
  const dollarsLeft = rng.next() < 0.5
  const left = dollarsLeft ? dollars(a) : cents(a)
  const right = dollarsLeft ? cents(b) : dollars(b)
  const answer = a > b ? '>' : a < b ? '<' : '='
  const word = { '>': 'more than', '<': 'less than', '=': 'the same as' }[answer]
  return {
    prompt: 'Which sign makes it true?',
    say: `Compare ${left} and ${right}. Which sign makes it true?`,
    display: { kind: 'compare', left: { text: left }, right: { text: right } },
    answerType: 'compare', answer,
    explanation: `${dollarsLeft ? `${dollars(a)} is ${cents(a)}` : `${dollars(b)} is ${cents(b)}`}, so compare ${a} cents and ${b} cents. ${a} is ${word} ${b}.`,
    tags: { ask: 'compare', a, b },
  }
}
