import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { goalSupported, isGated, validateWidget } from '../src/components/visual/widgets/kids/goals.js'
import { LESSONS, COURSE } from '../scripts/jiu_jitsu/plan.mjs'
import { buildCourse } from '../scripts/jiu_jitsu/build.mjs'

// Jiu Jitsu: White Belt. Every lesson is built by scripts/jiu_jitsu/build.mjs
// from the move files, so the checks here cover both: every pose must be
// reachable and above the mat, every lesson a child can finish, and the
// built files must match their sources.
const dir = new URL('../public/content/jiu-jitsu/', import.meta.url)
const moveDir = new URL('../scripts/jiu_jitsu/moves/', import.meta.url)
const files = readdirSync(dir).filter(f => f.endsWith('.json')).sort()
const lessons = files.map(file => ({ file, raw: readFileSync(new URL(file, dir), 'utf8') })).map(l => ({ ...l, json: JSON.parse(l.raw) }))
const moves = readdirSync(moveDir).filter(f => f.endsWith('.json')).map(f => ({ file: f, raw: readFileSync(new URL(f, moveDir), 'utf8') })).map(m => ({ ...m, json: JSON.parse(m.raw) }))
const seed = readFileSync(new URL('../scripts/seed_jiu_jitsu.sql', import.meta.url), 'utf8')
const EM_DASH = '\u2014'
const words = s => s.trim().split(/\s+/).length

