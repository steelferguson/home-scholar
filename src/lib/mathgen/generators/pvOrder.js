import { fmt } from '../item.js'

// pv.order: put three or four numbers in order.
// Level ladder:
//   from 1: three two-digit numbers, least to greatest
//   from 2: three three-digit numbers
//   from 3: four three-digit numbers that share a hundreds digit
//   from 4: four numbers up to 1,200; sometimes greatest to least
export function generatePvOrder({ level, rng }) {
  const count = level >= 3 ? 4 : 3
  const values = new Set()
  const hundreds = rng.int(1, 9) * 100
  while (values.size < count) {
    if (level === 1) values.add(rng.int(10, 99))
    else if (level === 2) values.add(rng.int(100, 999))
    else if (level === 3) values.add(hundreds + rng.int(0, 99))
    else values.add(rng.int(100, 1200))
  }
  const list = [...values]
  const down = level >= 4 && rng.next() < 0.4
  const answer = [...list].sort((x, y) => (down ? y - x : x - y))
  const shown = rng.shuffle(list)
  if (shown.every((v, i) => v === answer[i])) shown.reverse()
  const way = down ? 'greatest to least' : 'least to greatest'
  return {
    prompt: `Put the numbers in order from ${way}.`,
    display: { kind: 'order', direction: down ? 'down' : 'up', first: down ? 'greatest' : 'least', last: down ? 'least' : 'greatest' },
    answerType: 'order',
    choices: shown.map((v) => ({ text: fmt(v), value: v })),
    answer,
    explanation: `From ${way}: ${answer.map(fmt).join(', ')}. Look at the biggest place first.`,
  }
}
