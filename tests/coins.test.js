import test from 'node:test'
import assert from 'node:assert/strict'
import { awardCoins, spendCoins } from '../src/lib/coins.js'

const client = (response, calls = []) => ({ calls, rpc: async (name, args) => { calls.push([name, args]); return response } })

test('coins are added by the database under the caller\'s key', async () => {
  const db = client({ data: 25 })
  assert.equal(await awardCoins(db, 'sam', 10, 'attempt-1'), 25)
  assert.deepEqual(db.calls, [['award_coins', { p_profile_id: 'sam', p_coins: 10, p_key: 'attempt-1' }]])
})
test('a retry after a lost response sends the same key, so the coins count once', async () => {
  const receipts = new Map()
  let balance = 0, lose = true
  const db = { rpc: async (name, args) => {
    if (!receipts.has(args.p_key)) { receipts.set(args.p_key, args.p_coins); balance += args.p_coins }
    if (lose) { lose = false; return { data: null, error: { message: 'Failed to fetch' } } }
    return { data: balance }
  } }
  await assert.rejects(awardCoins(db, 'sam', 10, 'attempt-1'), /Could not save coins/)
  assert.equal(await awardCoins(db, 'sam', 10, 'attempt-1'), 10)
})
test('a failed or empty award is an error, never a balance', async () => {
  await assert.rejects(awardCoins(client({ error: { message: 'no function' } }), 'sam', 10, 'k'), /Could not save coins/)
  await assert.rejects(awardCoins(client({ data: null }), 'sam', 10, 'k'), /Could not save coins/)
})
test('spending returns the new balance, or null when there are not enough coins', async () => {
  const db = client({ data: 5 })
  assert.equal(await spendCoins(db, 'sam', 10), 5)
  assert.deepEqual(db.calls, [['spend_coins', { p_profile_id: 'sam', p_coins: 10 }]])
  assert.equal(await spendCoins(client({ data: null }), 'sam', 10), null)
  await assert.rejects(spendCoins(client({ error: {} }), 'sam', 10), /Could not save coins/)
})
