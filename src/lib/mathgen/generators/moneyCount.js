import { cents, dollars, pickChoices } from '../item.js'

// money.count: the value of a set of coins, up to one dollar.
// Level ladder:
//   from 1: pennies, nickels and dimes, up to 50 cents; answer with the cent sign
//   from 2: quarters too, up to 99 cents
//   from 3: up to one dollar, coins mixed up (not sorted biggest first)
//   from 4: write the value with a dollar sign and decimal point ($0.68)
export const COINS = [25, 10, 5, 1]

export function generateMoneyCount({ level, rng }) {
  const kinds = level === 1 ? [10, 5, 1] : COINS
  const cap = level === 1 ? 50 : level === 2 ? 99 : 100
  const count = rng.int(level === 1 ? 2 : 3, level >= 3 ? 9 : 7)
  const coins = Array.from({ length: count }, () => rng.pick(kinds))
  const total = coins.reduce((s, c) => s + c, 0)
  if (total > cap) return null
  if (level >= 2 && !coins.some((c) => c === 25) && rng.next() < 0.6) return null // quarters should show up often
  const shown = level >= 3 ? coins : [...coins].sort((a, b) => b - a)
  const groups = COINS.map((v) => ({ v, n: shown.filter((c) => c === v).length })).filter((g) => g.n)
  const how = `Count the big coins first: ${groups.map((g) => `${g.n} x ${g.v}¢`).join(', ')}. That is ${cents(total)}.`
  const display = { kind: 'coins', coins: shown }
  if (level === 4) {
    const wrong = [total * 10, total + 10, total - 10, total + 5, total - 5, Number(String(total).padStart(2, '0').split('').reverse().join(''))]
      .filter((v) => v > 0 && v !== total)
    const picked = pickChoices(rng, { text: dollars(total) },
      rng.shuffle([...wrong.map((v) => ({ text: dollars(v) })), { text: `$${total}.00` }]))
    if (!picked) return null
    return {
      prompt: 'How much money? Pick the dollar way to write it.',
      display, answerType: 'choice', ...picked,
      explanation: `${how} With a dollar sign that is ${dollars(total)}.`,
      tags: { total },
    }
  }
  return { prompt: 'How much money is this?', display, answerType: 'money', answer: total, explanation: how, tags: { total } }
}
