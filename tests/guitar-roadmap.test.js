import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkSongs, errorCount } from '../scripts/guitar/validate.mjs'

// The roadmap on a song page: the whole song in order, each step naming the
// section whose bars are played (scripts/guitar/AUTHORING.md).
const site = new URL('../public/guitar/', import.meta.url)
const songs = JSON.parse(readFileSync(new URL('data/songs.json', site), 'utf8'))
const app = readFileSync(new URL('js/app.js', site), 'utf8')

test('every song has a roadmap that plays each of its sections', () => {
  for (const s of songs) {
    assert.ok(Array.isArray(s.roadmap) && s.roadmap.length >= 3, s.id)
    assert.equal(typeof s.roadmapSure, 'boolean', s.id)
    const names = s.sections.map(sec => sec.name)
    for (const st of s.roadmap) assert.ok(st.play === '' ? st.note : names.includes(st.play), `${s.id}: ${st.part}`)
    for (const n of names) assert.ok(s.roadmap.some(st => st.play === n), `${s.id}: ${n} is played`)
  }
})

test('no roadmap note quotes anything', () => {
  for (const s of songs) for (const st of s.roadmap) assert.doesNotMatch(st.note || '', /["“”‘’]/, s.id)
})

test('the checker refuses a bad roadmap', () => {
  const dir = mkdtempSync(join(tmpdir(), 'guitar-roadmap-'))
  const log = console.log
  try {
    console.log = () => {}
    const errorsFor = roadmap => {
      const file = join(dir, 'songs.json'), before = errorCount()
      writeFileSync(file, JSON.stringify([{ ...songs[0], roadmap, roadmapSure: true }]))
      checkSongs(file, new Set())
      return errorCount() - before
    }
    const good = songs[0].roadmap
    assert.equal(errorsFor(good), 0)
    assert.ok(errorsFor(good.slice(0, 2)) > 0, 'too short')
    assert.ok(errorsFor(good.map((st, i) => (i ? st : { ...st, play: 'No such section' }))) > 0, 'unknown section')
    assert.ok(errorsFor(good.map((st, i) => (i ? st : { ...st, note: 'He sings "a line"' }))) > 0, 'quotation marks')
    assert.ok(errorsFor(good.map((st, i) => (i ? st : { part: st.part, play: '' }))) > 0, 'nothing to play and no note')
  } finally { console.log = log; rmSync(dir, { recursive: true }) }
})

test('the song page shows the roadmap and says when it is unsure', () => {
  assert.ok(app.includes('<ol class="roadmap">'))
  assert.ok(app.includes("s.roadmapSure ? ''"))
  assert.ok(songs.some(s => !s.roadmapSure) && songs.some(s => s.roadmapSure))
})
