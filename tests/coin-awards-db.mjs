// Exercises scripts/setup_coin_awards.sql on a real Postgres engine (PGlite):
// two accounts, each with a child. Calls run as the authenticated role with
// Supabase's default privileges, as in tests/public-access-db.mjs, so the
// script's own revokes are what keep the receipts and functions closed.
// Usage: node tests/coin-awards-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const db = new PGlite()
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
try {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon;
    GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;`)
  await db.exec((await read('setup_db.sql')).split('-- SEED DATA:')[0])
  await db.exec((await read('migrate_visual_lessons.sql')).split('-- SEED:')[0])
  await db.exec(await read('migrate_child_profiles.sql'))
  const mine = id(1), other = id(2)
  await db.exec(`INSERT INTO auth.users VALUES ('${mine}'),('${other}')`)
  const child = async user => (await db.query(`INSERT INTO profiles(user_id,name,role) VALUES ($1,'Kid','child') RETURNING id`, [user])).rows[0].id
  const kid = await child(mine), otherKid = await child(other)

  const script = await read('setup_coin_awards.sql')
  await db.exec(script)

  const as = uid => db.exec(`SELECT set_config('test.uid', '${uid}', false)`)
  const q = async (sql, args, role = 'authenticated') => {
    await db.exec(`SET ROLE ${role}`)
    try { return await db.query(sql, args) } finally { await db.exec('RESET ROLE') }
  }
  const award = async (profile, coins, key, role) => (await q('SELECT award_coins($1,$2,$3) AS v', [profile, coins, key], role)).rows[0].v
  const spend = async (profile, coins, role) => (await q('SELECT spend_coins($1,$2) AS v', [profile, coins], role)).rows[0].v
  const saved = async profile => (await db.query('SELECT coins, streak_days FROM player_state WHERE profile_id=$1', [profile])).rows[0]
  const receipts = async () => (await db.query('SELECT count(*)::int AS n FROM coin_awards')).rows[0].n

  await as(mine)
  assert.equal(await award(kid, 10, id(101)), 10, 'the first award makes the row')
  assert.equal(await award(kid, 10, id(101)), 10, 'the same key again returns the same balance')
  assert.deepEqual(await saved(kid), { coins: 10, streak_days: 0 }, 'and adds nothing')
  await db.query('UPDATE player_state SET streak_days = 4 WHERE profile_id = $1', [kid])
  assert.equal(await award(kid, 10, id(102)), 20, 'a different key adds again')
  assert.deepEqual(await saved(kid), { coins: 20, streak_days: 4 }, 'the streak is left alone')

  await db.exec(script)
  assert.equal(await award(kid, 10, id(102)), 20, 're-running the script keeps the receipts')

  await assert.rejects(award(otherKid, 10, id(103)), /not your profile/, "another account's profile")
  await assert.rejects(award(id(999), 10, id(103)), /not your profile/, 'no such profile')
  for (const coins of [0, -5, 101, null]) await assert.rejects(award(kid, coins, id(103)), /invalid coin amount/, `amount ${coins}`)
  await assert.rejects(award(kid, 10, null), /missing award key/)
  assert.equal(await receipts(), 2, 'a refused award leaves no receipt')
  await as(other)
  await assert.rejects(award(otherKid, 10, id(101)), /award key already used/, "another profile's key is refused, not silently ignored")
  await as(mine)

  assert.equal(await spend(kid, 15), 5, 'spending returns what is left')
  assert.equal(await spend(kid, 10), null, 'not enough coins')
  assert.equal((await saved(kid)).coins, 5, 'and nothing was taken')
  for (const coins of [0, -5, null]) await assert.rejects(spend(kid, coins), /invalid coin amount/, `spend ${coins}`)
  await assert.rejects(spend(otherKid, 1), /not your profile/)

  await as('')
  await assert.rejects(award(kid, 10, id(104)), /not your profile/, 'no signed-in user')
  await assert.rejects(award(kid, 10, id(104), 'anon'), /permission denied/)
  await assert.rejects(spend(kid, 1, 'anon'), /permission denied/)
  for (const role of ['anon', 'authenticated']) await assert.rejects(q('SELECT * FROM coin_awards', [], role), /permission denied/, `${role} cannot read receipts`)
  assert.equal((await db.query(`SELECT relrowsecurity AS on FROM pg_class WHERE relname='coin_awards'`)).rows[0].on, true)

  await db.query('DELETE FROM player_state WHERE profile_id = $1', [kid]) // cascades only once setup_account_deletion.sql has run
  await db.query('DELETE FROM profiles WHERE id = $1', [kid])
  assert.equal(await receipts(), 0, 'receipts go with the profile')
  console.log("PASS: one key adds coins once, two keys twice; another account, bad amounts and signed-out callers are refused; spending never goes below zero; receipts are private and deleted with the profile")
} finally { await db.close() }
