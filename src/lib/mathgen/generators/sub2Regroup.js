import { subNeedsRegroup, subExplanation, vertical } from './arith.js'

// sub2.regroup: column subtraction that needs a trade (borrow).
// Level ladder:
//   from 1: two-digit - one-digit with a trade (42 - 7)
//   from 2: two-digit - two-digit with a trade (63 - 28)
//   from 3: three-digit - two-digit, one or two trades (352 - 87)
//   from 4: three-digit - three-digit, including zeros in the top number (403 - 128)
export function generateSub2Regroup({ level, rng }) {
  return rng.attempt(() => {
    let top, bottom
    if (level === 1) { top = rng.int(20, 98); bottom = rng.int(2, 9) }
    else if (level === 2) { top = rng.int(30, 98); bottom = rng.int(12, top - 2) }
    else if (level === 3) { top = rng.int(110, 999); bottom = rng.int(12, 99) }
    else {
      top = rng.next() < 0.4 ? rng.int(2, 9) * 100 + rng.int(0, 9) : rng.int(200, 999)
      bottom = rng.int(101, top - 1)
    }
    if (bottom >= top || !subNeedsRegroup(top, bottom)) return null
    return vertical('-', [top, bottom], top - bottom, subExplanation(top, bottom), { operation: 'sub', regroup: true })
  }, (it) => it !== null, 200)
}
