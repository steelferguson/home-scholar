// Spelling, handwriting and reading sheets. Pure: content JSON in, page data out.
import { sentenceText, sequenceOrder, evidenceAnswers, lessonQuestions, IN_TEXT_OPTIONS } from '../reading.js'
import { chunk } from './pages.js'

export const SPELLING_WEEKS = 18 // word-work-2: week N is lessons 2N-1 (learn) and 2N (check)
export const READING_PASSAGES = 120 // reading-2 lessons 1 to 120
export const SPELLING_LAYOUTS = ['list', 'lcwc', 'test']

export const lessonFile = (course, number) => `/content/${course}/lesson_${String(number).padStart(2, '0')}.json`
export const spellingLessons = week => [week * 2, week * 2 - 1] // check lesson first: it has the full list

// The week's word list: the spell activity of the check lesson (ten words
// with dictation sentences), else the learn lesson's. Returns null when the
// lesson has no spelling words.
export function spellingWeek(content) {
  const spell = (content?.activities || []).find(a => a?.kind === 'spell' && Array.isArray(a.words) && a.words.length)
  if (!spell) return null
  return {
    week: content.week ?? null,
    pattern: content.pattern || content.title || '',
    words: spell.words.map(w => ({ word: String(w.word), sentence: w.sentence ? String(w.sentence) : '' })),
  }
}

// ---- Handwriting ----

// Three line primary ruling, sized for a second grader: top line to baseline
// is 0.5 inch (so a capital fills it), dotted midline between, and room under
// the baseline for tails (g, j, p, q, y). Then a gap before the next set.
export const RULE = { body: 0.5, descender: 0.2, gap: 0.22 }
export const rowPitch = (rule = RULE) => rule.body + rule.descender + rule.gap
// Characters that fit on a 7.5 inch line at that size. A system sans letter
// (with spaces) averages about 0.36 of the font size, measured on printed
// sheets, and the font is about 1.4 times the capital height. A row squeezes
// its text if a line still runs long.
export const charsPerLine = (rule = RULE, width = 7.3) => Math.floor(width / (rule.body * 1.4 * 0.36))

// Break text into lines of whole words, at most `max` characters each. A
// word longer than a line gets a line of its own.
export function wrapWords(text, max) {
  const lines = []
  let line = ''
  for (const word of String(text || '').split(/\s+/).filter(Boolean)) {
    if (line && (line + ' ' + word).length > max) { lines.push(line); line = word }
    else line = line ? `${line} ${word}` : word
  }
  if (line) lines.push(line)
  return lines
}

// Rows to print. Each traced row is followed by an empty row to copy it on.
// source: 'letters' (pairs such as "Aa Bb"), 'words' (a list) or 'sentence'.
export function handwritingRows({ source = 'sentence', text = '', words = [], blankRows = 0 } = {}, max = charsPerLine()) {
  const traces = []
  if (source === 'letters') {
    for (const pair of String(text).split(/\s+/).filter(Boolean)) {
      // One letter pair per row, repeated to fill it: "Aa Aa Aa Aa".
      const reps = Math.max(1, Math.floor((max + 1) / (pair.length + 2)))
      traces.push(Array.from({ length: reps }, () => pair).join('  '))
    }
  } else if (source === 'words') {
    // Each word written twice, two words to a row when they fit: "rain rain   wait wait".
    let row = ''
    for (const w of words) {
      const pair = `${w} ${w}`
      if (row && (`${row}   ${pair}`.length > max || row.includes('   '))) { traces.push(row); row = pair }
      else row = row ? `${row}   ${pair}` : pair
    }
    if (row) traces.push(row)
  } else traces.push(...wrapWords(text, max))
  const rows = traces.flatMap(t => [{ trace: t }, { trace: null }])
  for (let i = 0; i < blankRows; i++) rows.push({ trace: null })
  return rows
}

export const rowsPerPage = (capacity, rule = RULE) => Math.max(1, Math.floor((capacity + rule.gap) / rowPitch(rule)))

export function handwritingPages(rows, capacity, rule = RULE) {
  return chunk(rows, rowsPerPage(capacity, rule))
}

// ---- Reading passage on paper ----

