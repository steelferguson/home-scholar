import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import {
  validateWordWork, playableActivities, findWordInSentence, possibleResults, abcSorted, normalizeWord, activityWords, EM_DASH,
} from '../src/lib/wordWork.js'

// Every Word Work lesson must pass the validator, plus checks on the batch:
// two lessons per week, spelling lists of the right size, seed SQL in step.
const DIR = new URL('../public/content/word-work-2/', import.meta.url)
const files = readdirSync(DIR).filter(f => f.endsWith('.json')).sort()
const lessons = files.map(file => {
  const raw = readFileSync(new URL(file, DIR), 'utf8')
  return { file, raw, content: JSON.parse(raw) }
})
const seed = readFileSync(new URL('../scripts/seed_word_work.sql', import.meta.url), 'utf8')

test('36 lessons, lesson_01 to lesson_36', () => {
  assert.deepEqual(files, Array.from({ length: 36 }, (_, i) => `lesson_${String(i + 1).padStart(2, '0')}.json`))
})

for (const { file, raw, content } of lessons) {
  test(`${file} is valid word work`, () => {
    assert.deepEqual(validateWordWork(content), [])
    assert.ok(!raw.includes(EM_DASH), 'no em dash')
    assert.equal(playableActivities(content).length, content.activities.length, 'every activity is playable')

    for (const activity of content.activities) {
      const words = activityWords(activity).map(normalizeWord)
      assert.equal(new Set(words).size, words.length, `${activity.kind} repeats a word: ${words.join(', ')}`)
      if (activity.kind === 'build') for (const w of activity.words) {
        assert.equal(w.tiles.join(''), w.word, `tiles spell ${w.word}`)
        for (const extra of w.extra || []) assert.ok(!w.tiles.includes(extra), `${w.word}: extra tile ${extra} is also a real tile`)
      }
      if (activity.kind === 'sort') {
        const bins = new Set(activity.bins.map(b => b.id))
        for (const item of activity.items) assert.ok(bins.has(item.bin), `${item.word} goes in a declared bin`)
        for (const bin of activity.bins) if (bin.hint) assert.ok(!activity.items.some(i => bin.hint.includes(i.word)), `bin hint "${bin.hint}" gives away a card`)
      }
      if (activity.kind === 'abc_order') for (const set of activity.sets) {
        assert.deepEqual(set.answer, abcSorted(set.words))
        for (let i = 1; i < set.answer.length; i++) assert.ok(set.answer[i - 1] < set.answer[i], `${set.answer} is in ABC order`)
        assert.notDeepEqual(set.words, set.answer, 'the words are not already in order on the page')
      }
      if (activity.kind === 'word_parts') for (const item of activity.items) {
        assert.ok(possibleResults(item.base, item.part).has(item.result), `${item.base} ${item.part} = ${item.result}`)
        assert.ok(item.result_choices.includes(item.result))
      }
      if (activity.kind === 'spell') for (const w of activity.words) {
        assert.ok(findWordInSentence(w.sentence, w.word), `the sentence for ${w.word} uses it`)
        assert.match(w.sentence, /^[A-Z].*[.!?]$/, `"${w.sentence}" is a full sentence`)
      }
      if (activity.kind === 'context') for (const item of activity.items) assert.ok(item.sentence.includes(item.word))
    }
  })
}

const byWeek = week => lessons.filter(l => l.content.week === week).map(l => l.content)

test('two lessons a week for 18 weeks: learn, then check', () => {
  for (let week = 1; week <= 18; week++) {
    const [learn, check] = byWeek(week)
    assert.equal(learn?.part, 'learn', `week ${week} lesson A`)
    assert.equal(check?.part, 'check', `week ${week} lesson B`)
    assert.equal(learn.pattern, check.pattern)
    // A teaches the pattern before spelling: spelling comes last.
    const kindsA = learn.activities.map(a => a.kind)
    assert.equal(kindsA.at(-1), 'spell')
    assert.ok(kindsA.length >= 3, `week ${week} lesson A has practice before spelling`)
    const spellA = learn.activities.at(-1)
    assert.equal(spellA.count, 6, 'lesson A spells 6 words')
    // B: spelling first, ten words (the 8 pattern words + 2 high-frequency words), then vocabulary.
    assert.equal(check.activities[0].kind, 'spell')
    const listB = check.activities[0].words
    assert.equal(listB.length, 10)
    assert.equal(listB.filter(w => w.skill === 'spell.hfw').length, 2)
    assert.deepEqual(listB.filter(w => w.skill !== 'spell.hfw').map(w => w.word), spellA.words.map(w => w.word), 'lesson B checks the words lesson A practiced')
    assert.ok(check.activities.slice(1).some(a => ['context', 'abc_order', 'match'].includes(a.kind)), `week ${week} lesson B has vocabulary`)
  }
})

test('no spelling word repeats across the semester', () => {
  const all = lessons.filter(l => l.content.part === 'check').flatMap(l => l.content.activities[0].words.map(w => w.word))
  const dupes = all.filter((w, i) => all.indexOf(w) !== i)
  assert.deepEqual(dupes, [])
  assert.equal(all.length, 180)
})

test('seed SQL points at every lesson, as word_work lessons with matching titles', () => {
  const urls = [...seed.matchAll(/'\/content\/word-work-2\/(lesson_\d+\.json)'/g)].map(m => m[1])
  assert.deepEqual(urls.sort(), files)
  assert.match(seed, /'word_work'/)
  assert.match(seed, /'word-work-2', 'Word Work'/)
  assert.match(seed, /'spelling-2'/)
  assert.match(seed, /'kids'/)
  assert.doesNotMatch(seed, /lessons_lesson_type_check/, 'the lesson type check lives in setup_lesson_types.sql')
  for (const { file, content } of lessons) {
    const n = Number(file.match(/\d+/)[0])
    assert.ok(seed.includes(`(${n}, '${content.title.replace(/'/g, "''")}', '/content/word-work-2/${file}')`), `seed row for ${file}`)
  }
  assert.ok(!seed.includes(EM_DASH))
})
