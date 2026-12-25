import test from 'node:test'
import assert from 'node:assert/strict'
import { fitWithin, fileProblem, photoPath, thumbPath, nextNumber, cleanPhotos, nextTurn, paperRow, photosState, photoLink, cachedLink, forgetLink, signLinks,
  turnPhoto, deletePhoto, cleanUpFiles, LINK_SECONDS, MAX_EDGE, THUMB_EDGE, NOT_A_PICTURE, SETUP_NOTE, TARGET_BYTES } from '../src/lib/paperPhotos.js'
import { drawJpegs } from '../src/lib/paperJpegs.js'
import { createOutbox, deviceStore } from '../src/lib/photoOutbox.js'
import { saveWorkItem, mergeQueue } from '../src/lib/workItems.js'
import { choices, pick, monthName, dayName } from '../src/lib/portfolio.js'
import { workInWeek, summaryText } from '../src/lib/weeklySummary.js'

test('sizes: the long side is capped, the shape kept, nothing enlarged', () => {
  assert.deepEqual(fitWithin(4032, 3024), { width: 1600, height: 1200 })
  assert.deepEqual(fitWithin(3024, 4032, THUMB_EDGE), { width: 240, height: 320 })
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 })
  assert.deepEqual(fitWithin(10000, 1), { width: 1600, height: 1 })
})

test('files: only pictures', () => {
  assert.equal(fileProblem({ type: 'image/jpeg', size: 9 }), null)
  assert.equal(fileProblem({ type: 'image/heic', size: 9 }), null)
  assert.equal(fileProblem({ type: '', size: 9 }), null, 'no type: tried')
  for (const bad of [null, { type: 'image/jpeg', size: 0 }, { type: 'application/pdf', size: 9 }, { type: 'video/mp4', size: 9 }, { type: 'image/svg+xml', size: 9 }]) assert.equal(fileProblem(bad), NOT_A_PICTURE)
})

test('paths and numbers', () => {
  assert.equal(photoPath('kid', 'item', 7), 'kid/item/7.jpg')
  assert.equal(thumbPath('kid/item/7.jpg'), 'kid/item/7_thumb.jpg')
  const now = Date.now() + 1000
  const [a, b, c] = [nextNumber(now), nextNumber(now), nextNumber(now - 500)]
  assert.ok(a < b && b < c, 'never the same number, always later')
  assert.deepEqual(cleanPhotos([{ path: 'k/i/1.jpg', turn: 90, x: 1 }, { path: 'k/i/2.jpg', turn: 5 }, { path: 'https://x.test/1.jpg' }, null, 'k/i/3.jpg']),
    [{ path: 'k/i/1.jpg', turn: 90 }, { path: 'k/i/2.jpg', turn: 0 }])
  assert.deepEqual(cleanPhotos(undefined), [])
  assert.deepEqual([0, 90, 180, 270].map(nextTurn), [90, 180, 270, 0])
  assert.deepEqual(paperRow('kid', { title: ' Handwriting ', prompt: '' }), { profile_id: 'kid', lesson_id: null, kind: 'paper', mode: 'paper', title: 'Handwriting', prompt: null, body: null, planner: [], checklist: [] })
  assert.equal(paperRow('kid').title, 'Paper work')
})

test('JPEGs: smaller quality until the target is met, white behind, a thumbnail', async () => {
  const canvases = [], asked = []
  const makeCanvas = (width, height) => {
    const canvas = { width, height, ops: [], getContext: () => ({ fillRect: () => canvas.ops.push('fill'), drawImage: () => canvas.ops.push('draw') }) }
    canvases.push(canvas)
    return { canvas, encode: async quality => { asked.push(quality); return new Blob([new Uint8Array(quality > 0.75 && width > 400 ? TARGET_BYTES + 1 : 100)], { type: 'image/jpeg' }) } }
  }
  const photo = await drawJpegs({}, 4000, 3000, makeCanvas)
  assert.deepEqual([photo.width, photo.height, photo.full.byteLength, photo.thumb.byteLength], [1600, 1200, 100, 100])
  assert.deepEqual(asked, [0.8, 0.7, 0.75])
  assert.deepEqual(canvases.map(c => [c.width, c.height]), [[MAX_EDGE, 1200], [THUMB_EDGE, 240]])
  assert.deepEqual(canvases[0].ops, ['fill', 'draw'])
  await assert.rejects(drawJpegs({}, 10, 10, () => ({ canvas: canvases[0], encode: async () => null })), /no JPEG/)
})