test('one lesson file per planned lesson, each listed in the seed with its title', () => {
  assert.equal(files.length, LESSONS.length)
  files.forEach((f, i) => assert.equal(f, `lesson_${String(i + 1).padStart(2, '0')}.json`))
  const rows = [...seed.matchAll(/\((\d+), '((?:[^']|'')+)', '\/content\/jiu-jitsu\/(lesson_\d+\.json)'\)/g)]
  assert.deepEqual(rows.map(m => m[3]), files)
  rows.forEach((m, i) => {
    assert.equal(m[2].replace(/''/g, "'"), lessons[i].json.title)
    assert.equal(lessons[i].json.title, LESSONS[i].title)
  })
  assert.ok(seed.includes(`('${COURSE.slug}', '${COURSE.title}'`))
  assert.ok(seed.includes(`${files.length}, 'kids'`))
  assert.match(seed, /p\.id = nullif\(current_setting\('scholar\.sport_profile', true\)/)
})

test('every planned move has a file, and every move file is used', () => {
  const planned = new Set(LESSONS.flatMap(l => [...(l.moves || []), ...(l.cards || [])]))
  const have = new Set(moves.map(m => m.json.id))
  assert.deepEqual([...planned].filter(id => !have.has(id)), [])
  assert.deepEqual([...have].filter(id => !planned.has(id)), [])
  for (const { file, json } of moves) assert.equal(file, `${json.id}.json`)
})

test('every move file is complete and written for a young reader', () => {
  for (const { file, raw, json: move } of moves) {
    assert.ok(!raw.includes(EM_DASH), `${file} has an em dash`)
    assert.ok(move.title && move.when, `${file} needs title and when`)
    assert.ok(move.steps.length >= 1 && move.steps.length <= 6, `${file} has ${move.steps.length} steps`)
    assert.deepEqual(validateWidget('grapple-move', { steps: move.steps }), [], file)
    for (const [i, step] of move.steps.entries()) {
      assert.ok(step.figures.blue, `${file} step ${i + 1} needs the learner`)
      assert.ok(step.title && step.cue, `${file} step ${i + 1} needs a title and a cue`)
      assert.ok(words(step.cue) <= 34, `${file} step ${i + 1} cue is ${words(step.cue)} words`)
      assert.ok((step.marks || []).length >= 1 && step.marks.length <= 4, `${file} step ${i + 1} needs 1 to 4 marks`)
    }
    assert.ok(move.mistakes?.length >= 2 && move.mistakes.every(m => m.wrong && m.fix), `${file} mistakes`)
    assert.ok(move.cues?.length >= 2, `${file} cues`)
    assert.equal(move.quiz?.length, 2, `${file} needs two questions`)
    for (const q of move.quiz) {
      assert.ok(q.question && q.explain && q.choices.length === 3, `${file} quiz shape`)
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 3, `${file} quiz answer`)
      assert.equal(new Set(q.choices).size, 3, `${file} quiz choices repeat`)
    }
    assert.ok(move.card?.q && move.card.a.length >= 1 && move.card.a.length <= 5 && move.steps[move.card.step], `${file} card`)
    assert.ok(move.practice, `${file} practice`)
    for (const url of [...(move.sources || []), ...(move.video ? [move.video.url] : [])]) assert.match(url, /^https:\/\//, `${file} source ${url}`)
  }
})

test('every lesson is a kid visual lesson a child can finish', () => {
  for (const { file, raw, json: lesson } of lessons) {
    assert.ok(!raw.includes(EM_DASH), `${file} has an em dash`)
    assert.equal(lesson.type, 'visual', file)
    assert.equal(lesson.theme, 'kid', file)
    assert.equal(lesson.steps[0].type, 'text', `${file} should open with words`)
    assert.ok(lesson.steps.length >= 3 && lesson.steps.length <= 26, `${file} has ${lesson.steps.length} steps`)
    assert.ok(lesson.steps.some(s => s.type === 'widget'), `${file} needs a picture`)
    for (const [i, step] of lesson.steps.entries()) {
      const where = `${file} step ${i + 1}`
      assert.ok(['text', 'quiz', 'widget'].includes(step.type), `${where}: ${step.type}`)
      if (step.type === 'quiz') assert.ok(isGated(step), `${where}: quiz cannot be answered`)
      if (step.type !== 'widget') continue
      assert.ok(['grapple-move', 'grapple-cards', 'grapple-quiz', 'real-look'].includes(step.widget), where)
      assert.deepEqual(validateWidget(step.widget, step.props), [], where)
      if (step.goal) assert.ok(goalSupported(step.widget, step.goal) && step.goal.hint, `${where}: goal`)
      if (step.widget === 'grapple-move' && step.props.steps.length > 1) assert.equal(step.goal?.type, 'seen-all', where)
    }
  }
})

test('the lesson files and the seed are exactly what the build writes (run node scripts/jiu_jitsu/build.mjs)', () => {
  const built = buildCourse()
  assert.deepEqual(Object.keys(built.files), files)
  for (const { file, raw } of lessons) assert.ok(built.files[file] === raw, `${file} is stale`)
  assert.ok(built.sql === seed, 'scripts/seed_jiu_jitsu.sql is stale')
})

test('real photos and videos: files exist, every one is credited, nothing holds Next', () => {
  const media = JSON.parse(readFileSync(new URL('../scripts/jiu_jitsu/media.json', import.meta.url), 'utf8'))
  const credits = readFileSync(new URL('../scripts/jiu_jitsu/MEDIA.md', import.meta.url), 'utf8')
  const ids = new Set(moves.map(m => m.json.id))
  for (const [id, entry] of Object.entries(media)) {
    assert.ok(ids.has(id), `media.json names an unknown move ${id}`)
    assert.deepEqual(validateWidget('real-look', { photos: entry.photos?.length ? entry.photos : undefined, video: entry.video }), [], id)
    for (const photo of entry.photos || []) {
      assert.ok(existsSync(new URL(`../public${photo.src}`, import.meta.url)), `${photo.src} is missing`)
      assert.ok(credits.includes(photo.src.split('/').pop()), `${photo.src} is not listed in MEDIA.md`)
      // Only licenses that allow this use: never non-commercial or no-derivatives.
      assert.match(photo.credit, /Public domain|CC BY(-SA)? \d/, `${photo.src} license`)
      assert.doesNotMatch(photo.credit, /NC|ND/, `${photo.src} license`)
      assert.ok(!photo.caption.includes(EM_DASH) && !photo.credit.includes(EM_DASH))
    }
    if (entry.video) assert.ok(credits.includes(entry.video.id), `video ${entry.video.id} is not listed in MEDIA.md`)
  }
  for (const { file, json: lesson } of lessons) for (const step of lesson.steps) if (step.widget === 'real-look') assert.equal(isGated(step), false, file)
})

test('nothing can hold Next forever', () => {
  for (const { file, json: lesson } of lessons) for (const [i, step] of lesson.steps.entries()) {
    if (step.widget === 'grapple-move' && step.props.steps.length === 1) assert.equal(step.goal, undefined, `${file} step ${i + 1}: one picture cannot be gated`)
    if (step.widget === 'grapple-cards') assert.ok(step.props.cards.length >= 2, `${file} step ${i + 1}`)
  }
})
