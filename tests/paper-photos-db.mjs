// Exercises scripts/setup_paper_photos.sql on a real Postgres engine (PGlite):
// the widened kind check, the photos column and its constraint, the functions,
// and the storage policies on a small stand-in for Supabase's storage schema
// (buckets, objects, foldername). Queries run as the `authenticated` role, so
// RLS is really applied. Also: applied twice, applied again after the older
// scripts, and applied where there is no storage schema.
// Usage: node tests/paper-photos-db.mjs [/abs/path/package.json with @electric-sql/pglite]
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { photoPath, thumbPath, BUCKET, paperRow } from '../src/lib/paperPhotos.js'
import { KINDS } from '../src/lib/workItems.js'
const require = createRequire(process.argv[2] || import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const read = file => readFile(new URL(`../scripts/${file}`, import.meta.url), 'utf8')
const script = await read('setup_paper_photos.sql')

const family = '00000000-0000-4000-8000-000000000001', other = '00000000-0000-4000-8000-000000000002'
async function base(db) {
  await db.exec(`CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
    CREATE ROLE authenticated; CREATE ROLE anon;
    GRANT USAGE ON SCHEMA auth, public TO authenticated, anon;`)
  await db.exec((await read('setup_db.sql')).split('-- SEED DATA:')[0])
  await db.exec((await read('migrate_visual_lessons.sql')).split('-- SEED:')[0])
  await db.exec(await read('migrate_child_profiles.sql'))
}
// Supabase's own shape, only what the script and the app use.
const storage = db => db.exec(`CREATE SCHEMA storage;
  CREATE TABLE storage.buckets (id text PRIMARY KEY, name text NOT NULL, public boolean DEFAULT false, file_size_limit bigint, allowed_mime_types text[]);
  CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text REFERENCES storage.buckets(id), name text,
    owner uuid, created_at timestamptz DEFAULT now(), UNIQUE (bucket_id, name));
  CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
    SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  GRANT USAGE ON SCHEMA storage TO authenticated, anon;
  GRANT ALL ON storage.objects TO authenticated, anon;`)

// 1. Without work_items it refuses.
{
  const db = new PGlite()
  try {
    await base(db)
    await assert.rejects(db.exec(script), /setup_review\.sql first/)
  } finally { await db.close() }
}

// 2. Without a storage schema: everything but the bucket, twice, with a notice.
{
  const db = new PGlite()
  try {
    await base(db)
    for (const file of ['setup_review.sql', 'setup_investigation_log.sql']) await db.exec(await read(file))
    const notices = []
    await db.exec(script, { onNotice: n => notices.push(n.message) }); await db.exec(script)
    assert.ok(notices.some(n => /No storage schema/.test(n)), notices.join('; '))
    assert.equal((await db.query('SELECT paper_photos_ready() AS r')).rows[0].r, false, 'no bucket: the app hides the camera')
    assert.equal((await db.query('SELECT * FROM paper_photo_orphans()')).rows.length, 0)
  } finally { await db.close() }
}

// 3. The full flow.
const db = new PGlite()
try {
  await base(db); await storage(db)
  await db.exec(`INSERT INTO auth.users VALUES ('${family}'), ('${other}');`)
  for (const file of ['setup_review.sql', 'setup_investigation_log.sql']) await db.exec(await read(file))
  const child = async (uid, name) => (await db.query(`INSERT INTO profiles(user_id,name) VALUES ($1,$2) RETURNING id`, [uid, name])).rows[0].id
  const rush = await child(family, 'Rush'), jett = await child(family, 'Jett'), stranger = await child(other, 'Stranger')
  await db.query(`INSERT INTO work_items(profile_id,kind,mode,title) VALUES ($1,'investigation','paper','Old log')`, [rush])
  await assert.rejects(db.query(`INSERT INTO storage.buckets(id,name) VALUES (NULL,'x')`))
  // A bucket somebody made by hand, open to everyone, is closed.
  await db.exec(`INSERT INTO storage.buckets(id,name,public) VALUES ('paper-work','paper-work',true), ('visual','visual',true)`)
  await db.exec(script); await db.exec(script)
  await db.exec(`GRANT SELECT, INSERT, UPDATE, DELETE ON public.work_items TO authenticated, anon; GRANT SELECT ON public.profiles TO authenticated, anon;`)
  assert.deepEqual((await db.query(`SELECT public, file_size_limit::int AS size, allowed_mime_types AS mime FROM storage.buckets WHERE id='${BUCKET}'`)).rows,
    [{ public: false, size: 2097152, mime: ['image/jpeg'] }], 'private, 2 MB, JPEG only')

  // Run as a signed-in family (or as nobody), with RLS on.
  const as = async (uid, fn, role = 'authenticated') => {
    await db.exec(`SELECT set_config('test.uid', '${uid || ''}', false); SET ROLE ${role}`)
    try { return await fn() } finally { await db.exec(`RESET ROLE; SELECT set_config('test.uid', '', false)`) }
  }
  const q = async (sql, args) => (await db.query(sql, args)).rows
  const insert = (id, profileId, row = {}) => {
    const r = { ...paperRow(profileId, { title: 'Handwriting on paper', prompt: 'Copy a sentence.' }), ...row }
    return q(`INSERT INTO work_items(id,profile_id,kind,mode,title,prompt) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [id, profileId, r.kind, r.mode, r.title, r.prompt])
  }
  const upload = name => q(`INSERT INTO storage.objects(bucket_id,name) VALUES ('${BUCKET}',$1) RETURNING name`, [name])
  const photos = (fn, ...args) => q(`SELECT ${fn}(${args.map((_, i) => `$${i + 1}`)}) AS p`, args).then(r => r[0].p)
  const item = crypto.randomUUID(), theirs = crypto.randomUUID()
  assert.equal(await as(family, () => photos('paper_photos_ready')), true)

  // The new kind, and every old one.
  await as(family, async () => {
    const [row] = await insert(item, rush)
    assert.equal(row.kind, 'paper'); assert.deepEqual(row.photos, [])
    for (const kind of KINDS) await insert(crypto.randomUUID(), rush, { kind })
    await assert.rejects(insert(crypto.randomUUID(), rush, { kind: 'essay' }), /kind_check/)
    await assert.rejects(insert(crypto.randomUUID(), stranger), /row-level security/)
  })
  await as(other, () => insert(theirs, stranger))

  // Uploading: own folders and well-formed names only.
  const one = photoPath(rush, item, 1), two = photoPath(rush, item, 1798000000002), three = photoPath(rush, item, 1798000000003)
  await as(family, async () => {
    for (const path of [one, two, three]) { await upload(path); await upload(thumbPath(path)) }
    for (const bad of [photoPath(stranger, theirs, 1), `${rush}/1.jpg`, `${rush}/${item}/1.png`, `${rush}/${item}/../${theirs}/1.jpg`, `${rush}/${item}/x/1.jpg`, 'loose.jpg'])
      await assert.rejects(upload(bad), /row-level security/, bad)
    await assert.rejects(q(`INSERT INTO storage.objects(bucket_id,name) VALUES ('visual',$1)`, [one]), /row-level security/, 'no way into other buckets')
    assert.equal((await q('SELECT name FROM storage.objects')).length, 6)
    assert.equal((await q(`UPDATE storage.objects SET name=name||'x' RETURNING 1`)).length, 0, 'files are never overwritten')
  })
  await as(other, async () => {
    assert.equal((await q('SELECT name FROM storage.objects')).length, 0, 'another family sees no file')
    assert.equal((await q('DELETE FROM storage.objects RETURNING 1')).length, 0)
    assert.equal((await q(`SELECT id FROM work_items WHERE id=$1`, [item])).length, 0, 'nor the piece')
  })
  await as(null, async () => {
    assert.equal((await q('SELECT name FROM storage.objects')).length, 0, 'signed out: nothing')
    await assert.rejects(photos('attach_paper_photo', item, one), /permission denied/)
  }, 'anon')

  // Attaching: in order, once each, three at most, only this piece's own files.
  await as(family, async () => {
    await photos('attach_paper_photo', item, three)
    await photos('attach_paper_photo', item, one)
    assert.deepEqual(await photos('attach_paper_photo', item, one), [{ path: one, turn: 0 }, { path: three, turn: 0 }], 'sent twice, there once; in the order taken')
    const sibling = crypto.randomUUID()
    await insert(sibling, jett)
    for (const bad of [photoPath(jett, sibling, 1), photoPath(rush, sibling, 1), photoPath(stranger, theirs, 1), 'https://example.test/1.jpg', thumbPath(two), null])
      await assert.rejects(photos('attach_paper_photo', item, bad), /does not belong/, String(bad))
    await photos('attach_paper_photo', item, two)
    await assert.rejects(photos('attach_paper_photo', item, photoPath(rush, item, 4)), /already has 3/)
    assert.deepEqual((await photos('turn_paper_photo', item, two, 270)).map(p => p.turn), [0, 270, 0])
    await assert.rejects(photos('turn_paper_photo', item, two, 45), /turn must be/)
    assert.equal((await q(`UPDATE work_items SET photos='[]' WHERE id=$1 RETURNING 1`, [item])).length, 0, 'no direct updates')
    // An insert cannot point at someone else's file either.
    await assert.rejects(q(`INSERT INTO work_items(profile_id,kind,mode,photos) VALUES ($1,'paper','paper',$2)`, [rush, JSON.stringify([{ path: photoPath(stranger, theirs, 1), turn: 0 }])]), /photos_check/)
    // Reviewing works as for typed work and keeps the photos.
    const [reviewed] = await q(`SELECT * FROM review_work_item($1,'🌟','Neat letters!')`, [item])
    assert.equal(reviewed.sticker, '🌟'); assert.equal(reviewed.photos.length, 3)
  })
  await as(other, async () => {
    await assert.rejects(photos('attach_paper_photo', item, one), /not your work item/)
    await assert.rejects(photos('attach_paper_photo', theirs, one), /does not belong/)
    await assert.rejects(photos('detach_paper_photo', item, one), /not your work item/)
    await assert.rejects(photos('turn_paper_photo', item, one, 90), /not your work item/)
  })
  for (const bad of ['{}', '[1]', `[{"path":"${one}"}]`, `[{"path":"${one}","turn":0,"x":1}]`, `[{"path":"${one}","turn":0},{"path":"${one}","turn":0}]`, `[{"path":"${one}","turn":45}]`])
    await assert.rejects(db.query(`UPDATE work_items SET photos=$1 WHERE id=$2`, [bad, item]), /photos_check/, bad)

  // Leftovers: a detached photo and the files of a deleted piece, after a day.
  await as(family, async () => { assert.deepEqual(await photos('detach_paper_photo', item, one), [{ path: two, turn: 270 }, { path: three, turn: 0 }]) })
  const orphans = () => q('SELECT * FROM paper_photo_orphans() AS name').then(r => r.map(x => x.name).sort())
  await as(family, async () => assert.deepEqual(await orphans(), [], 'a day of grace'))
  await db.exec(`UPDATE storage.objects SET created_at = now() - interval '2 days'`)
  await as(family, async () => assert.deepEqual(await orphans(), [one, thumbPath(one)].sort()))
  await as(other, async () => assert.deepEqual(await orphans(), []))
  await as(family, async () => {
    await q('DELETE FROM work_items WHERE id=$1', [item])
    const left = await orphans()
    assert.equal(left.length, 6, 'the piece is gone: all its files are leftovers')
    assert.equal((await q('DELETE FROM storage.objects WHERE name = ANY($1) RETURNING 1', [left])).length, 6, 'and the family may remove them')
    assert.deepEqual(await orphans(), [])
  })

  // The older scripts can run again, with paper pieces already there.
  await as(family, () => insert(crypto.randomUUID(), rush))
  for (const file of ['setup_review.sql', 'setup_investigation_log.sql']) await db.exec(await read(file))
  await as(family, () => insert(crypto.randomUUID(), rush))
  await db.exec(script)
  assert.equal((await q(`SELECT count(*)::int AS n FROM pg_policies WHERE schemaname='storage'`))[0].n, 3)
  console.log('PASS: paper kind and photos (twice, and around the older scripts), own files only, three at most, order, turn, detach, leftovers, other families and signed-out users kept out, no-storage database')
} finally { await db.close() }