// ---- A stand-in client: work_items, the photo functions and the bucket ----
function fakeClient() {
  const c = { items: new Map(), files: new Map(), calls: [], down: null, missing: false, signed: 0 }
  const fail = message => ({ data: null, error: { message } })
  c.from = () => ({ insert: async row => {
    c.calls.push('insert')
    if (c.down === 'insert') return fail('Failed to fetch')
    if (c.items.has(row.id)) return { error: { code: '23505', message: 'duplicate key' } }
    c.items.set(row.id, { ...row, photos: [] })
    return { error: null }
  } })
  c.rpc = async (name, args) => {
    c.calls.push(name)
    if (c.missing) return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }
    if (c.down === 'net') throw new Error('Failed to fetch')
    if (name === 'paper_photos_ready') return { data: true, error: null }
    if (name === 'paper_photo_orphans') return { data: ['kid/gone/1.jpg'], error: null }
    if (c.down === name) return fail('Failed to fetch')
    const row = c.items.get(args.p_id)
    if (!row) return fail('not your work item')
    if (name === 'attach_paper_photo' && !row.photos.some(p => p.path === args.p_path)) row.photos.push({ path: args.p_path, turn: 0 })
    if (name === 'detach_paper_photo') row.photos = row.photos.filter(p => p.path !== args.p_path)
    if (name === 'turn_paper_photo') row.photos = row.photos.map(p => (p.path === args.p_path ? { ...p, turn: args.p_turn } : p))
    return { data: row.photos, error: null }
  }
  c.storage = { from: () => ({
    upload: async (path, blob) => {
      c.calls.push(`upload ${path.endsWith('_thumb.jpg') ? 'thumb' : 'full'}`)
      if (c.down === 'upload' || (c.down === 'thumb' && path.endsWith('_thumb.jpg'))) return fail('Failed to fetch')
      if (c.files.has(path)) return { data: null, error: { message: 'The resource already exists', statusCode: '409' } }
      c.files.set(path, blob); return { data: { path }, error: null }
    },
    remove: async paths => { if (c.down === 'remove') return fail('no'); paths.forEach(p => c.files.delete(p)); return { data: [], error: null } },
    createSignedUrls: async (paths, seconds) => { c.signed++; assert.equal(seconds, LINK_SECONDS); return { data: paths.map(path => (path.includes('gone') ? { path, signedUrl: null, error: 'x' } : { path, signedUrl: `https://signed.test/${path}`, error: null })), error: null } },
  }) }
  return c
}
const picture = () => ({ full: new Uint8Array([1, 2, 3]).buffer, thumb: new Uint8Array([1]).buffer })
const row = { profile_id: 'kid', kind: 'paper', mode: 'paper', title: 'Handwriting' }

test('outbox: saves the piece, then two pictures in order, and forgets them', async () => {
  const client = fakeClient(), store = deviceStore(null), box = createOutbox(store), sent = []
  box.onSent(x => sent.push(x))
  await box.add([picture(), picture()], { profileId: 'kid', workItemId: 'w1', row })
  assert.equal(box.snapshot().jobs.length, 2)
  await box.flush(client, ['kid'])
  assert.deepEqual(box.snapshot(), { jobs: [], sent: { w1: 2 } })
  assert.equal((await store.all()).length, 0)
  assert.equal(client.files.size, 4)
  assert.equal(client.items.get('w1').photos.length, 2)
  assert.deepEqual(sent.map(s => [s.workItemId, s.photos.length]), [['w1', 1], ['w1', 2]])
})

test('outbox: every way to fail keeps the picture, and trying again finishes the job once', async () => {
  for (const down of ['insert', 'upload', 'thumb', 'attach_paper_photo']) {
    const client = fakeClient(), store = deviceStore(null)
    client.down = down
    let box = createOutbox(store)
    await box.add([picture()], { profileId: 'kid', workItemId: 'w1', row })
    await box.flush(client, ['kid'])
    assert.equal(box.snapshot().jobs[0].status, 'failed', down)
    // The app is closed and opened again: a new outbox on the same store.
    box = createOutbox(store)
    client.down = null
    await box.flush(client, ['kid'])
    assert.deepEqual(box.snapshot(), { jobs: [], sent: { w1: 1 } }, down)
    assert.equal(client.items.get('w1').photos.length, 1); assert.equal(client.files.size, 2)
  }
})

test('outbox: only these children, pictures added during a run, a piece that is gone', async () => {
  const client = fakeClient(), box = createOutbox(deviceStore(null))
  await box.add([picture()], { profileId: 'someone', workItemId: 'w9', row: { ...row, profile_id: 'someone' } })
  await box.add([picture()], { profileId: 'kid', workItemId: 'w1', row })
  const run = box.flush(client, ['kid'])
  await box.add([picture()], { profileId: 'kid', workItemId: 'w2', row })
  await Promise.all([run, box.flush(client, ['kid'])])
  assert.deepEqual(box.snapshot().jobs.map(j => [j.profileId, j.status]), [['someone', 'waiting']])
  assert.deepEqual(box.snapshot().sent, { w1: 1, w2: 1 })
  await box.add([picture()], { profileId: 'kid', workItemId: 'deleted' })
  await box.flush(client, ['kid'])
  assert.equal(box.snapshot().jobs.length, 1, 'dropped: it could never be sent')
  assert.equal(client.files.size, 4, 'and its files are not left behind')
  await box.forget(box.snapshot().jobs[0].key)
  assert.equal(box.snapshot().jobs.length, 0)
})

