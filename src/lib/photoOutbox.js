// Photos on their way to the parent. Every photo is first kept on the device
// (IndexedDB), then sent, and only forgotten once it is attached to its piece,
// so a lost connection or a closed app never loses one. It is sent again when
// the app opens, when the connection comes back, or on "Try again".
//
// Sending one photo can stop after any part and be repeated from the start:
// the piece has its id already, a file name is never used twice, and
// attaching twice changes nothing.
import { BUCKET, photoPath, thumbPath, nextNumber, cleanPhotos } from './paperPhotos.js'
import { saveWorkItem } from './workItems.js'

// ---- Where waiting photos are kept ----
// ArrayBuffers and not Blobs: older iPads lose Blobs kept in IndexedDB. When
// IndexedDB is not there (private mode) they last as long as the page does.
const DB = 'home-scholar-photos', STORE = 'outbox'
export function deviceStore(idb = globalThis.indexedDB) {
  const memory = new Map()
  let opened = null
  const open = () => (opened ??= new Promise((resolve, reject) => {
    if (!idb) { reject(new Error('no indexedDB')); return }
    const request = idb.open(DB, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'key' })
    request.onsuccess = () => { request.result.onclose = () => { opened = null }; resolve(request.result) }
    request.onerror = () => { opened = null; reject(request.error) }
  }))
  const run = async (mode, use) => {
    const db = await open()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode)
      const request = use(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(request.result)
      tx.onerror = tx.onabort = () => reject(tx.error)
    })
  }
  return {
    all: async () => [...await run('readonly', s => s.getAll()).catch(() => []), ...memory.values()],
    put: job => run('readwrite', s => s.put(job)).then(() => { memory.delete(job.key) }, () => { memory.set(job.key, job) }),
    remove: async key => { memory.delete(key); await run('readwrite', s => s.delete(key)).catch(() => {}) },
  }
}

const alreadyThere = error => String(error?.statusCode || error?.status) === '409' || /already exists|duplicate/i.test(error?.message || '')
// The piece is gone or full: sending again can never work.
const hopeless = error => /not your work item|already has 3|does not belong/i.test(error?.message || '')

export function createOutbox(store) {
  let state = { jobs: [], sent: {} } // jobs: { key, profileId, workItemId, status, progress }; sent: { [workItemId]: count }
  const watchers = new Set(), receivers = new Set()
  const tried = new Set(), wanted = new Set()
  let running = null

  const set = next => { state = { ...state, ...next }; watchers.forEach(fn => fn()) }
  const mark = (key, change) => set({ jobs: state.jobs.map(job => (job.key === key ? { ...job, ...change } : job)) })
  const drop = async key => { await store.remove(key); set({ jobs: state.jobs.filter(job => job.key !== key) }) }
  const list = async () => {
    const jobs = (await store.all()).sort((a, b) => a.n - b.n)
    const known = new Map(state.jobs.map(job => [job.key, job]))
    set({ jobs: jobs.map(({ key, profileId, workItemId }) => known.get(key) || { key, profileId, workItemId, status: 'waiting', progress: 0 }) })
    return jobs
  }

  async function send(client, job) {
    const files = client.storage.from(BUCKET)
    const upload = async (path, bytes) => {
      const { error } = await files.upload(path, new Blob([bytes], { type: 'image/jpeg' }), { contentType: 'image/jpeg', upsert: false })
      if (error && !alreadyThere(error)) throw error
    }
    const path = photoPath(job.profileId, job.workItemId, job.n)
    if (job.row && !await saveWorkItem(client, job.row)) throw new Error('The piece was not saved')
    mark(job.key, { progress: 15 })
    await upload(path, job.full)
    mark(job.key, { progress: 75 })
    await upload(thumbPath(path), job.thumb)
    mark(job.key, { progress: 90 })
    const { data, error } = await client.rpc('attach_paper_photo', { p_id: job.workItemId, p_path: path })
    if (error) {
      if (hopeless(error)) await files.remove([path, thumbPath(path)]).catch(() => {})
      throw error
    }
    return cleanPhotos(data)
  }

  // One at a time. Asking while photos are being sent adds to the same run.
  async function run(client) {
    for (;;) {
      const job = (await list()).find(j => wanted.has(j.profileId) && !tried.has(j.key))
      if (!job) { running = null; return } // from here a new flush() starts a new run
      tried.add(job.key)
      mark(job.key, { status: 'sending', progress: 5 })
      try {
        const photos = await send(client, job)
        await drop(job.key)
        set({ sent: { ...state.sent, [job.workItemId]: (state.sent[job.workItemId] || 0) + 1 } })
        receivers.forEach(fn => fn({ workItemId: job.workItemId, photos }))
      } catch (error) {
        if (hopeless(error)) await drop(job.key)
        else mark(job.key, { status: 'failed', progress: 0 })
      }
    }
  }

  return {
    subscribe: fn => { watchers.add(fn); return () => watchers.delete(fn) },
    snapshot: () => state,
    // fn({ workItemId, photos }) after each photo is attached.
    onSent: fn => { receivers.add(fn); return () => receivers.delete(fn) },
    // Keep photos ({ full, thumb } from paperImage.js) for a piece. `row` is the
    // work_items row when it is not saved yet; it is saved before the photos.
    async add(photos, { profileId, workItemId, row = null }) {
      for (const { full, thumb } of photos) {
        const n = nextNumber()
        await store.put({ key: `${workItemId}/${n}`, profileId, workItemId, n, full, thumb, row: row && { ...row, id: workItemId } })
      }
      await list()
    },
    // Send what is waiting for these children. Never throws.
    flush(client, profileIds) {
      profileIds.forEach(id => wanted.add(id))
      tried.clear()
      running ??= run(client).catch(() => { running = null })
      return running
    },
    forget: drop,
  }
}

export const outbox = createOutbox(deviceStore())
