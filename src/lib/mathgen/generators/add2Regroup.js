import { addNeedsRegroup, addExplanation, vertical } from './arith.js'

// add2.regroup: column addition where at least one column makes a new ten (or hundred).
// Level ladder:
//   from 1: two-digit + one-digit with a new ten (38 + 5)
//   from 2: two-digit + two-digit, sum under 100
//   from 3: two-digit + two-digit past 100, or three two-digit addends
//   from 4: up to four two-digit addends, or three-digit + two- or three-digit, sum within 1,000
export function generateAdd2Regroup({ level, rng }) {
  return rng.attempt(() => {
    let addends
    let cap = 99
    if (level === 1) addends = [rng.int(11, 89), rng.int(2, 9)]
    else if (level === 2) addends = [rng.int(11, 79), rng.int(11, 79)]
    else if (level === 3) {
      cap = 199
      addends = rng.next() < 0.5 ? [rng.int(35, 99), rng.int(35, 99)] : [rng.int(11, 59), rng.int(11, 39), rng.int(11, 39)]
    } else {
      cap = 1000
      const kind = rng.int(0, 2)
      if (kind === 0) addends = [rng.int(11, 99), rng.int(11, 99), rng.int(11, 99), rng.int(11, 99)]
      else if (kind === 1) addends = [rng.int(101, 899), rng.int(11, 99)]
      else addends = [rng.int(101, 699), rng.int(101, 399)]
    }
    const sum = addends.reduce((s, n) => s + n, 0)
    if (!addNeedsRegroup(addends) || sum > cap) return null
    return vertical('+', addends, sum, addExplanation(addends), { operation: 'add', regroup: true })
  }, (it) => it !== null, 200)
}
