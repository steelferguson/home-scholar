import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { validateGrammarQuestion, fixIndexes, tokenize, fixedSentence, fillBlank, GRAMMAR_SKILLS, GRAMMAR_TYPES, EM_DASH } from '../src/lib/grammar.js'

// Every grammar round must validate, mix the new question types with
// word-order, and be in the seed SQL. Rounds 1 to 18 are one per week
// (seed_grammar_writing.sql); 19 to 36 are a second pass at rising difficulty
// with mixed editing rounds (seed_grammar_writing_2.sql).
const DIR = new URL('../public/content/grammar-2/', import.meta.url)
const files = readdirSync(DIR).filter(f => f.endsWith('.json')).sort()
const lessons = files.map(file => { const raw = readFileSync(new URL(file, DIR), 'utf8'); return { file, raw, content: JSON.parse(raw) } })
const seed1 = readFileSync(new URL('../scripts/seed_grammar_writing.sql', import.meta.url), 'utf8')
const seed2 = readFileSync(new URL('../scripts/seed_grammar_writing_2.sql', import.meta.url), 'utf8')
const seed = `${seed1}\n${seed2}`
const all = lessons.flatMap(l => l.content.questions)

test('36 rounds, lesson_01 to lesson_36', () => {
  assert.deepEqual(files, Array.from({ length: 36 }, (_, i) => `lesson_${String(i + 1).padStart(2, '0')}.json`))
})

for (const { file, raw, content } of lessons) {
  test(`${file}: shape, coin and arcade fields, every question valid`, () => {
    assert.equal(content.type, 'quiz_game'); assert.equal(content.schema_version, 1); assert.equal(content.lang, 'en')
    for (const field of ['coin_per_correct', 'arcade_cost', 'arcade_seconds']) assert.ok(Number.isInteger(content[field]) && content[field] > 0, field)
    assert.ok(typeof content.title === 'string' && content.title && content.icon)
    assert.ok(Array.isArray(content.words) && content.words.length >= 4 && content.words.every(w => typeof w.es === 'string' && w.es))
    assert.ok(content.questions.length >= 10 && content.questions.length <= 12, `${content.questions.length} questions`)
    assert.ok(!raw.includes(EM_DASH), 'no em dash')
    content.questions.forEach((q, i) => {
      assert.deepEqual(validateGrammarQuestion(q), [], `question ${i + 1}: ${JSON.stringify(q)}`)
      assert.ok(GRAMMAR_SKILLS.includes(q.skill), `question ${i + 1}: unknown skill ${q.skill}`)
      assert.ok(!('audio_url' in q), 'grammar is read, not heard')
    })
    const types = new Set(content.questions.map(q => q.type))
    assert.ok(types.has('word-order'), 'has a build-the-sentence question')
    assert.ok([...types].filter(t => GRAMMAR_TYPES.includes(t)).length >= 2, 'mixes at least two new types')
    assert.equal(new Set(content.questions.map(q => JSON.stringify(q))).size, content.questions.length, 'no repeated question')
  })
}

test('exactly one right answer: fix-sentence targets exist once, choices are distinct, the fix differs from the mistake', () => {
  for (const q of all.filter(q => q.type === 'fix-sentence')) {
    const tokens = tokenize(q.sentence)
    fixIndexes(q).forEach((at, n) => {
      assert.ok(at >= 0 && tokens[at] === q.fixes[n].word, `${q.sentence}: ${q.fixes[n].word}`)
      assert.equal(q.fixes[n].choices.filter(c => c === q.fixes[n].fix).length, 1)
    })
    assert.notEqual(fixedSentence(q), q.sentence)
  }
  for (const q of all.filter(q => q.type === 'choose-word')) {
    const filled = q.choices.map((_, i) => fillBlank(q, i))
    assert.equal(new Set(filled).size, q.choices.length, q.sentence)
  }
})

test('sort items belong to declared bins, and every bin gets a word', () => {
  for (const q of all.filter(q => q.type === 'sort-words')) {
    for (const item of q.items) assert.ok(q.bins.includes(item.bin), `${item.word} -> ${item.bin}`)
    for (const bin of q.bins) assert.ok(q.items.some(i => i.bin === bin), bin)
  }
})

