import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { markGlossary, glossaryWordsIn, tappableTexts, glossaryProblems, syllables, isKnown, findHardWords } from '../src/lib/hardWords.js'
import { respell } from '../src/lib/respell.js'

const CONTENT = new URL('../public/content/', import.meta.url)
const read = path => JSON.parse(readFileSync(new URL(path, CONTENT), 'utf8'))
const files = course => readdirSync(new URL(`${course}/`, CONTENT)).filter(f => f.endsWith('.json'))

test('markGlossary marks the first use in a step, body text before headings', () => {
  const t = value => ({ type: 'text', value })
  const el = (tagName, ...children) => ({ type: 'element', tagName, children })
  const tree = { type: 'root', children: [
    el('h2', t('Matter and force')),
    el('p', t('All of it is '), el('strong', t('matter')), t('. Matter is all around.')),
    el('p', el('a', t('matter')), el('code', t('force'))),
  ] }
  markGlossary({ glossary: { matter: 'stuff', force: 'a push or a pull' } })(tree)
  const [heading, body, last] = tree.children
  assert.deepEqual(heading.children.map(c => c.tagName || c.value), ['Matter', ' and ', 'hear-word'], 'only the word the body never uses')
  assert.deepEqual(body.children[1].children, [{ type: 'element', tagName: 'hear-word', properties: { word: 'matter' }, children: [t('matter')] }])
  assert.equal(JSON.stringify(body).match(/hear-word/g).length, 1, 'the second use is plain')
  assert.ok(!JSON.stringify(last).includes('hear-word'), 'links and code are left alone')
  const plain = { type: 'root', children: [t('matter')] }
  markGlossary({ glossary: null })(plain)
  assert.deepEqual(plain.children, [t('matter')])
})

test('tappable text: step text, questions and reading widgets, not choices', () => {
  const lesson = { glossary: { solid: 'x' }, steps: [
    { type: 'text', md: '## Solid\n\nA **solid** thing.' },
    { type: 'quiz', question: 'Which is rigid?', choices: ['liquid'] },
    { type: 'widget', widget: 'proof-finder', md: 'Read.', props: { sentences: ['Fox kits hide.'] } },
  ] }
  assert.deepEqual(tappableTexts(lesson), ['Solid A solid thing.', 'Which is rigid?', 'Read.', 'Fox kits hide.'])
  assert.deepEqual(glossaryWordsIn('Rigid or solid? Solid.', { solid: 'x', rigid: 'y' }), ['rigid', 'solid'])
  assert.deepEqual(glossaryProblems(lesson), [])
  const bad = { ...lesson, glossary: { liquid: 'wet', solid: 'word '.repeat(20), rigid: ' ' } }
  assert.equal(glossaryProblems(bad).length, 3)
})

test('syllables and word forms', () => {
  for (const [word, n] of [['cat', 1], ['cake', 1], ['jumped', 1], ['melted', 2], ['little', 2], ['matter', 2], ['properties', 3], ['government', 3], ['thermometer', 4], ['community', 4]])
    assert.equal(syllables(word), n, word)
  const known = new Set(['carry', 'hop', 'bake', 'fox', 'happy'])
  for (const word of ['carried', 'hopping', 'baked', 'foxes', 'happily', 'happiest']) assert.ok(isKnown(word, known), word)
  assert.ok(!isKnown('canyon', known))
})

test('findHardWords skips easy words, names and words with an entry', () => {
  const lesson = { glossary: { canyon: 'x' }, steps: [{ type: 'text', md: 'We saw Rosalinda by the canyons. Erosion made it. That is erosion, a slow thing.' }] }
  assert.deepEqual(findHardWords(lesson, new Set(['we', 'saw', 'by', 'the', 'made', 'it', 'that', 'is', 'a', 'slow', 'thing'])), [{ word: 'erosion', count: 2, syllables: 3 }])
})

test('every glossary word is in its lesson, has a short meaning, and can be shown in parts', () => {
  const problems = []
  for (const course of readdirSync(CONTENT).filter(c => !c.includes('.'))) for (const file of files(course)) {
    const lesson = read(`${course}/${file}`)
    if (!lesson.glossary) continue
    for (const p of glossaryProblems(lesson)) problems.push(`${course}/${file}: ${p}`)
    for (const word of Object.keys(lesson.glossary)) {
      const help = respell(word)
      if (!help) problems.push(`${course}/${file}: "${word}" needs a line in src/lib/respell.js`)
      else if (help.parts.join('') !== word.replace(/ /g, '') || !help.say) problems.push(`${word}: the parts do not spell the word`)
    }
  }
  assert.deepEqual(problems, [])
})

test('science, social studies and reading lessons all have tappable words, 8 at most', () => {
  for (const course of ['science-2', 'social-2', 'reading-skills']) for (const file of files(course)) {
    const n = Object.keys(read(`${course}/${file}`).glossary || {}).length
    assert.ok(n >= 2 && n <= 8, `${course}/${file} has ${n}`)
  }
})

// He works these out from the text in the lesson, so a tap must not tell him.
test('Word Clues does not give away the words it teaches', () => {
  const words = Object.keys(read('reading-skills/lesson_12.json').glossary)
  for (const word of ['timid', 'cautious', 'drenched', 'steep', 'burrow', 'kits']) assert.ok(!words.includes(word), word)
})
