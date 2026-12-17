import { subNeedsRegroup, subExplanation, vertical } from './arith.js'

// sub2.no_regroup: column subtraction where every top digit is big enough.
// Level ladder:
//   from 1: two-digit - one-digit (47 - 3)
//   from 2: two-digit - two-digit (68 - 25)
//   from 3: three-digit - two-digit (468 - 25)
//   from 4: three-digit - three-digit (768 - 325)
export function generateSub2NoRegroup({ level, rng }) {
  return rng.attempt(() => {
    let top, bottom
    if (level === 1) { top = rng.int(12, 99); bottom = rng.int(1, 9) }
    else if (level === 2) { top = rng.int(22, 99); bottom = rng.int(11, top - 1) }
    else if (level === 3) { top = rng.int(111, 999); bottom = rng.int(11, 99) }
    else { top = rng.int(222, 999); bottom = rng.int(101, top - 1) }
    if (bottom >= top || subNeedsRegroup(top, bottom)) return null
    return vertical('-', [top, bottom], top - bottom, subExplanation(top, bottom), { operation: 'sub', regroup: false })
  }, (it) => it !== null, 200)
}
