import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { factsFor } from '../src/lib/mathFacts.js'
import { canShowBlocks, factExamples } from '../src/lib/factExamples.js'

function banks(course) {
  const dir = new URL(`../public/content/${course}/`, import.meta.url)
  return readdirSync(dir).filter(file => file.endsWith('.json')).sort()
    .map(file => factsFor(JSON.parse(readFileSync(new URL(file, dir), 'utf8'))))
}

test('Math Facts starts by crossing ten, then shows other ways to group the blocks', () => {
  const keys = banks('math-facts').map(bank => factExamples(bank).map(f => f.key))
  assert.deepEqual(keys[0], ['8+7', '6+4', '4+3'])
  assert.deepEqual(keys[1], ['15-7', '10-4', '7-3'])
  assert.deepEqual(keys[2], ['8+7', '15-7', '6+4'])
  assert.ok(keys[3].includes('13+5'))
  assert.ok(keys[4].includes('17-5'))
})

test('each supported lesson gets three distinct examples from its own bank', () => {
  for (const course of ['math-facts', 'easy-math', 'math-strategies']) {
    for (const bank of banks(course)) {
      const examples = factExamples(Object.freeze(bank))
      assert.equal(examples.length, 3)
      assert.equal(new Set(examples.map(f => f.key)).size, 3)
      assert.ok(examples.every(f => bank.includes(f)))
    }
  }
  for (const bank of banks('times-tables')) assert.deepEqual(factExamples(bank), [])
})

test('block examples allow zero and small banks but require valid facts within 20', () => {
  const zero = factsFor({ operation: 'mixed', max: 0 })
  assert.deepEqual(factExamples([...zero, ...zero]), zero)
  assert.equal(canShowBlocks(factsFor({ operation: 'mixed', max_sum: 20 })), true)
  for (const bank of [null, [], [null], factsFor({ max_sum: 21 }), [{ a: 2, b: 3, op: '-', answer: -1 }],
    [{ a: 0.5, b: 0.5, op: '+', answer: 1 }], [...zero, { a: 1, b: 1, op: '+', answer: 3 }]]) {
    assert.equal(canShowBlocks(bank), false)
  }
})
