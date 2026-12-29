// Uses only fixture child profiles and the real integration migration.
// node tests/home-base-db.mjs /path/to/home-base/package.json
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const db = new PGlite()
const sql = await readFile(new URL('../scripts/setup_home_base.sql', import.meta.url), 'utf8')
const family = '00000000-0000-4000-8000-000000000001'
const other = '00000000-0000-4000-8000-000000000002'
const child = '00000000-0000-4000-8000-000000000003'
const sibling = '00000000-0000-4000-8000-000000000004'
const stranger = '00000000-0000-4000-8000-000000000005'
const adult = '00000000-0000-4000-8000-000000000006'
try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('fixture.uid', true), '')::uuid
    $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('fixture.jwt', true), '')::jsonb, '{}'::jsonb)
    $$;
    create table family_accounts (user_id uuid primary key);
    create function is_family_account() returns boolean language sql stable as $$
      select exists (select 1 from public.family_accounts where user_id = auth.uid())
    $$;
    create table profiles (id uuid primary key, user_id uuid not null, name text not null, role text not null);
    create table lessons (id uuid primary key, title text);
    create table child_daily_steps (
      profile_id uuid, school_day date, slot int, label text, title text, lesson_id uuid, completed boolean, skipped boolean,
      note text
    );
    create table wallet_entries (profile_id uuid, cents int, kind text, created_at timestamptz, reason text);
    insert into family_accounts values ('${family}'), ('${other}');
    insert into profiles values ('${child}', '${family}', 'Ada', 'child'), ('${sibling}', '${family}', 'Jo', 'child'),
      ('${stranger}', '${other}', 'Sol', 'child'), ('${adult}', '${family}', 'Parent', 'parent');
    insert into child_daily_steps values
      ('${child}', (now() at time zone 'America/Chicago')::date, 1, 'Reading', 'Frogs', null, false, false, 'private'),
      ('${child}', (now() at time zone 'America/Chicago')::date - 1, 1, 'Yesterday', 'Old', null, true, false, 'private'),
      ('${sibling}', (now() at time zone 'America/Chicago')::date, 1, 'Science', 'Private', null, false, false, 'private');
    insert into wallet_entries values ('${child}', 50, 'lesson', now(), null),
      ('${child}', -20, 'adjustment', now(), 'Private spending reason'),
      ('${sibling}', 100, 'lesson', now(), null);
  `)
  await db.exec(sql)
  await db.exec(sql)

  const grant = async id => (await db.query('select create_home_base_grant($1) as token', [id])).rows[0].token
  const read = async token => (await db.query('select read_home_base_grant($1) as snapshot', [token])).rows[0].snapshot
  await db.exec(`set fixture.uid = '${family}'; set role authenticated`)
  await assert.rejects(grant(child), /Fresh parent password required/)
  await db.exec(`select set_config('fixture.jwt', jsonb_build_object('amr', jsonb_build_array(jsonb_build_object(
    'method', 'password', 'timestamp', extract(epoch from now())::bigint - 120)))::text, false)`)
  await assert.rejects(grant(child), /Fresh parent password required/)
  await db.exec(`select set_config('fixture.jwt', jsonb_build_object('amr', jsonb_build_array(jsonb_build_object(
    'method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text, false)`)
  await assert.rejects(grant(stranger), /Fresh parent password required/)
  await assert.rejects(grant(adult), /Fresh parent password required/)
  const token = await grant(child)
  assert.match(token, /^[a-f0-9]{64}$/)
  await assert.rejects(db.query('select token_hash from home_base_grants'), /permission denied/)
  await db.exec('set role anon')
  await assert.rejects(grant(child), /permission denied/)
  assert.equal(await read('0'.repeat(64)), null)
  const first = await read(token)
  assert.deepEqual(first.steps, [{ label: 'Reading', title: 'Frogs', status: 'todo' }])
  assert.deepEqual(first.wallet, { balance: 30, earnedToday: 50, deductionsToday: 20 })
  assert.equal(first.childName, 'Ada')
  await db.exec("reset role; update child_daily_steps set completed = true where title = 'Frogs'; set role anon")
  assert.equal((await read(token)).steps[0].status, 'done')
  await db.query('select revoke_home_base_grant($1)', [token])
  assert.equal(await read(token), null)
  await db.exec('set role authenticated')
  const again = await grant(child)
  await db.exec("set fixture.jwt = '{}'")
  await assert.rejects(db.query('select revoke_home_base_profile($1)', [child]), /Fresh parent password required/)
  await db.exec('set role anon')
  assert.equal((await read(again)).childName, 'Ada')
  await db.exec('set role authenticated')
  await db.exec(`select set_config('fixture.jwt', jsonb_build_object('amr', jsonb_build_array(jsonb_build_object(
    'method', 'password', 'timestamp', extract(epoch from now())::bigint)))::text, false)`)
  await db.query('select revoke_home_base_profile($1)', [child])
  await db.exec('set role anon')
  assert.equal(await read(again), null)
  console.log('PASS: password freshness, child scope, live progress and wallet totals, token and parent revocation')
} finally {
  await db.close()
}
