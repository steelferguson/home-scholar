// Shared column arithmetic for the add2 and sub2 generators.
const digitAt = (n, place) => Math.floor(n / 10 ** place) % 10
const width = (nums) => Math.max(...nums.map((n) => String(n).length))

// True when some column of an addition sums to 10 or more (counting carries in).
export function addNeedsRegroup(addends) {
  let carry = 0
  for (let p = 0; p < width(addends); p++) {
    const sum = addends.reduce((s, n) => s + digitAt(n, p), 0) + carry
    if (sum >= 10) return true
    carry = 0
  }
  return false
}

// True when some column's top digit is smaller than the digit below it (after borrows).
export function subNeedsRegroup(top, bottom) {
  for (let p = 0; p < width([top, bottom]); p++) {
    if (digitAt(top, p) < digitAt(bottom, p)) return true
  }
  return false
}

// One short sentence that walks the first column, then gives the answer.
export function addExplanation(addends) {
  const total = addends.reduce((s, n) => s + n, 0)
  const ones = addends.map((n) => n % 10)
  const onesSum = ones.reduce((s, n) => s + n, 0)
  const sentence = `${addends.join(' + ')} = ${total}.`
  if (onesSum >= 10) {
    const tensMade = Math.floor(onesSum / 10)
    return `Ones first: ${ones.join(' + ')} = ${onesSum}, so trade 10 ones for ${tensMade === 1 ? '1 new ten' : `${tensMade} new tens`}. ${sentence}`
  }
  if (addNeedsRegroup(addends)) return `Ones first: ${ones.join(' + ')} = ${onesSum}. The tens make a new hundred. ${sentence}`
  return `Add the ones, then the tens${total >= 100 ? ', then the hundreds' : ''}. ${sentence}`
}

export function subExplanation(top, bottom) {
  const diff = top - bottom
  const sentence = `${top} - ${bottom} = ${diff}.`
  if (top % 10 < bottom % 10) return `${top % 10} is less than ${bottom % 10}, so trade 1 ten for 10 ones first. ${sentence}`
  if (subNeedsRegroup(top, bottom)) return `The tens need more, so trade 1 hundred for 10 tens. ${sentence}`
  return `Take away the ones, then the tens${top >= 100 ? ', then the hundreds' : ''}. ${sentence}`
}

export function vertical(op, rows, answer, explanation, tags) {
  return {
    prompt: op === '+' ? 'Add.' : 'Subtract.',
    display: { kind: 'vertical', op, rows },
    answerType: 'number', answer, explanation,
    say: `${rows.join(op === '+' ? ' plus ' : ' minus ')}`,
    tags,
  }
}
