import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

// "Bar by bar" on a song page: each section drawn as tab from the song's chord
// shapes and strumming pattern (songTab in public/guitar/js/render.js).
const site = new URL('../public/guitar/', import.meta.url)
const songs = JSON.parse(readFileSync(new URL('data/songs.json', site), 'utf8'))
const window = {}
window.window = window
const page = vm.createContext(window)
for (const f of ['theory', 'chords', 'render']) vm.runInContext(readFileSync(new URL(`js/${f}.js`, site), 'utf8'), page)
const { songTab } = window.Render
const song = (strum, prog, more) => ({ time: '4/4', tuning: 'standard', strum: [{ name: 'Main', pattern: strum }], ...more, sections: [{ name: 'Verse', prog }] })
const tab = s => songTab(s, s.sections[0])

test('a bar shows the chord shape on each strum, over the count and the strum direction', () => {
  assert.equal(tab(song('D . D U . U D U', '| G | C |')).text, [
    '  G                C',
    'e|-3---3-3---3-3-3|-0---0-0---0-0-0|',
    'B|-0---0-0---0-0-0|-1---1-1---1-1-1|',
    'G|-0---0-0---0-0-0|-0---0-0---0-0-0|',
    'D|-0---0-------0--|-2---2-------2--|',
    'A|-2---2-------2--|-3---3-------3--|',
    'E|-3---3-------3--|----------------|',
    '   1 & 2 & 3 & 4 &  1 & 2 & 3 & 4 &',
    '   ↓   ↓ ↑   ↑ ↓ ↑  ↓   ↓ ↑   ↑ ↓ ↑',
  ].join('\n'))
})

test('two chords share a bar half and half, and a chord that starts on a rest still gets a strum', () => {
  const lines = tab(song('D . . . D . . .', '| A5 G5 | F#5 F5 E5 |')).text.split('\n')
  assert.equal(lines[0], '  A5      G5       F#5     F5  E5')
  // A second chord the pattern already strums keeps the pattern as written.
  assert.equal(tab(song('D . D U . U D U', '| G C |')).text.split('\n')[8], '   ↓   ↓ ↑   ↑ ↓ ↑')
  assert.equal(lines[6], 'E|---------3------|-2-------1---0--|')
  assert.equal(lines[8], '   ↓       ↓        ↓       ↓   ↓')
  assert.equal(tab(song('D . . . D . . .', '| A5 G5 | F#5 F5 E5 |')).guessed, true)
})

test('a muted hit, a bass note, a repeat sign and a bar with no chord', () => {
  const lines = tab(song('B . x . D . U .', '| Am | % | N.C. |')).text.split('\n')
  assert.equal(lines[5], 'A|-0---x---0------|-0---x---0------|----------------|')
  assert.equal(lines[1], 'e|-----x---0---0--|-----x---0---0--|----------------|')
  assert.equal(lines[8], '   B   x   ↓   ↑    B   x   ↓   ↑')
})

test('a line played several times in a row is drawn once, and x2 is reported', () => {
  const t = tab(song('D . D . D . D .', '| G | C | G | D | G | C | G | D | x2'))
  assert.match(t.text, /^ {2}Play this line 2 times\n/)
  assert.equal(t.text.split('\n\n').length, 1)
  assert.equal(t.repeat, 2)
})

test('frets above 9 widen the columns, and a section uses the pattern named after it', () => {
  const s = song('D . D .', '| Bm |', { shapes: { Bm: 'x-x-9-11-12-10' }, strum: [{ name: 'Chorus', pattern: 'D D D D' }, { name: 'Verse', pattern: 'D . D .' }] })
  const lines = tab(s).text.split('\n')
  assert.equal(lines[1], 'e|-10----10---|')
  assert.equal(lines[4], 'D|-9-----9----|')
})

test('chord names never run together, and a waltz bar changes on beat 3', () => {
  const t = tab(song('D . D U . U D U', '| D D6 Dmaj7 | D D6 Dmaj7 |'))
  assert.deepEqual(t.text.split('\n')[0].trim().split(/\s+/), ['D', 'D6', 'Dmaj7', 'D', 'D6', 'Dmaj7'])
  const waltz = tab(song('D . D U D U', '| C Em |', { time: '3/4' }))
  assert.equal(waltz.text.split('\n')[0], '  C       Em')
  assert.equal(waltz.text.split('\n')[6], 'E|---------0--|')
  assert.equal(waltz.guessed, true)
  assert.equal(tab(song('D . D .', '| % | G % |')).text.split('\n')[0].trim(), 'N.C.     G')
})

test('every section of every song draws, with a shape for every chord and even staves', () => {
  for (const s of songs) for (const sec of s.sections) {
    const t = songTab(s, sec)
    const all = []
    sec.prog.replace(/\s+x\d+\s*$/, '').split('|').map(b => b.trim()).filter(Boolean).forEach(b => all.push(b === '%' ? all[all.length - 1] : b.split(/\s+/)))
    assert.deepEqual([...t.missing], [], `${s.id} ${sec.name}`)
    for (const row of t.text.split('\n\n')) {
      const staff = row.split('\n').filter(l => /^[eBGDAE]\|/.test(l))
      assert.equal(staff.length, 6, `${s.id} ${sec.name}`)
      const inRow = staff[0].split('|').length - 2, times = +(/Play this line (\d+) times/.exec(row) || [0, 1])[1]
      assert.deepEqual(row.split('\n').find(l => !/Play this line/.test(l)).trim().split(/\s+/), all.slice(0, inRow).flat(), `${s.id} ${sec.name} chord names`)
      all.splice(0, inRow * times)
      assert.equal(new Set(staff.map(l => l.length)).size, 1, `${s.id} ${sec.name}`)
      assert.ok(/\d/.test(row.replace(/^.*\n/, '')) || /N\.C\./.test(row), `${s.id} ${sec.name} has notes`)
    }
  }
})
