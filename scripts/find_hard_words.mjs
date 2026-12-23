// Lists the words in each kid lesson that are probably hard for a second
// grader and have no glossary entry, so an author can add one (a top-level
// "glossary" map in the lesson JSON, see docs/KID_WIDGETS.md).
//   node scripts/find_hard_words.mjs                 every course with running text
//   node scripts/find_hard_words.mjs science-2       one or more courses
//   node scripts/find_hard_words.mjs --min 2 math-ideas   only words of 2+ syllables
// It also reports glossary problems and glossary words with no entry in
// src/lib/respell.js (what he sees when no sound comes out). A listed word is
// a suggestion, not an error: names and easy long words will show up.
import { readFileSync, readdirSync } from 'node:fs'
import { findHardWords, glossaryProblems, tappableTexts } from '../src/lib/hardWords.js'
import { respell } from '../src/lib/respell.js'

const args = process.argv.slice(2)
const at = args.indexOf('--min')
const min = at >= 0 ? Number(args.splice(at, 2)[1]) || 1 : 1
const content = new URL('../public/content/', import.meta.url)
const COURSES = ['science-2', 'social-2', 'reading-skills', 'grammar-ideas', 'math-ideas', 'money-smart', 'reading-2']
const easy = JSON.parse(readFileSync(new URL('./data/common_words.json', import.meta.url), 'utf8'))
const known = new Set([...easy.base, ...easy.from_lessons])

for (const course of args.length ? args : COURSES) {
  const files = readdirSync(new URL(`${course}/`, content)).filter(f => f.endsWith('.json')).sort()
  for (const file of files) {
    const lesson = JSON.parse(readFileSync(new URL(`${course}/${file}`, content), 'utf8'))
    if (!tappableTexts(lesson).length) continue
    const hard = findHardWords(lesson, known).filter(w => w.syllables >= min)
    const entries = Object.keys(lesson.glossary || {})
    console.log(`${course}/${file} (${entries.length} in glossary): ${hard.map(w => (w.count > 1 ? `${w.word} x${w.count}` : w.word)).join(', ') || 'nothing to add'}`)
    for (const problem of glossaryProblems(lesson)) console.log(`  PROBLEM: ${problem}`)
    const silent = entries.filter(w => !respell(w))
    if (silent.length) console.log(`  no respelling: ${silent.join(', ')}`)
  }
}
