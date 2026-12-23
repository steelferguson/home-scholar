// Rebuilds scripts/data/common_words.json, the words a second grader is
// expected to read without help (used by find_hard_words.mjs). It joins:
//   1. the hand-picked list already in the file under "base"
//   2. every word taught in Sight Words and spelled in Word Work
//   3. short words (one or two syllables) used in 6 or more Reading passages
//      without a glossary entry in any lesson
// Forms such as "hopping" or "carried" are matched from "hop" and "carry", so
// they are not listed. Usage: node scripts/build_common_words.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { isKnown, syllables } from '../src/lib/hardWords.js'

const file = new URL('./data/common_words.json', import.meta.url)
const content = new URL('../public/content/', import.meta.url)
const lessons = course => readdirSync(new URL(`${course}/`, content)).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(new URL(`${course}/${f}`, content), 'utf8')))
const tokens = text => (String(text || '').match(/[A-Za-z]+/g) || []).map(w => w.toLowerCase())

const base = [...new Set(JSON.parse(readFileSync(file, 'utf8')).base)].sort()
const known = new Set(base)
const extra = new Set()
const add = word => { if (!isKnown(word, known)) extra.add(word) }

// Any "word", "words" or "answer" field in the two word courses.
const taught = value => {
  if (Array.isArray(value)) { value.forEach(taught); return }
  if (!value || typeof value !== 'object') return
  for (const [key, v] of Object.entries(value)) {
    if (key === 'word' && typeof v === 'string') tokens(v).forEach(add)
    else if (key === 'words' && Array.isArray(v)) v.forEach(w => (typeof w === 'string' ? tokens(w).forEach(add) : taught(w)))
    else taught(v)
  }
}
for (const course of ['sight-words', 'word-work-2']) lessons(course).forEach(taught)

const passages = lessons('reading-2')
const glossed = new Set(passages.flatMap(p => Object.keys(p.glossary || {})).flatMap(tokens))
const seenIn = new Map()
for (const p of passages) for (const w of new Set(p.passage.flatMap(x => tokens(x.text)))) seenIn.set(w, (seenIn.get(w) || 0) + 1)
for (const [w, n] of seenIn) if (n >= 6 && syllables(w) <= 2 && !glossed.has(w)) add(w)

const list = words => `[\n${words.sort().reduce((lines, w) => {
  const last = lines[lines.length - 1]
  if (last !== undefined && last.length + w.length < 150) lines[lines.length - 1] = `${last}, "${w}"`
  else lines.push(`"${w}"`)
  return lines
}, []).map(l => `    ${l}`).join(',\n')}\n  ]`
writeFileSync(file, `{\n  "base": ${list(base)},\n  "from_lessons": ${list([...extra])}\n}\n`)
console.log(`${base.length} base words, ${extra.size} from lessons`)