// The app's "Tap the sentence" becomes a pencil instruction. Only the
// instruction is changed: "tap" inside a story word stays.
const toPaper = text => String(text || '')
  .replace(/\bTap (the|a|two) sentences?\b/g, match => match.replace('Tap', 'Underline'))
  .replace(/\bTap (the|a|on)\b/g, 'Circle $1')
  .replace(/ Tap it\.$/, ' Underline it.')

// The questions as they print, with their answers for the key. Question
// types the paper cannot carry are left out, never crash the sheet.
export function paperQuestions(content) {
  const passage = content?.passage || []
  const kind = content?.genre === 'poem' ? 'poem' : ['realistic', 'fable', 'folktale', 'play', 'drama'].includes(content?.genre) ? 'story' : 'text'
  const out = []
  for (const q of lessonQuestions(content)) { // a chapter's "before you read" ones come first
    const n = out.length + 1
    if (q.type === 'choice' || q.type === 'vocab_context') {
      out.push({ n, kind: 'choice', prompt: toPaper(q.prompt), choices: q.choices || [], answer: `${'abcdef'[q.answer]}) ${q.choices?.[q.answer] ?? ''}` })
    } else if (q.type === 'in_text') {
      const right = IN_TEXT_OPTIONS.find(o => o.value === q.answer)
      out.push({ n, kind: 'choice', inline: true, prompt: `Does the ${kind} say this? "${q.statement}"`, choices: IN_TEXT_OPTIONS.map(o => o.label), answer: right?.label || String(q.answer) })
    } else if (q.type === 'find_evidence') {
      const sentence = evidenceAnswers(q).map(id => sentenceText(passage, id)).filter(Boolean).join(' / ')
      out.push({ n, kind: 'underline', prompt: toPaper(q.prompt), answer: sentence ? `Underline: ${sentence}` : 'See the passage.' })
    } else if (q.type === 'sequence') {
      const order = sequenceOrder(q)
      out.push({ n, kind: 'sequence', prompt: `${toPaper(q.prompt)} Write 1, 2, 3${q.items.length > 3 ? ', 4' : ''} in the boxes.`,
        items: order.map(i => q.items[i]), answer: order.map(i => i + 1).join(', ') + ` (top to bottom)` })
    } else if (q.type === 'short_response') {
      out.push({ n, kind: 'write', prompt: toPaper(q.prompt), answer: 'A grown-up reads this one.' })
    }
  }
  return out
}

// Paper a printed question needs, in inches (14pt type): the prompt (two
// lines when long), then one line per choice, a box per sequence item or
// three writing lines.
export function questionHeight(q) {
  const prompt = q.prompt.length > 62 ? 0.58 : 0.32
  const gap = 0.22
  if (q.kind === 'choice' && q.inline) return prompt + gap + 0.3
  if (q.kind === 'choice') return prompt + gap + q.choices.reduce((sum, c) => sum + (String(c).length > 60 ? 0.46 : 0.25), 0)
  if (q.kind === 'sequence') return prompt + gap + 0.5 * q.items.length
  if (q.kind === 'write') return prompt + gap + 3 * 0.4
  return prompt + gap
}

// Questions onto pages without splitting one.
export function questionPages(questions, capacity) {
  const pages = []
  let page = [], used = 0
  for (const q of questions) {
    const h = questionHeight(q)
    if (page.length && used + h > capacity) { pages.push(page); page = []; used = 0 }
    page.push(q); used += h
  }
  if (page.length) pages.push(page)
  return pages
}

// Passage paragraphs onto pages (14pt, about 70 characters a line, 0.29 inch
// lines; a poem's own line breaks count). A long passage carries on to a second page between paragraphs; the
// "words to know" box goes after the last paragraph.
export const paragraphHeight = text => String(text).split('\n').reduce((lines, line) => lines + Math.max(1, Math.ceil(line.length / 68)), 0) * 0.29 + 0.12
export function passagePages(paragraphs, capacity, glossaryText = '') {
  const pages = []
  let page = [], used = 0
  for (const p of paragraphs) {
    const h = paragraphHeight(p.text)
    if (page.length && used + h > capacity) { pages.push(page); page = []; used = 0 }
    page.push(p); used += h
  }
  const glossary = glossaryText ? Math.ceil(glossaryText.length / 95) * 0.22 + 0.25 : 0
  if (glossary && page.length && used + glossary > capacity) { pages.push(page); page = [] }
  pages.push(page)
  return pages
}