test('word-order tiles give one sentence: no two tiles are the same word', () => {
  for (const q of all.filter(q => q.type === 'word-order')) {
    assert.ok(!q.prompt_en || !q.prompt_en.includes(q.words.join(' ')), 'the hint must not give the sentence away')
    const lower = q.words.map(w => w.replace(/[.!?,]$/, ''))
    const repeats = lower.filter((w, i) => lower.indexOf(w) !== i && w !== 'a')
    assert.deepEqual(repeats, [], q.words.join(' '))
  }
})

test('answers move around: the right choice is not always first', () => {
  const choose = all.filter(q => q.type === 'choose-word')
  const first = choose.filter(q => q.answer === 0).length
  assert.ok(first < choose.length * 0.7 && first > choose.length * 0.2, `${first} of ${choose.length} answers are first`)
})

test('each new question type is used across the course', () => {
  for (const type of GRAMMAR_TYPES) assert.ok(all.filter(q => q.type === type).length >= 18, type)
})

// The sentence a question is about, normalized, for the no-reuse check.
const sentenceOf = q => {
  const text = q.type === 'sort-words' ? null : q.type === 'word-order' ? q.words.join(' ') : q.type === 'choose-word' ? (q.sentence === '___' ? q.choices[q.answer] : q.sentence) : q.type === 'fix-sentence' ? fixedSentence(q) : q.text
  return text && text.toLowerCase().replace(/[^a-z' ]/g, '').replace(/ +/g, ' ').trim()
}
const firstPass = lessons.slice(0, 18).flatMap(l => l.content.questions)
const secondPass = lessons.slice(18)

test('rounds 19 to 36 use new sentences, not ones from rounds 1 to 18', () => {
  const old = new Set(firstPass.map(sentenceOf).filter(Boolean))
  const oldSorts = new Set(firstPass.filter(q => q.type === 'sort-words').map(q => JSON.stringify(q.items)))
  for (const { file, content } of secondPass) {
    for (const q of content.questions) {
      const s = sentenceOf(q)
      if (s) assert.ok(!old.has(s), `${file}: "${s}" is already in rounds 1 to 18`)
      if (q.type === 'sort-words') assert.ok(!oldSorts.has(JSON.stringify(q.items)), `${file}: a sort from rounds 1 to 18`)
    }
  }
  const all2 = secondPass.flatMap(l => l.content.questions).map(sentenceOf).filter(Boolean)
  assert.equal(new Set(all2).size, all2.length, 'no sentence twice in rounds 19 to 36')
})

test('every gram.* skill gets at least two more practice rounds (19 to 36) with 2+ questions each', () => {
  for (const skill of GRAMMAR_SKILLS) {
    const rounds = secondPass.filter(l => l.content.questions.filter(q => q.skill === skill).length >= 2).map(l => l.file)
    assert.ok(rounds.length >= 2, `${skill}: ${rounds.join(', ')}`)
  }
})

test('editing rounds: sentences with two or three mistakes to fix, and a mixed Editor\'s Challenge', () => {
  const multi = secondPass.flatMap(l => l.content.questions).filter(q => q.type === 'fix-sentence' && q.fixes.length >= 2)
  assert.ok(multi.length >= 15, `${multi.length} multi-fix questions`)
  assert.ok(multi.some(q => q.fixes.length === 3), 'some sentences need three fixes')
  const last = lessons[35].content.questions
  assert.ok(last.filter(q => q.type === 'fix-sentence').length >= 8, 'the challenge is mostly fixing')
  assert.ok(new Set(last.map(q => q.skill)).size >= 8, 'the challenge mixes skills')
})

test('seed SQL points at every round, as quiz_game lessons in grammar-2', () => {
  const urls = [...seed.matchAll(/'\/content\/grammar-2\/(lesson_\d+\.json)'/g)].map(m => m[1])
  assert.deepEqual(urls.sort(), files)
  assert.match(seed, /'quiz_game'/); assert.match(seed, /'grammar-2', 'Grammar'/)
  for (const { content } of lessons) assert.ok(seed.includes(`'${content.title.replace(/'/g, "''")}'`), content.title)
  assert.ok(!seed.includes(EM_DASH))
})
