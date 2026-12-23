import { glossarySegments } from './reading.js'

// Words a second grader may stumble on: which text of a lesson he reads on
// screen, how the glossary words in it are marked, and the rules
// scripts/find_hard_words.mjs uses to list words that still need an entry.
// Pure functions, unit tested in tests/hard-words.test.js.

export const MAX_MEANING_WORDS = 20

// ---- Marking glossary words in a kid step's markdown ----
// A rehype plugin: turns the first use of each glossary word in a step into a
// <hear-word word="..."> element (KidStep renders it as a tappable word).
// Body text goes first, so a heading is only marked for a word the body never
// uses. Links and code are left alone.
const HEADING = /^h[1-6]$/
const SKIP = ['a', 'code', 'pre', 'hear-word']

export function markGlossary({ glossary, seen = new Set() } = {}) {
  return tree => {
    if (!Object.keys(glossary || {}).length) return
    const walk = (node, inHeading, headings) => {
      node.children = (node.children || []).flatMap(child => {
        if (child.type === 'element') {
          if (!SKIP.includes(child.tagName)) walk(child, inHeading || HEADING.test(child.tagName), headings)
          return [child]
        }
        if (child.type !== 'text' || inHeading !== headings) return [child]
        return glossarySegments(child.value, glossary).map(segment => {
          const text = { type: 'text', value: segment.text }
          if (!segment.word || seen.has(segment.word)) return text
          seen.add(segment.word)
          return { type: 'element', tagName: 'hear-word', properties: { word: segment.word }, children: [text] }
        })
      })
    }
    walk(tree, false, false)
    walk(tree, false, true)
  }
}

// The glossary words a piece of text uses, in order of first use.
export function glossaryWordsIn(text, glossary) {
  return [...new Set(glossarySegments(text, glossary).map(s => s.word).filter(Boolean))]
}

// ---- The text of a lesson ----

const plain = md => String(md || '').replace(/[*_#`>]+/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim()

// Every piece of running text where a glossary word can be tapped: passages,
// step text, questions, and the short texts of the reading widgets.
export function tappableTexts(content) {
  if (Array.isArray(content?.passage)) return content.passage.map(p => plain(p.text)).filter(Boolean)
  const texts = []
  for (const step of Array.isArray(content?.steps) ? content.steps : []) {
    texts.push(plain(step.md))
    if (step.type === 'quiz' || step.type === 'number') texts.push(plain(step.question))
    const sentences = step.type === 'widget' ? step.props?.sentences : null
    if (Array.isArray(sentences) && sentences.every(s => typeof s === 'string')) texts.push(plain(sentences.join(' ')))
  }
  return texts.filter(Boolean)
}

// Every problem with a lesson's glossary, as readable strings.
export function glossaryProblems(content) {
  const problems = []
  const texts = tappableTexts(content)
  for (const [word, meaning] of Object.entries(content?.glossary || {})) {
    if (!word.trim()) problems.push('a glossary word is empty')
    if (typeof meaning !== 'string' || !meaning.trim()) { problems.push(`"${word}" has no meaning`); continue }
    if (meaning.trim().split(/\s+/).length >= MAX_MEANING_WORDS) problems.push(`"${word}" has a meaning of ${MAX_MEANING_WORDS} words or more`)
    if ((word + meaning).includes('\u2014')) problems.push(`"${word}" has an em dash`)
    if (!texts.some(text => glossaryWordsIn(text, { [word]: meaning }).length)) problems.push(`"${word}" is not in the text he reads`)
  }
  return problems
}

// ---- Finding hard words ----

// A rough count of syllables, good enough to sort words by length.
export function syllables(word) {
  let w = String(word).toLowerCase().replace(/[^a-z]/g, '')
  if (!w) return 0
  if (w.length <= 3) return 1
  w = w.replace(/([^aeiouyl]|[aeiouy]l)es$/, '$1').replace(/([^td])ed$/, '$1').replace(/([^l])e$/, '$1').replace(/^y/, '')
  if (/[aeiouy]le$/.test(w)) w = w.slice(0, -1)
  return Math.max(1, (w.match(/[aeiouy]+/g) || []).length)
}

// The base words a form could come from: "carried" -> carry, "hopping" -> hop.
export function baseForms(word) {
  const w = String(word).toLowerCase().replace(/\u2019/g, "'").replace(/'s?$/, '')
  const forms = new Set([w])
  const strip = (ending, ...adds) => {
    if (!w.endsWith(ending) || w.length - ending.length < 2) return
    const stem = w.slice(0, -ending.length)
    for (const add of adds) forms.add(stem + add)
    if (/([^aeiou])\1$/.test(stem)) forms.add(stem.slice(0, -1))
  }
  strip('s', ''); strip('es', ''); strip('ies', 'y')
  strip('ed', '', 'e'); strip('ied', 'y')
  strip('ing', '', 'e')
  strip('er', '', 'e'); strip('ier', 'y'); strip('est', '', 'e'); strip('iest', 'y')
  strip('ly', '', 'le'); strip('ily', 'y')
  strip('n', '')
  return [...forms]
}

export const isKnown = (word, known) => baseForms(word).some(form => known.has(form))

// Words he will probably stumble on that have no glossary entry:
// [{ word, count, syllables }], longest first. known: a Set of easy words.
// Names (only ever written with a capital inside a sentence) are left out.
export function findHardWords(content, known) {
  const glossed = new Set(Object.keys(content?.glossary || {}).flatMap(entry => entry.split(/\s+/)).flatMap(baseForms))
  const found = new Map()
  for (const text of tappableTexts(content)) {
    for (const match of text.matchAll(/[A-Za-z]+(?:['\u2019][a-z]+)*/g)) {
      const raw = match[0]
      const word = raw.toLowerCase()
      const entry = found.get(word) || { word, count: 0, syllables: syllables(word), lower: false }
      entry.count++
      if (raw === word || match.index === 0 || /[.!?:"\u201c]\s*$/.test(text.slice(0, match.index))) entry.lower = true
      found.set(word, entry)
    }
  }
  return [...found.values()]
    .filter(e => e.lower && e.word.length > 3 && !e.word.includes("'") && !isKnown(e.word, known) && !baseForms(e.word).some(form => glossed.has(form)))
    .sort((a, b) => b.syllables - a.syllables || b.count - a.count || a.word.localeCompare(b.word))
    .map(({ word, count, syllables: n }) => ({ word, count, syllables: n }))
}
