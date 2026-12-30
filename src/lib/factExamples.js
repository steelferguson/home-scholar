// Two ten-frames can hold the whole for either operation.
export function canShowBlocks(facts) {
  return Array.isArray(facts) && facts.length > 0 && facts.every(fact => {
    if (!fact || ![fact.a, fact.b, fact.answer].every(n => Number.isInteger(n) && n >= 0 && n <= 20)) return false
    const { a, b, op, answer } = fact
    return (op === '+' && a + b === answer) || (op === '-' && a - b === answer)
  })
}

// Take only examples in this lesson's bank. Pair inverse facts in mixed
// lessons, then vary the size of the whole. Narrow strategies have their
// own matches further down the list.
const examples = [
  '8+7', '15-7', '6+4', '10-4', '13+5', '17-5', '4+3', '7-3',
  '5+5', '10-5', '6+6', '3+2',
  '9+6', '15-9', '9+1', '10-1', '6+0',
  '10+6', '16-10', '10+10',
]

export function factExamples(facts) {
  if (!canShowBlocks(facts)) return []
  const bank = new Map(facts.map(fact => [fact.key, fact]))
  const keys = new Set([...examples.filter(key => bank.has(key)), ...bank.keys()])
  return [...keys].slice(0, 3).map(key => bank.get(key))
}
