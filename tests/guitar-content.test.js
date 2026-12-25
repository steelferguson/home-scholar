import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { checkLesson, checkSongs, errorCount } from '../scripts/guitar/validate.mjs'

// Guitar: Chords, Songs and Theory. The course is the static site in
// public/guitar; each Home Scholar lesson shows one of its pages.
const site = new URL('../public/guitar/', import.meta.url)
const dir = new URL('../public/content/guitar/', import.meta.url)
const files = readdirSync(dir).sort()
const lessons = files.map(f => JSON.parse(readFileSync(new URL(f, dir), 'utf8')))
const seed = readFileSync(new URL('../scripts/seed_guitar.sql', import.meta.url), 'utf8')
const app = readFileSync(new URL('js/app.js', site), 'utf8')

test('every lesson is in the seed with its title, and the course counts them', () => {
  const rows = [...seed.matchAll(/\((\d+), '([^']+)', '\/content\/guitar\/(lesson_\d+\.json)'\)/g)]
  assert.deepEqual(rows.map(m => m[3]), files)
  rows.forEach((m, i) => {
    assert.equal(Number(m[1]), i + 1)
    assert.equal(m[2], lessons[i].title)
  })
  assert.ok(seed.includes(`${files.length}, 'adult'`))
})

test('every lesson shows a page the course has', () => {
  const pages = lessons.map(l => {
    assert.equal(l.type, 'visual')
    assert.equal(l.steps.length, 1)
    assert.equal(l.steps[0].widget, 'guitar-page')
    return l.steps[0].props.page
  })
  assert.equal(new Set(pages).size, pages.length)
  for (const page of pages) {
    const n = /^module-(\d+)$/.exec(page)
    if (n) assert.ok(existsSync(new URL(`lessons/m${n[1].padStart(2, '0')}.html`, site)), page)
    else assert.ok(app.includes(`id: '${page}'`), page)
  }
  assert.equal(pages.filter(p => p.startsWith('module-')).length, readdirSync(new URL('lessons/', site)).filter(f => /^m\d+\.html$/.test(f)).length)
})

test('the page a lesson shows drops its own menu inside the app', () => {
  assert.ok(app.includes("new URLSearchParams(location.search).has('embed')"))
  assert.match(readFileSync(new URL('css/site.css', site), 'utf8'), /\.embed \.topbar, \.embed \.nav \{ display: none; \}/)
})

test('the guitar-page widget is registered', () => {
  const registry = readFileSync(new URL('../src/components/visual/widgets/index.js', import.meta.url), 'utf8')
  assert.match(registry, /'guitar-page': GuitarPage,/)
  assert.ok(existsSync(new URL('../src/components/visual/widgets/GuitarPage.jsx', import.meta.url)))
})

test('every chord shape, tab, strumming pattern and song passes the course checks', () => {
  const log = console.log
  const lines = []
  console.log = line => lines.push(line)
  try {
    checkSongs(fileURLToPath(new URL('data/songs.json', site)), new Set())
    for (const f of readdirSync(new URL('lessons/', site))) checkLesson(fileURLToPath(new URL(`lessons/${f}`, site)))
  } finally { console.log = log }
  assert.deepEqual(lines.filter(l => l.startsWith('ERROR')), [])
  assert.equal(errorCount(), 0)
})

test('no lyrics field and no em dash in the song library', () => {
  const raw = readFileSync(new URL('data/songs.json', site), 'utf8')
  const songs = JSON.parse(raw)
  assert.equal(songs.length, 169)
  assert.ok(!raw.includes('\u2014'))
  for (const s of songs) assert.ok(!('lyrics' in s), s.id)
})
