import { test } from 'node:test'
import assert from 'node:assert/strict'
import { factBlocks } from '../src/lib/factBlocks.js'
import { factsFor } from '../src/lib/mathFacts.js'

const facts = factsFor({ operation: 'mixed', max_sum: 20 })
const example = key => factBlocks(facts.find(f => f.key === key))
const visible = step => step.board.filter(block => !block.gone)
const marked = step => step.board.filter(block => block.marked).map(b => b.slot)

test('8 + 7 transfers the last two orange blocks to the empty slots beside 8', () => {
  const steps = example('8+7')
  assert.deepEqual(steps.map(s => s.equation), ['8 + 7 = ?', '10 + 5 = ?', '8 + 7 = 15'])
  assert.deepEqual(marked(steps[0]), [15, 16])
  assert.deepEqual(steps[1].board.filter(b => b.orange).map(b => b.slot), [10, 11, 12, 13, 14, 8, 9])
})

test('15 − 7 takes away five, then two, all from the same fifteen', () => {
  const steps = example('15-7')
  assert.deepEqual(steps.map(s => s.equation), ['15 − 7 = ?', '10 − 2 = ?', '15 − 7 = 8'])
  assert.deepEqual(steps.map(marked), [[10, 11, 12, 13, 14], [8, 9], []])
  assert.deepEqual(steps.map(s => visible(s).length), [15, 10, 8])
})

test('all addition and subtraction facts through 20 preserve units and end on the right answer', () => {
  for (const fact of facts) {
    const steps = factBlocks(fact)
    for (const [i, step] of steps.entries()) {
      const slots = step.board.map(b => b.slot)
      assert.equal(new Set(slots).size, slots.length, fact.key)
      assert.ok(slots.every(n => n >= 0 && n < 20), fact.key)
      assert.deepEqual(step.board.map(b => b.orange), steps[0].board.map(b => b.orange))
      if (fact.op === '+') {
        assert.equal(visible(step).length, fact.answer)
        assert.equal(step.board.filter(b => b.orange).length, fact.b)
        step.board.forEach((b, k) => {
          if (b.marked) {
            assert.ok(!slots.includes(b.target))
            assert.equal(steps[i + 1].board[k].slot, b.target)
          }
        })
      } else if (i > 0) {
        assert.equal(visible(step).length, visible(steps[i - 1]).length - marked(steps[i - 1]).length)
      }
    }
    const final = visible(steps.at(-1))
    assert.deepEqual(final.map(b => b.slot).sort((a, b) => a - b), Array.from({ length: fact.answer }, (_, i) => i), fact.key)
  }
})
