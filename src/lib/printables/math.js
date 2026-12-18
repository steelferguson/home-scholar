// Math worksheets from the mathgen engine (SECOND_GRADE_PLAN.md 7.3): the
// same items the app asks, laid out on paper with room to write, and an
// answer key that comes from the very same items.
import { hasSkill, skillLabel, generateItem } from '../mathgen/index.js'
import { answerLabel, clampLevel } from '../mathgen/item.js'
import { rowsOf, paginateRows, chunk, CONTENT_HEIGHT } from './pages.js'

export const MIN_PROBLEMS = 4
export const MAX_PROBLEMS = 30
export const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f']

// The problems for a sheet. entries: [{ skill, level }]; mixed skills are
// dealt out in turn, as a mixed review set in the app is. On paper a problem
// with the same picture and question is the same problem whatever its
// choices, so a sheet never shows one twice (a tiny item space at level 1
// may make the sheet a little shorter instead).
const samePaper = item => JSON.stringify([item.prompt, item.display, item.display ? null : item.choices?.map(c => c.text ?? c.display).sort()])
export function mathProblems(entries, count, seed) {
  const ready = (entries || []).filter(e => hasSkill(e?.skill)).map(e => ({ skill: e.skill, level: clampLevel(e.level) }))
  if (!ready.length) return []
  const questions = Math.min(MAX_PROBLEMS, Math.max(MIN_PROBLEMS, Math.round(Number(count) || 10)))
  const items = [], seen = new Set()
  let next = seed * 1000
  for (let i = 0; i < questions; i++) {
    const { skill, level } = ready[i % ready.length]
    for (let tries = 0; tries < 60; tries++) {
      const item = generateItem(skill, level, next++)
      if (!seen.has(samePaper(item))) { seen.add(samePaper(item)); items.push(item); break }
    }
  }
  return items
}

const pictureChoices = item => item.answerType === 'choice' && item.choices.some(c => c.display)
const shortChoices = item => item.answerType === 'choice' && item.choices.every(c => (c.text || '').length <= 9)

// How much paper a problem needs: { span: 1 (half the width) | 2, height }
// in inches. Heights include the problem's prompt, its picture, room to
// work and the answer line, so the page can be planned before it is drawn.
export function problemSize(item) {
  const d = item.display
  let span = 1, height = 1.45
  switch (d?.kind) {
    case 'vertical': height = 1.5 + 0.42 * (d.rows?.length || 2); break
    case 'equation': case 'compare': height = 1.45; break
    case 'text': height = 1.6; break
    case 'sequence': span = 2; height = 1.35; break
    case 'order': height = 1.6; break
    case 'number_line': span = 2; height = 2.25; break
    case 'pairs': height = 2.3; break
    case 'story': span = 2; height = 1.9; break
    case 'groups': span = 2; height = 3.35; break
    case 'scene': height = 1.9; break
    case 'clock': height = 2.6; break
    case 'coins': height = 2.3 + 0.5 * (Math.ceil((d.coins?.length || 1) / 4) - 1); break
    case 'ruler': span = 2; height = 2.3 + 0.45 * Math.max(0, (d.objects?.length || 1) - 1); break
    case 'bar_graph': span = 2; height = 3.55; break
    case 'pictograph': span = 2; height = 2.25 + 0.45 * (d.categories?.length || 3); break
    case 'fraction': if (d.wholes > 1) { span = 2; height = 2.5 } else height = d.also ? 3.35 : 2.7; break
    case 'polygon': case 'solid': height = 2.8; break
    case 'base_ten': if (d.hundreds > 0) { span = 2; height = 2.95 } else height = 2.5; break
    default: height = 1.3
  }
  if (item.answerType === 'choice') {
    if (pictureChoices(item)) { span = 2; height += 1.35 }
    else if (shortChoices(item)) height += 0.1 // they replace the answer line
    else { span = 2; height += item.choices.some(c => (c.text || '').length > 16) ? 0.75 : 0.45 }
  }
  if (span === 1 && item.prompt.length > 34) height += 0.25
  return { span, height: Math.round(height * 100) / 100 }
}

// The answer as the key prints it: "31", "1:30 (d)", "28¢", "49, 56, 89".
export function keyAnswer(item) {
  if (item.answerType === 'choice') {
    const letter = LETTERS[item.answer]
    const text = item.choices[item.answer]?.text
    return text ? `${letter}) ${text}` : `${letter}`
  }
  const label = answerLabel(item)
  return item.unit ? `${label} ${item.unit}` : label
}

// The whole worksheet: problem pages (rows of problems, numbered in order)
// then the answer key on its own page(s) at the end.
export function mathSheet(entries, count, seed, { capacity = CONTENT_HEIGHT } = {}) {
  const items = mathProblems(entries, count, seed)
  const sizes = items.map(problemSize)
  const rows = rowsOf(sizes).map(row => ({ ...row, cells: row.cells.map(i => ({ number: i + 1, item: items[i], size: sizes[i] })) }))
  const pages = items.length ? paginateRows(rows, capacity) : []
  const key = items.map((item, i) => ({ number: i + 1, answer: keyAnswer(item) }))
  return { items, pages, keyPages: chunk(key, 45), title: sheetTitle(entries) }
}

export function sheetTitle(entries) {
  const names = [...new Set((entries || []).filter(e => hasSkill(e?.skill)).map(e => skillLabel(e.skill)))]
  if (!names.length) return 'Math practice'
  return names.length > 2 ? 'Mixed math practice' : names.join(' and ')
}

// What the problem asks a child to do on paper, where the app's words are
// about tapping. Plain text, short.
export function paperPrompt(item) {
  const p = item.prompt
  if (item.answerType === 'compare') return 'Write >, < or = in the box.'
  if (item.answerType === 'order') return p.replace(/^Put the numbers/, 'Write the numbers')
  if (item.answerType === 'time') return 'What time is it? Write the time.'
  return p.replace(/ Type the time\.$/, ' Write the time.').replace(/^Pick /, 'Circle ')
}
