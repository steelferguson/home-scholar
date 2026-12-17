import { addNeedsRegroup, addExplanation, vertical } from './arith.js'

// add2.no_regroup: column addition where no column reaches 10.
// Level ladder:
//   from 1: two-digit + one-digit (34 + 5)
//   from 2: two-digit + two-digit, sum under 100
//   from 3: three two-digit addends, sum under 100
//   from 4: three-digit + two- or three-digit, sum within 1,000
export function generateAdd2NoRegroup({ level, rng }) {
  return rng.attempt(() => {
    let addends
    if (level === 1) addends = [rng.int(11, 98), rng.int(1, 9)]
    else if (level === 2) addends = [rng.int(11, 88), rng.int(11, 88)]
    else if (level === 3) addends = [rng.int(10, 60), rng.int(10, 30), rng.int(10, 30)]
    else addends = [rng.int(101, 888), rng.next() < 0.5 ? rng.int(11, 99) : rng.int(101, 888)]
    const sum = addends.reduce((s, n) => s + n, 0)
    if (addNeedsRegroup(addends) || sum > (level >= 4 ? 999 : 99)) return null
    return vertical('+', addends, sum, addExplanation(addends), { operation: 'add', regroup: false })
  }, (it) => it !== null, 200)
}
