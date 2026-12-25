// Photos of paper work (handwriting, stories, spelling tests, drawings): the
// rules and the Supabase calls. The pictures are in the private storage bucket
// 'paper-work'; work_items.photos holds only { path, turn } entries, set by
// the functions in scripts/setup_paper_photos.sql. Making a photo small is
// src/lib/paperImage.js; sending and retrying is src/lib/photoOutbox.js.
// The Supabase client is always passed in, as in workItems.js.

export const BUCKET = 'paper-work'
export const MAX_PHOTOS = 3
export const MAX_EDGE = 1600 // px, the long side of a stored photo
export const THUMB_EDGE = 320
export const QUALITIES = [0.8, 0.7, 0.6] // JPEG quality, tried until it is small enough
export const TARGET_BYTES = 400 * 1024
export const MAX_BYTES = 2 * 1024 * 1024 // also the bucket's limit
export const SETUP_NOTE = 'Photos need the database update (scripts/setup_paper_photos.sql).'

// ---- Pictures ----
// The size that fits in a square of `edge`, never larger than the original.
export function fitWithin(width, height, edge = MAX_EDGE) {
  const scale = Math.min(1, edge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export const NOT_A_PICTURE = 'That is not a picture we can open. Try a different one.'
export const TOO_BIG = 'That picture is too big to send. Take it again a little farther away.'
// A message when the chosen file cannot be a photo, else null. Some phones
// give no type; those are tried, and refused if they do not open.
export function fileProblem(file) {
  if (!file || !(file.size > 0)) return NOT_A_PICTURE
  const type = String(file.type || '').toLowerCase()
  return type && (!type.startsWith('image/') || type.includes('svg')) ? NOT_A_PICTURE : null
}

// ---- Paths: <profile_id>/<work_item_id>/<n>.jpg and <n>_thumb.jpg ----
export const photoPath = (profileId, workItemId, n) => `${profileId}/${workItemId}/${n}.jpg`
export const thumbPath = path => path.replace(/\.jpg$/, '_thumb.jpg')
const PATH = /^[\w-]+\/[\w-]+\/\d{1,15}\.jpg$/

// n is the time the photo was taken in milliseconds, moved on when two come
// together: photos sort in the order taken, and a name is never used twice, so
// "this file is already there" always means our own upload already arrived.
let lastNumber = 0
export function nextNumber(now = Date.now()) {
  lastNumber = Math.max(now, lastNumber + 1)
  return lastNumber
}

// ---- work_items.photos ----
export const TURNS = [0, 90, 180, 270]
export const cleanPhotos = photos => (Array.isArray(photos) ? photos : [])
  .filter(p => p && typeof p.path === 'string' && PATH.test(p.path))
  .map(p => ({ path: p.path, turn: TURNS.includes(p.turn) ? p.turn : 0 }))
export const nextTurn = turn => TURNS[(TURNS.indexOf(turn) + 1) % 4]

// The work_items row for a paper piece that has no lesson of its own.
export const paperRow = (profileId, { title, prompt } = {}) => ({
  profile_id: profileId, lesson_id: null, kind: 'paper', mode: 'paper',
  title: String(title || '').trim().slice(0, 200) || 'Paper work', prompt: String(prompt || '').trim().slice(0, 2000) || null,
  body: null, planner: [], checklist: [],
})

// ---- Is it set up? ----
const isMissing = error => ['PGRST202', '42883', '42P01'].includes(error?.code) || /could not find the function|does not exist|schema cache/i.test(error?.message || '')
const READY_KEY = 'paper-photos-ready'
const remembered = value => {
  try {
    if (value === undefined) return localStorage.getItem(READY_KEY) === '1'
    if (value) localStorage.setItem(READY_KEY, '1'); else localStorage.removeItem(READY_KEY)
  } catch { /* private mode */ }
  return false
}
// 'ready', 'missing' (the script has not run) or 'unknown' (no answer, and
// this device has never had a yes). Offline, an earlier yes still counts, so
// a photo can be taken and sent later.
export async function photosState(client) {
  try {
    const { data, error } = await client.rpc('paper_photos_ready')
    if (!error || isMissing(error)) {
      const ready = !error && data === true
      remembered(ready)
      return ready ? 'ready' : 'missing'
    }
  } catch { /* offline */ }
  return remembered() ? 'ready' : 'unknown'
}

// ---- Signed links ----
// The bucket is private: a picture is shown through a link that stops working
// after LINK_SECONDS. Links are kept in memory and reused until shortly before
// then, and links asked for together are signed in one request.
export const LINK_SECONDS = 15 * 60
const links = new Map() // path -> { url, until }
export const cachedLink = (path, now = Date.now()) => { const link = links.get(path); return link && link.until > now ? link.url : null }
export const forgetLink = path => links.delete(path)

export async function signLinks(client, paths, now = Date.now()) {
  const wanted = [...new Set(paths)].filter(path => !cachedLink(path, now))
  for (let i = 0; i < wanted.length; i += 100) {
    const { data, error } = await client.storage.from(BUCKET).createSignedUrls(wanted.slice(i, i + 100), LINK_SECONDS)
    if (error) throw new Error('Could not load the pictures.')
    for (const link of data || []) if (link.signedUrl && !link.error) links.set(link.path, { url: link.signedUrl, until: now + (LINK_SECONDS - 60) * 1000 })
  }
  return paths.map(path => cachedLink(path, now))
}

let batch = null
// One link, or null when the picture cannot be reached.
export async function photoLink(client, path) {
  if (cachedLink(path)) return cachedLink(path)
  if (batch?.client !== client) {
    const mine = { client, paths: [] }
    batch = mine
    mine.done = new Promise(resolve => setTimeout(resolve, 0)).then(() => { if (batch === mine) batch = null; return signLinks(client, mine.paths) })
  }
  batch.paths.push(path)
  await batch.done.catch(() => {})
  return cachedLink(path)
}

// ---- Changing a piece's photos (parent) ----
async function change(client, name, args, problem) {
  const { data, error } = await client.rpc(name, args)
  if (error) throw new Error(isMissing(error) ? SETUP_NOTE : problem)
  return cleanPhotos(data)
}
export const turnPhoto = (client, workItemId, photo) =>
  change(client, 'turn_paper_photo', { p_id: workItemId, p_path: photo.path, p_turn: nextTurn(photo.turn) }, 'Could not turn this picture. Please try again.')

// The files go first: if that fails the photo stays listed and can be deleted
// again, instead of being left in the bucket with nothing pointing to it.
export async function deletePhoto(client, workItemId, photo) {
  const problem = 'Could not delete this picture. Please try again.'
  const { error } = await client.storage.from(BUCKET).remove([photo.path, thumbPath(photo.path)])
  if (error) throw new Error(problem)
  forgetLink(photo.path); forgetLink(thumbPath(photo.path))
  return change(client, 'detach_paper_photo', { p_id: workItemId, p_path: photo.path }, problem)
}

// Removes the family's files that no piece points to any more. Quiet: it is
// housekeeping, and tries again next time. Returns how many were removed.
export async function cleanUpFiles(client) {
  try {
    const { data, error } = await client.rpc('paper_photo_orphans')
    const names = error ? [] : (data || []).map(row => (typeof row === 'string' ? row : row?.paper_photo_orphans)).filter(Boolean)
    if (!names.length) return 0
    const removed = await client.storage.from(BUCKET).remove(names)
    return removed.error ? 0 : names.length
  } catch { return 0 }
}
