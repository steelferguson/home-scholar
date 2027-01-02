// The real usePlayerState hook, with stand-ins for react, the family and
// Supabase. A finished quiz round whose coin award fails is retried alone.
import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

const stubs = {
  react: `export const useState = initial => { const box = globalThis.fakeHook; box.state ??= initial
      return [box.state, next => { box.state = typeof next === 'function' ? next(box.state) : next }] }
    export const useEffect = () => {}
    export const useCallback = fn => fn`,
  './useFamily': `export const useFamily = () => ({ active: { id: 'sam' } })`,
  '../supabaseClient': `export const supabase = { from: (...a) => globalThis.fakeHook.db.from(...a), rpc: (...a) => globalThis.fakeHook.db.rpc(...a) }`,
}
registerHooks({ resolve: (name, context, next) => {
  if (name in stubs) return { url: `data:text/javascript,${encodeURIComponent(stubs[name])}`, shortCircuit: true }
  return next(name.startsWith('../lib/') && !name.endsWith('.js') ? `${name}.js` : name, context)
} })
const { usePlayerState } = await import('../src/hooks/usePlayerState.js')

// fail: 'before' drops the award on the way in, 'after' loses only the response.
function fakeDb(fail) {
  const db = { row: { coins: 15, streak_days: 2, last_played_at: null }, results: [], streakSaves: 0, keys: [], receipts: new Set() }
  db.rpc = async (name, args) => {
    assert.equal(name, 'award_coins')
    db.keys.push(args.p_key)
    const failing = fail
    fail = null
    if (failing === 'before') return { error: { message: 'Failed to fetch' } }
    if (!db.receipts.has(args.p_key)) { db.receipts.add(args.p_key); db.row.coins += args.p_coins }
    return failing ? { error: { message: 'Failed to fetch' } } : { data: db.row.coins }
  }
  db.from = table => {
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { ...db.row } }),
      insert: async row => { assert.equal(table, 'quiz_results'); db.results.push(row); return {} },
      upsert: row => ({ select: async () => { db.streakSaves++; Object.assign(db.row, row); return { data: [{ ...db.row }] } } }) }
    return query
  }
  return db
}

for (const fail of ['before', 'after']) test(`a round's coins are retried alone and counted once (network lost ${fail} the save)`, async () => {
  const db = fakeDb(fail)
  globalThis.fakeHook = { db, state: { ...db.row } }
  const { recordQuizResult, bankCoins } = usePlayerState('family')
  const [award] = await Promise.allSettled([bankCoins(10, 'round-1'), recordQuizResult('kids-1', 2, 2, 10)])
  assert.equal(award.status, 'rejected')
  assert.equal(db.results.length, 1, 'the result is saved even though the award failed')
  assert.equal(usePlayerState('family').playerState.coins, 15)

  await bankCoins(10, 'round-1')
  assert.deepEqual(db.keys, ['round-1', 'round-1'])
  assert.equal(db.row.coins, 25, 'counted once')
  assert.deepEqual([db.results.length, db.streakSaves], [1, 1], 'the retry sends only the award')
  const { playerState } = usePlayerState('family')
  assert.deepEqual([playerState.coins, playerState.streak_days], [25, 1], 'the returned balance is shown and the streak kept')
})