test('saveWorkItem: an id makes saving again harmless', async () => {
  const client = fakeClient()
  assert.equal(await saveWorkItem(client, { ...row, id: 'w1' }), true)
  assert.equal(await saveWorkItem(client, { ...row, id: 'w1' }), true)
  assert.equal(client.items.size, 1); assert.equal(client.items.get('w1').kind, 'paper')
})

test('is it set up: yes, not run yet, no answer', async () => {
  const client = fakeClient()
  assert.equal(await photosState(client), 'ready')
  client.down = 'net'
  assert.equal(await photosState(client), 'unknown')
  Object.assign(client, { down: null, missing: true })
  assert.equal(await photosState(client), 'missing')
  await assert.rejects(turnPhoto(client, 'w1', { path: 'kid/w1/1.jpg', turn: 0 }), { message: SETUP_NOTE })
})

test('signed links: one request for many, kept until shortly before they end', async () => {
  const client = fakeClient()
  const got = await Promise.all(['a/b/1.jpg', 'a/b/2.jpg', 'a/gone/3.jpg'].map(p => photoLink(client, p)))
  assert.deepEqual(got, ['https://signed.test/a/b/1.jpg', 'https://signed.test/a/b/2.jpg', null])
  assert.equal(client.signed, 1)
  await photoLink(client, 'a/b/1.jpg'); assert.equal(client.signed, 1, 'reused')
  const now = Date.now()
  assert.equal(cachedLink('a/b/1.jpg', now + LINK_SECONDS * 1000 - 30000), null, 'not used in its last minute')
  await signLinks(client, ['a/b/1.jpg'], now + LINK_SECONDS * 1000); assert.equal(client.signed, 2)
  forgetLink('a/b/2.jpg'); assert.equal(cachedLink('a/b/2.jpg'), null)
})

test('deleting: the files first, so a failure leaves the photo listed', async () => {
  const client = fakeClient(), box = createOutbox(deviceStore(null))
  await box.add([picture()], { profileId: 'kid', workItemId: 'w1', row }); await box.flush(client, ['kid'])
  const [photo] = client.items.get('w1').photos
  assert.deepEqual((await turnPhoto(client, 'w1', photo)).map(p => p.turn), [90])
  client.down = 'remove'
  await assert.rejects(deletePhoto(client, 'w1', photo), /Could not delete/)
  assert.equal(client.items.get('w1').photos.length, 1)
  client.down = null
  assert.deepEqual(await deletePhoto(client, 'w1', photo), [])
  assert.equal(client.files.size, 0)
  client.files.set('kid/gone/1.jpg', 1)
  assert.equal(await cleanUpFiles(client), 1); assert.equal(client.files.size, 0)
  client.missing = true; assert.equal(await cleanUpFiles(client), 0)
})

const items = mergeQueue([
  { id: 'a', profile_id: 'kid', kind: 'paper', mode: 'paper', title: 'Handwriting on paper', photos: [{ path: 'kid/a/1.jpg', turn: 0 }], created_at: '2027-01-12T18:00:00Z' },
  { id: 'b', profile_id: 'kid', kind: 'writing', mode: 'paper', title: 'My Dog', created_at: '2027-01-11T18:00:00Z', reviewed_at: 'x', sticker: '🌟' },
  { id: 'c', profile_id: 'kid', kind: 'reading_log', mode: 'typed', title: 'Dog Man', created_at: '2027-02-01T03:00:00Z' },
])
test('portfolio: kinds and months with counts, Chicago days, filters', () => {
  assert.deepEqual(items.map(i => i.photos.length), [0, 1, 0], 'pieces without photos have an empty list')
  const { kinds, months } = choices(items)
  assert.deepEqual(kinds.map(k => [k.id, k.count]), [['writing', 1], ['paper', 1], ['reading_log', 1]])
  assert.deepEqual(months, [{ id: '2027-01', name: 'January 2027', count: 3 }], '9 pm on January 31 in Texas is January')
  assert.deepEqual(pick(items, { kind: 'paper' }).map(i => i.id), ['a'])
  assert.deepEqual(pick(items, { month: '2027-02' }), [])
  assert.equal(pick(items).length, 3)
  assert.equal(monthName('2027-05'), 'May 2027'); assert.equal(dayName('2027-01-04'), 'January 4, 2027')
})

test('weekly summary: paper work after the writing, with its day and pictures', () => {
  const work = workInWeek(items, '2027-01-11')
  assert.deepEqual(work.map(w => [w.title, w.photos.length]), [['My Dog', 0], ['Handwriting on paper', 1]])
  assert.match(work[1].kind, /^Paper work, .*12/)
  const text = summaryText({ name: 'Rush', week: 'x', headline: 'y', days: {}, glance: {}, subjects: [], reading: { books: [] }, mastered: [], slipped: [], help: [], waiting: [], ask: [], work })
  assert.match(text, /Handwriting on paper \(picture in the app\)/)
  assert.match(text, /My Dog \(on paper\)/)
})
