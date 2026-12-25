import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

// Learned songs in the guitar course: kept in the browser on its own, and in
// the person's account once Home Scholar hands that over (GuitarPage.jsx).
const site = new URL('../public/guitar/', import.meta.url)
const songs = JSON.parse(readFileSync(new URL('data/songs.json', site), 'utf8'))
const [first, second] = songs.map(s => s.id)

// The course page with just enough of a browser to open a song and click its button.
async function openSong(id, stored) {
  const els = {}
  const el = () => ({ innerHTML: '', textContent: '', dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, addEventListener() {}, querySelectorAll: () => [] })
  const store = { 'fretwork.v1': stored && JSON.stringify({ mods: {}, songs: stored }) }
  const window = {
    addEventListener() {}, scrollTo() {},
    document: { documentElement: el(), getElementById: i => els[i] ||= el() },
    location: { search: '?embed=1', hash: `#song-${id}` },
    localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v } },
    fetch: async () => ({ ok: true, json: async () => songs }),
    URLSearchParams,
  }
  window.window = window
  const page = vm.createContext(window)
  for (const f of ['theory', 'chords', 'render', 'app']) vm.runInContext(readFileSync(new URL(`js/${f}.js`, site), 'utf8'), page)
  await new Promise(done => setTimeout(done))
  return { button: els['learn-btn'], account: window.Fretwork.useAccount, reload: () => openSong(id, JSON.parse(store['fretwork.v1']).songs), inBrowser: () => JSON.parse(store['fretwork.v1']).songs }
}

test('on its own the page keeps a learned song in the browser', async () => {
  const page = await openSong(first)
  assert.equal(page.button.textContent, 'Mark this song as learned')
  await page.button.onclick()
  assert.equal(page.button.textContent, 'Learned. Click to undo')
  assert.deepEqual(page.inBrowser(), { [first]: 1 })
})

test('with an account the page shows its songs and saves each tick there', async () => {
  const page = await openSong(first)
  const ticks = []
  page.account([first], async (id, learned) => { ticks.push([id, learned]); return true })
  assert.equal(page.button.textContent, 'Learned. Click to undo')
  await page.button.onclick()
  assert.equal(page.button.textContent, 'Mark this song as learned')
  await page.button.onclick()
  assert.deepEqual(ticks, [[first, false], [first, true]])
  assert.deepEqual(page.inBrowser(), {})
})

test('songs ticked in the browser before move to the account once', async () => {
  const page = await openSong(second, { [first]: 1, [second]: 1 })
  const ticks = []
  page.account([second], async (id, learned) => { ticks.push([id, learned]); return true })
  assert.deepEqual(ticks, [[first, true]])
  assert.equal(page.button.textContent, 'Learned. Click to undo')
  await new Promise(done => setTimeout(done))
  assert.deepEqual(page.inBrowser(), {})
  // A later hand-over (the account now holds both) moves nothing again.
  page.account([first, second], async (id, learned) => { ticks.push([id, learned]); return true })
  assert.equal(ticks.length, 1)
})

test('a browser tick the account could not take stays in the browser for next time', async () => {
  const page = await openSong(second, { [first]: 1 })
  page.account([], async () => false)
  await new Promise(done => setTimeout(done))
  assert.deepEqual(page.inBrowser(), { [first]: 1 })
  const again = await page.reload()
  const ticks = []
  again.account([], async id => { ticks.push(id); return true })
  await new Promise(done => setTimeout(done))
  assert.deepEqual(ticks, [first])
  assert.deepEqual(again.inBrowser(), {})
})

test('a tick the account could not save is taken back', async () => {
  const page = await openSong(first)
  page.account([], async () => false)
  await page.button.onclick()
  assert.equal(page.button.textContent, 'Could not save. Try again')
  assert.equal(page.button.disabled, false)
  page.account([], async () => true)
  await page.button.onclick()
  assert.equal(page.button.textContent, 'Learned. Click to undo')
})
