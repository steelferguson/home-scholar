// Offline mirror of scripts/setup_paper_photos.sql for the browser fixtures:
// the photo functions on the fixture's work items, and a small stand-in for
// the private 'paper-work' storage bucket. Files are kept in localStorage as
// data URLs ('fixture:paper-files'), so they are still there after a reload.
//   localStorage 'fixture:paper-photos' = 'missing'   the script has not run
//   localStorage 'fixture:paper-photos' = 'offline'   uploads fail
import { cleanPhotos, MAX_PHOTOS } from '../../src/lib/paperPhotos'

const FILES = 'fixture:paper-files', ITEMS = 'fixture:work_items'
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback } }
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value))
const mode = () => localStorage.getItem('fixture:paper-photos')
const fail = (message, more) => ({ data: null, error: { message, ...more } })

export function photoRpc(name, args = {}) {
  if (!['paper_photos_ready', 'paper_photo_orphans', 'attach_paper_photo', 'detach_paper_photo', 'turn_paper_photo'].includes(name)) return undefined
  if (mode() === 'missing') return fail(`Could not find the function public.${name}`, { code: 'PGRST202' })
  if (name === 'paper_photos_ready') return { data: true, error: null }
  const rows = read(ITEMS, [])
  if (name === 'paper_photo_orphans') return { data: [], error: null } // nothing here is a day old
  const row = rows.find(r => r.id === args.p_id)
  if (!row) return fail('not your work item')
  const photos = cleanPhotos(row.photos)
  if (name === 'attach_paper_photo' && !photos.some(p => p.path === args.p_path)) {
    if (photos.length >= MAX_PHOTOS) return fail('this piece already has 3 photos')
    if (!args.p_path.startsWith(`${row.profile_id}/${row.id}/`)) return fail('that photo does not belong to this piece')
    photos.push({ path: args.p_path, turn: 0 })
  }
  row.photos = name === 'detach_paper_photo' ? photos.filter(p => p.path !== args.p_path)
    : name === 'turn_paper_photo' ? photos.map(p => (p.path === args.p_path ? { ...p, turn: args.p_turn } : p)) : photos
  write(ITEMS, rows)
  return { data: row.photos, error: null }
}

const dataUrl = blob => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})
export const photoStorage = {
  from: bucket => {
    if (bucket !== 'paper-work') throw new Error(`fixture: no bucket ${bucket}`)
    const sign = path => { const url = read(FILES, {})[path]; return url ? { path, signedUrl: url, error: null } : { path, signedUrl: null, error: 'Object not found' } }
    return {
      upload: async (path, blob) => {
        if (mode() === 'offline') return fail('Failed to fetch')
        const url = await dataUrl(blob), files = read(FILES, {})
        if (files[path]) return fail('The resource already exists', { statusCode: '409' })
        write(FILES, { ...files, [path]: url })
        return { data: { path }, error: null }
      },
      createSignedUrl: async path => { const link = sign(path); return link.error ? fail(link.error) : { data: link, error: null } },
      createSignedUrls: async paths => ({ data: paths.map(sign), error: null }),
      remove: async paths => {
        const files = read(FILES, {})
        paths.forEach(path => delete files[path])
        write(FILES, files)
        return { data: paths.map(name => ({ name })), error: null }
      },
    }
  },
}
