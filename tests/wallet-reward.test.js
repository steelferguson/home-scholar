import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseWalletReward } from '../src/lib/walletReward.js'

test('reward money can be in dollars and cents, independent of stars', () => {
  assert.deepEqual(parseWalletReward('3.25', '2'), { cents: 325, stars: 2 })
  assert.deepEqual(parseWalletReward('', '3'), { cents: null, stars: 3 })
  assert.deepEqual(parseWalletReward('0', ''), { cents: 0, stars: null })
  assert.deepEqual(parseWalletReward('0.03', '0'), { cents: 3, stars: 0 })
  assert.deepEqual(parseWalletReward(' .50 ', ''), { cents: 50, stars: null })
})
test('money and stars reject fractional cents, negatives, exponent notation and overflow', () => {
  for (const value of ['3.251', '-1', '1e4', '10000.01', '34. 2', '$5', '2e999']) assert.throws(() => parseWalletReward(value, ''))
  for (const value of ['51', '2.5', '-1', '2e1']) assert.throws(() => parseWalletReward('2.25', value))
  assert.throws(() => parseWalletReward('', ''))
})
