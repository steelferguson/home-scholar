import test from 'node:test'
import assert from 'node:assert/strict'
import { isPlanned, picksFreely, COINS_FIRST, COINS_REPEAT } from '../src/lib/courseAccess.js'

test('only a family child without free choice is on a daily plan; public children pick freely', () => {
  const child = { role: 'child' }, freeChild = { role: 'child', free_choice_profiles: { profile_id: 'x' } }, parent = { role: 'parent' }
  assert.equal(isPlanned(child, true), true)
  assert.equal(isPlanned(child, false), false)
  assert.equal(isPlanned(freeChild, true), false)
  assert.equal(isPlanned(parent, true), false)
  assert.equal(picksFreely(child, false), true)
  assert.equal(picksFreely(freeChild, true), true)
  assert.equal(picksFreely(child, true), false)
  assert.equal(picksFreely(parent, false), false)
})
test('public coins: 10 for a first finish, 5 for a repeat', () => {
  assert.equal(COINS_FIRST, 10)
  assert.equal(COINS_REPEAT, 5)
})
