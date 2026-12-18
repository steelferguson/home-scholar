import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { validateCheckpoint, checkpointParts, checkQuestions, factsQuestions, ladderItem, newResults, passageUrl } from '../src/lib/checkpoint.js'
import { hasSkill } from '../src/lib/mathgen/index.js'
import { validatePassage } from '../src/lib/reading.js'

// The Check-ups course: the placement check and the six-week checkpoints.
const root = new URL('../', import.meta.url)
const DIR = new URL('public/content/checkups/', root)
const files = readdirSync(DIR).filter(f => f.endsWith('.json')).sort()
const lessons = files.map(file => { const raw = readFileSync(new URL(file, DIR), 'utf8'); return { file, raw, content: JSON.parse(raw) } })
const seed = readFileSync(new URL('scripts/seed_checkups.sql', root), 'utf8')
const map = JSON.parse(readFileSync(new URL('public/content/skills/grade2.json', root), 'utf8'))
const mapIds = new Set(map.skills.map(s => s.id))
const byNumber = n => lessons.find(l => l.file === `lesson_${String(n).padStart(2, '0')}.json`).content
const skillsOf = (c, kind) => c.sections.filter(s => s.kind === kind).map(s => s.skill)

test('four check-ups, numbered with no gaps, all in the seed with their titles', () => {
  assert.deepEqual(files, ['lesson_01.json', 'lesson_02.json', 'lesson_03.json', 'lesson_04.json'])
  for (const { file, content } of lessons) {
    assert.ok(seed.includes(`'/content/checkups/${file}'`), `${file} missing from the seed`)
    assert.ok(seed.includes(`'${content.title}'`), `${content.title} title in the seed`)
  }
  assert.match(seed, /'checkpoint'/)
  assert.match(seed, /audience/)
  assert.match(seed, /'kids'/)
  assert.match(seed, /course_assignments/)
  assert.ok(!seed.includes('\u2014'))
})

for (const { file, raw, content } of lessons) {
  test(`${file} is a valid checkpoint`, () => {
    assert.deepEqual(validateCheckpoint(content), [])
    assert.ok(!raw.includes('\u2014'), 'no em dash')
    for (const s of content.sections) {
      if (s.kind === 'skill_ladder') {
        assert.ok(hasSkill(s.skill), `${s.skill} has a generator`)
        assert.ok(mapIds.has(s.skill), `${s.skill} is in the skill map`)
        assert.ok(ladderItem(s, newResults(1)).item, `${s.skill} builds an item`)
      }
      if (s.kind === 'facts') {
        assert.ok(mapIds.has(s.skill), `${s.skill} is in the skill map`)
        assert.equal(factsQuestions(s, newResults(1)).length, s.questions)
      }
      if (s.kind === 'reading_ladder') {
        for (const r of s.rungs) {
          const path = new URL(`public${passageUrl(s, r.lesson)}`, root)
          assert.ok(existsSync(path), `passage ${r.lesson} exists`)
          const passage = JSON.parse(readFileSync(path, 'utf8'))
          assert.equal(passage.type, 'reading_passage')
          assert.deepEqual(validatePassage(passage), [], `passage ${r.lesson} is valid`)
          assert.ok(checkQuestions(passage).length >= 4, `passage ${r.lesson} has graded questions`)
        }
      }
    }
    const kinds = new Set(content.sections.map(s => s.kind))
    for (const kind of ['facts', 'skill_ladder', 'reading_ladder', 'survey']) assert.ok(kinds.has(kind), `${file} has a ${kind} section`)
    const parts = checkpointParts(content)
    assert.ok(parts.every(p => p.minutes <= 13), 'parts of about ten minutes')
  })
}

test('the placement check covers what plan 7.9 asks for', () => {
  const c = byNumber(1)
  assert.equal(c.title, 'Getting Started Check-up')
  assert.deepEqual(skillsOf(c, 'facts'), ['facts.add.within10', 'facts.sub.within10', 'facts.add.within20', 'facts.sub.within20'])
  assert.deepEqual(skillsOf(c, 'skill_ladder'), ['pv.read', 'pv.compare', 'add2.no_regroup', 'add2.regroup', 'sub2.no_regroup', 'sub2.regroup',
    'alg.missing', 'wp.add_sub', 'time.read', 'money.count'])
  const reading = c.sections.find(s => s.kind === 'reading_ladder')
  assert.deepEqual(reading.rungs.map(r => r.lesson), [3, 18, 40])
  assert.equal(reading.start_rung, 'mid')
  const survey = c.sections.find(s => s.kind === 'survey')
  assert.ok(survey.questions.some(q => /read about/.test(q.prompt)))
})

test('later check-ups add what the semester has taught by then', () => {
  const week12 = byNumber(3), week18 = byNumber(4)
  for (const skill of ['wp.equal_groups']) assert.ok(skillsOf(week12, 'skill_ladder').includes(skill))
  for (const skill of ['facts.mult.2', 'facts.mult.5', 'facts.mult.10']) assert.ok(skillsOf(week12, 'facts').includes(skill))
  for (const skill of ['frac.name', 'data.graph', 'meas.length', 'geo.shapes']) assert.ok(skillsOf(week18, 'skill_ladder').includes(skill))
  assert.ok(!skillsOf(byNumber(2), 'skill_ladder').includes('wp.equal_groups'), 'week 6 does not check multiplication ideas yet')
})

test('later check-ups read late passages he is unlikely to have read yet, never the same one twice', () => {
  // At most five passages a week: by week 6 he is near passage 30, by week 12
  // near 60, by week 18 near 90 (the default day reads fewer: Reading
  // Detective takes three reading days a week for the first five weeks).
  // Each check-up reads ahead of that; week 18 reads from the top level
  // (91 to 120, past the 90-passage semester).
  const rungs = n => byNumber(n).sections.find(s => s.kind === 'reading_ladder').rungs
  // A placement there starts reading after the passages read by then (week
  // 18: after 80, so a low placement still reads the last of the semester band).
  for (const [n, after, startAfter] of [[2, 30, 30], [3, 60, 60], [4, 90, 80]]) {
    for (const r of rungs(n)) {
      assert.ok(r.lesson > after, `check-up ${n} passage ${r.lesson} is after ${after}`)
      assert.ok(r.start_lesson <= r.lesson && r.start_lesson > startAfter, `check-up ${n} starts reading at ${r.start_lesson}`)
    }
  }
  // The rungs get harder: each passage's Lexile estimate above the one below it.
  const lexile = n => JSON.parse(readFileSync(new URL(`public/content/reading-2/lesson_${String(n).padStart(2, '0')}.json`, root), 'utf8')).lexile_estimate
  for (const n of [1, 2, 3, 4]) {
    const levels = rungs(n).map(r => lexile(r.lesson))
    for (let i = 1; i < levels.length; i++) assert.ok(levels[i] > levels[i - 1], `check-up ${n}: rung ${i + 1} (${levels[i]}L) is harder than rung ${i} (${levels[i - 1]}L)`)
  }
  const all = [1, 2, 3, 4].flatMap(n => rungs(n).map(r => r.lesson))
  assert.equal(new Set(all).size, all.length, 'no passage in two check-ups')
})
