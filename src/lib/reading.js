// Reading passages (lesson type `reading_passage`): sentence ids, answer
// checks, the question session (one retry after a miss) and the content
// validator. Pure functions so the rules can be unit tested.
//
// A passage is a list of paragraphs { id: 'p1', text }. Sentences inside a
// paragraph are addressed 'p1.s1', 'p1.s2', ... by splitting the text the same
// way every time (splitSentences), so content can point at a sentence without
// storing ids inside the text.

export const SCHEMA_VERSION = 1
export const QUESTION_TYPES = ['choice', 'find_evidence', 'in_text', 'sequence', 'vocab_context', 'short_response']
export const GRADED_TYPES = QUESTION_TYPES.filter(type => type !== 'short_response')
export const IN_TEXT_ANSWERS = ['yes', 'no', 'not_said']
// Labels for the three in_text buttons.
export const IN_TEXT_OPTIONS = [
  { value: 'yes', label: 'Yes', hint: 'The text says this.', icon: '✅' },
  { value: 'no', label: 'No', hint: 'The text says something different.', icon: '❌' },
  { value: 'not_said', label: 'It does not say', hint: 'The text does not tell us.', icon: '🤷' },
]
export const GENRES = ['realistic', 'fable', 'folktale', 'informational', 'poem', 'how_to', 'play', 'drama', 'persuasive', 'letter', 'biography', 'paired']
// Plain "find the detail" questions. At most half of a passage's graded
// questions may be recall, so most questions make him think or look back.
export const RECALL_SKILLS = ['comp.key_details']
export const EM_DASH = '\u2014'

const ABBREVIATIONS = ['Mr.', 'Mrs.', 'Ms.', 'Dr.', 'St.', 'Mt.', 'Jr.', 'Sr.', 'vs.', 'e.g.', 'i.e.', 'MR.', 'MRS.', 'MS.', 'DR.']
// "Franklin D. Roosevelt": a middle initial after a capitalized word.
const INITIAL = /(^|\s)[A-Z][a-z]+\s[A-Z]\.$/

// Split a paragraph into sentences. A sentence ends at . ! or ? (plus any
// closing quotes or brackets) followed by a space, except after a known
// abbreviation or when the next word starts lowercase. A poem line without end punctuation stays with the next one.
export function splitSentences(text) {
  const source = String(text || '').trim()
  if (!source) return []
  const sentences = []
  let start = 0
  const boundary = /[.!?]+["'\u201d\u2019)\]]*(?=\s+)/g
  let match
  while ((match = boundary.exec(source))) {
    const end = match.index + match[0].length
    const piece = source.slice(start, end)
    const isAbbreviation = abbr => piece.endsWith(abbr) && /(^|\s)$/.test(piece.slice(0, piece.length - abbr.length))
    if (match[0] === '.' && ABBREVIATIONS.some(isAbbreviation)) continue
    if (match[0] === '.' && INITIAL.test(piece) && /^\s+[A-Z][a-z]/.test(source.slice(end))) continue
    // "Is it hot?" she asked. stays one sentence: the next word is lowercase.
    if (/^\s+[a-z]/.test(source.slice(end))) continue
    sentences.push(piece.trim())
    start = end
  }
  const rest = source.slice(start).trim()
  if (rest) sentences.push(rest)
  return sentences.filter(Boolean)
}

// [{ id: 'p1', sentences: [{ id: 'p1.s1', text, breakAfter }] }]
// breakAfter: a line break follows the sentence (poems keep their lines).
export function sentenceMap(passage) {
  return (Array.isArray(passage) ? passage : []).map(paragraph => {
    const source = String(paragraph?.text || '')
    let from = 0
    return {
      id: paragraph?.id,
      sentences: splitSentences(source).map((text, i) => {
        const at = source.indexOf(text, from)
        from = at < 0 ? from : at + text.length
        const gap = source.slice(from).match(/^\s*/)[0]
        return { id: `${paragraph?.id}.s${i + 1}`, text, breakAfter: gap.includes('\n') }
      }),
    }
  })
}

export function sentenceText(passage, sentenceId) {
  for (const paragraph of sentenceMap(passage)) {
    const hit = paragraph.sentences.find(s => s.id === sentenceId)
    if (hit) return hit.text
  }
  return null
}

export function countWords(text) {
  return (String(text || '').match(/[A-Za-z0-9]+(?:['\u2019-][A-Za-z0-9]+)*/g) || []).length
}

export function passageWordCount(passage) {
  return (Array.isArray(passage) ? passage : []).reduce((sum, p) => sum + countWords(p.text), 0)
}

// How long "I finished reading" stays locked: about a tenth of a second per
// word, at least 5 and at most 20 seconds. Long enough that it cannot be
// skipped, short enough that a quick reader is not kept waiting.
export function readingLockMs(wordCount) {
  const seconds = Math.min(20, Math.max(5, Math.round((Number(wordCount) || 0) / 10)))
  return seconds * 1000
}

export const isSupported = question => Boolean(question) && QUESTION_TYPES.includes(question.type)
export const isGraded = question => GRADED_TYPES.includes(question?.type)

// Accepted sentence ids for a find_evidence question (one id or a list).
export const evidenceAnswers = question => [].concat(question?.answer ?? []).filter(id => typeof id === 'string')

// Every place `evidence` points at: one id or a list, best one first. An id is
// a sentence ('p2.s3') or, where no one sentence proves it, a paragraph ('p2').
export const evidenceRefs = question => [].concat(question?.evidence ?? []).filter(id => typeof id === 'string')

// The sentences that prove the answer, best one first. Empty for "It does not
// say": there the evidence is only the closest place to look.
export function evidenceSentences(question) {
  if (question?.type === 'find_evidence') return evidenceAnswers(question)
  if (isNotSaid(question)) return []
  return evidenceRefs(question).filter(id => id.includes('.'))
}
export const isNotSaid = question => question?.type === 'in_text' && question.answer === 'not_said'

// The paragraph that holds a question's evidence: its `evidence` field, or for
// find_evidence the paragraph of the answer.
export function evidenceParagraph(question) {
  const ref = evidenceRefs(question)[0] ?? (question?.type === 'find_evidence' ? evidenceAnswers(question)[0] : null)
  return ref ? ref.split('.')[0] : null
}

// The single sentence to show when the answer is revealed, if known.
export function evidenceSentence(question) {
  const ref = evidenceRefs(question)[0]
  if (ref?.includes('.')) return ref
  if (question?.type === 'find_evidence') return evidenceAnswers(question)[0] || null
  return null
}

// Why a wrong choice is wrong, one tag per choice in `why_wrong` (null on the
// right one, and where no kind fits):
//   not_in_text  a made-up fact: the text never says it
//   opposite     the text says something different
//   wrong_part   true in the text, but it answers another question
//   too_small    one small detail where the big idea is asked for
export const WHY_WRONG = ['not_in_text', 'opposite', 'wrong_part', 'too_small']

// Tries before the answer is shown. "It does not say" has no sentence to go
// back for, so a miss explains at once; tapping the proof in the text gets one
// more try, because the paragraph is pointed out in between.
export const triesFor = question => (isNotSaid(question) ? 1 : question?.type === 'find_evidence' ? 3 : 2)

// The questions a lesson asks, in order: a later chapter first asks what
// happened earlier (recap.questions), then come the chapter's own.
export const recallQuestions = content => (Array.isArray(content?.recap?.questions) ? content.recap.questions : []).filter(isSupported)
export const lessonQuestions = content => [...recallQuestions(content), ...(Array.isArray(content?.questions) ? content.questions : [])]

// Is this response right? Responses: choice and vocab_context take a choice
// index; in_text takes 'yes' | 'no' | 'not_said'; find_evidence a sentence id;
// sequence the item indexes (into the authored, correct order) in the order
// the child placed them.
export function checkAnswer(question, response) {
  switch (question?.type) {
    case 'choice':
    case 'vocab_context':
      return Number.isInteger(response) && response === question.answer
    case 'in_text':
      return response === question.answer
    case 'find_evidence':
      return evidenceAnswers(question).includes(response)
    case 'sequence':
      return Array.isArray(response) && response.length === (question.items || []).length
        && response.every((item, i) => item === i)
    default:
      return false
  }
}

// The kind of slip a wrong answer is, or null when it is right or no kind fits.
// Choices carry it (why_wrong); the other types follow from what he answered:
//   overlooked  "It does not say" when it does     order    events out of order
//   meaning     a word meaning that does not fit   wrong_part  another sentence
export function slipFor(question, response) {
  if (!isGraded(question) || checkAnswer(question, response)) return null
  switch (question.type) {
    case 'choice': return WHY_WRONG.includes(question.why_wrong?.[response]) ? question.why_wrong[response] : null
    case 'in_text':
      if (question.answer === 'not_said') return response === 'yes' ? 'not_in_text' : null
      return response === 'not_said' ? 'overlooked' : 'opposite'
    case 'vocab_context': return 'meaning'
    case 'sequence': return 'order'
    case 'find_evidence': return 'wrong_part'
    default: return null
  }
}

// Small deterministic hash so a question always shuffles the same way.
function hash(text) {
  let h = 2166136261
  for (const ch of String(text)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) }
  return h >>> 0
}

// Display order for a sequence question: a fixed shuffle (seeded by the
// question id) that is never already the right order.
export function sequenceOrder(question) {
  const n = (question?.items || []).length
  const order = Array.from({ length: n }, (_, i) => i)
  if (n < 2) return order
  let seed = hash(question.id || question.items.join('|'))
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  if (order.every((item, i) => item === i)) order.push(order.shift())
  return order
}

const cleanResult = (question, i) => ({
  id: question.id || `q${i + 1}`, type: question.type, skill: question.skill || null,
  tries: 0, correct: false, firstTry: false, revealed: false, response: null, slip: null,
})

// The saved half of a session ({ index, results }, from snapshot()), checked
// against today's questions. null when it does not fit.
function savedSession(saved, clean) {
  const { index, results } = saved || {}
  if (!Number.isInteger(index) || index < 0 || index > clean.length || !Array.isArray(results) || results.length !== clean.length) return null
  const fits = results.every((r, i) => r && r.id === clean[i].id && r.type === clean[i].type && Number.isInteger(r.tries) && r.tries >= 0
    && (i >= index || r.tries > 0) && !(r.firstTry && r.tries !== 1))
  return fits ? { index, results: results.map((r, i) => ({ ...clean[i], ...r, skill: clean[i].skill })) } : null
}

// A session walks the supported questions in order. A graded question allows
// triesFor() tries: a miss goes back to the text ('retry'), the last one shows
// the answer ('reveal'). Only the first try counts. Short responses are saved,
// never graded. Questions of an unknown type are skipped.
// saved: snapshot() of an attempt he left, to go on from there.
export function createReadingSession(questions, saved = null) {
  const list = (Array.isArray(questions) ? questions : []).filter(isSupported)
  const clean = list.map(cleanResult)
  const kept = saved && savedSession(saved, clean)
  const results = kept ? kept.results : clean
  let index = kept ? kept.index : 0
  const current = () => list[index] || null
  return {
    get questions() { return list },
    get current() { return current() },
    get index() { return index },
    get total() { return list.length },
    get done() { return index >= list.length },
    get result() { return results[index] || null },
    snapshot() { return { index, results: results.map(r => ({ ...r })) } },
    // Returns { outcome: 'correct' | 'retry' | 'reveal' | 'saved', correct }
    answer(response) {
      const question = current()
      const entry = results[index]
      if (!question || entry.correct || entry.revealed) return null
      if (question.type === 'short_response') {
        entry.response = typeof response === 'string' ? response.trim() : ''
        entry.tries = 1
        return { outcome: 'saved', correct: null }
      }
      entry.tries++
      entry.response = response
      if (checkAnswer(question, response)) {
        entry.correct = true
        entry.firstTry = entry.tries === 1
        return { outcome: 'correct', correct: true }
      }
      if (entry.tries === 1) entry.slip = slipFor(question, response)
      if (entry.tries >= triesFor(question)) { entry.revealed = true; return { outcome: 'reveal', correct: false } }
      return { outcome: 'retry', correct: false }
    },
    // Move on. A short response may be skipped (saved as empty).
    next() {
      const entry = results[index]
      if (!entry) return
      const question = current()
      if (question.type === 'short_response') { if (!entry.tries) { entry.tries = 1; entry.response = '' } }
      else if (!entry.correct && !entry.revealed) return
      index++
    },
    summary() { return summarize(results) },
  }
}

// Totals over graded questions, per skill, and the typed responses.
export function summarize(results) {
  const graded = results.filter(r => GRADED_TYPES.includes(r.type))
  const firstTry = graded.filter(r => r.firstTry).length
  const bySkill = {}
  for (const r of graded) {
    const key = r.skill || 'unknown'
    const skill = bySkill[key] ||= { total: 0, firstTry: 0 }
    skill.total++
    if (r.firstTry) skill.firstTry++
  }
  return {
    total: graded.length,
    firstTry,
    stars: starsFor(firstTry, graded.length),
    bySkill,
    responses: results.filter(r => r.type === 'short_response').map(r => ({ id: r.id, skill: r.skill, response: r.response || '' })),
    results: results.map(r => ({ ...r })),
  }
}

// Finishing always earns a star; first-try accuracy earns the rest.
export function starsFor(firstTry, total) {
  if (!total) return 3
  const share = firstTry / total
  return share >= 0.9 ? 3 : share >= 0.6 ? 2 : 1
}

// Split text into plain runs and glossary-word runs, for underlining.
// Matches whole words, case-insensitive, longest glossary entry first.
export function glossarySegments(text, glossary) {
  const words = Object.keys(glossary || {}).filter(Boolean).sort((a, b) => b.length - a.length)
  const source = String(text || '')
  if (!words.length) return [{ text: source }]
  const escaped = words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const pattern = new RegExp(`\\b(${escaped.join('|')})\\b`, 'gi')
  const segments = []
  let last = 0
  for (const match of source.matchAll(pattern)) {
    if (match.index > last) segments.push({ text: source.slice(last, match.index) })
    const word = words.find(w => w.toLowerCase() === match[0].toLowerCase())
    segments.push({ text: match[0], word })
    last = match.index + match[0].length
  }
  if (last < source.length) segments.push({ text: source.slice(last) })
  return segments
}

const SKILL_ID = /^[a-z]+\.[a-z_]+$/

// Every problem with a passage, as readable strings. An empty list means the
// content is good. Options: wordBand [min, max], lexileBand [min, max],
// questionCount [min, max], glossaryCount [min, max], coached (every graded
// question must name the sentence that proves it, with its key fact).
export function validatePassage(content, options = {}) {
  const {
    wordBand = [100, 400], lexileBand = [200, 800],
    questionCount = [4, 8], glossaryCount = [2, 4], coached = false,
  } = options
  const problems = []
  const add = message => problems.push(message)
  if (!content || typeof content !== 'object') return ['content is not an object']

  if (content.type !== 'reading_passage') add(`type must be "reading_passage", got ${JSON.stringify(content.type)}`)
  if (content.schema_version !== SCHEMA_VERSION) add(`schema_version must be ${SCHEMA_VERSION}`)
  if (typeof content.title !== 'string' || !content.title.trim()) add('title is missing')
  if (!GENRES.includes(content.genre)) add(`genre ${JSON.stringify(content.genre)} is not one of ${GENRES.join(', ')}`)
  if (JSON.stringify(content).includes(EM_DASH)) add('contains an em dash')

  const lexile = content.lexile_estimate
  if (!Number.isFinite(lexile) || lexile < lexileBand[0] || lexile > lexileBand[1]) add(`lexile_estimate ${lexile} is outside ${lexileBand[0]} to ${lexileBand[1]}`)

  const passage = Array.isArray(content.passage) ? content.passage : []
  if (!passage.length) add('passage has no paragraphs')
  passage.forEach((p, i) => {
    if (p?.id !== `p${i + 1}`) add(`paragraph ${i + 1} must have id "p${i + 1}"`)
    if (typeof p?.text !== 'string' || !p.text.trim()) add(`paragraph ${p?.id || i + 1} has no text`)
  })
  const words = passageWordCount(passage)
  if (words < wordBand[0] || words > wordBand[1]) add(`passage has ${words} words, outside ${wordBand[0]} to ${wordBand[1]}`)
  if (content.word_count !== undefined && Math.abs(content.word_count - words) > Math.max(5, words * 0.05)) add(`word_count says ${content.word_count} but the passage has ${words} words`)

  const map = sentenceMap(passage)
  const paragraphIds = new Set(map.map(p => p.id))
  const sentenceIds = new Set(map.flatMap(p => p.sentences.map(s => s.id)))
  const refExists = ref => typeof ref === 'string' && (paragraphIds.has(ref) || sentenceIds.has(ref))
  const fullText = passage.map(p => p.text || '').join(' ')

  const glossary = content.glossary && typeof content.glossary === 'object' ? content.glossary : {}
  const glossaryWords = Object.keys(glossary)
  if (glossaryWords.length < glossaryCount[0] || glossaryWords.length > glossaryCount[1]) add(`glossary has ${glossaryWords.length} words, expected ${glossaryCount[0]} to ${glossaryCount[1]}`)
  for (const word of glossaryWords) {
    if (typeof glossary[word] !== 'string' || !glossary[word].trim()) add(`glossary word "${word}" has no meaning`)
    if (!glossarySegments(fullText, { [word]: '' }).some(s => s.word)) add(`glossary word "${word}" is not in the passage`)
  }

  const questions = Array.isArray(content.questions) ? content.questions : []
  if (questions.length < questionCount[0] || questions.length > questionCount[1]) add(`has ${questions.length} questions, expected ${questionCount[0]} to ${questionCount[1]}`)
  const ids = new Set()
  questions.forEach((q, i) => {
    const label = `question ${q?.id || i + 1}`
    if (!q || typeof q !== 'object') { add(`${label} is not an object`); return }
    if (typeof q.id !== 'string' || !q.id) add(`${label} has no id`)
    else if (ids.has(q.id)) add(`${label} id is repeated`)
    else ids.add(q.id)
    if (!QUESTION_TYPES.includes(q.type)) { add(`${label} has unknown type ${JSON.stringify(q.type)}`); return }
    if (typeof q.skill !== 'string' || !SKILL_ID.test(q.skill)) add(`${label} skill ${JSON.stringify(q.skill)} is not a skill id like "comp.inference"`)
    const refs = [].concat(q.evidence ?? [])
    if (q.evidence !== undefined && !refs.length) add(`${label} evidence is empty`)
    for (const ref of refs) if (!refExists(ref)) add(`${label} evidence "${ref}" is not a paragraph or sentence id`)
    if (new Set(refs).size !== refs.length) add(`${label} repeats an evidence sentence`)
    if (q.key_facts !== undefined) {
      const facts = Array.isArray(q.key_facts) ? q.key_facts : []
      if (facts.length !== refs.length) add(`${label} needs one key fact for each evidence sentence`)
      facts.forEach((fact, k) => {
        const sentence = typeof refs[k] === 'string' ? sentenceText(passage, refs[k]) : null
        if (typeof fact !== 'string' || !fact.trim() || !sentence?.replace(/\s+/g, ' ').includes(fact)) add(`${label} evidence ${refs[k]} does not contain its key fact "${fact}"`)
      })
    }
    if (coached && isGraded(q) && !isNotSaid(q)) {
      if (!evidenceSentences(q).length) add(`${label} needs the sentence that proves the answer`)
      if (q.type !== 'find_evidence' && q.key_facts === undefined) add(`${label} needs key_facts`)
    }
    if (q.why_wrong !== undefined) {
      const tags = Array.isArray(q.why_wrong) ? q.why_wrong : []
      if (q.type !== 'choice' || tags.length !== q.choices?.length) add(`${label} why_wrong needs one entry for each choice`)
      if (tags.some(t => t !== null && !WHY_WRONG.includes(t))) add(`${label} why_wrong has an unknown kind`)
      if (tags[q.answer] !== null) add(`${label} why_wrong must be null on the right answer`)
    }
    const needsPrompt = q.type !== 'in_text'
    if (needsPrompt && (typeof q.prompt !== 'string' || !q.prompt.trim())) add(`${label} has no prompt`)

    if (q.type === 'choice' || q.type === 'vocab_context') {
      const choices = Array.isArray(q.choices) ? q.choices : []
      if (choices.length < 2 || choices.length > 4) add(`${label} needs 2 to 4 choices`)
      if (choices.some(c => typeof c !== 'string' || !c.trim())) add(`${label} has an empty choice`)
      if (new Set(choices).size !== choices.length) add(`${label} repeats a choice`)
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= choices.length) add(`${label} answer ${q.answer} is out of range`)
      if (q.type === 'choice' && q.evidence === undefined) add(`${label} needs evidence (a paragraph or sentence id)`)
    }
    if (q.type === 'vocab_context') {
      if (typeof q.word !== 'string' || !glossarySegments(fullText, { [q.word]: '' }).some(s => s.word)) add(`${label} word "${q.word}" is not in the passage`)
    }
    if (q.type === 'find_evidence') {
      const answers = evidenceAnswers(q)
      if (!answers.length) add(`${label} needs an answer sentence id`)
      for (const id of answers) if (!sentenceIds.has(id)) add(`${label} answer "${id}" is not a sentence id`)
    }
    if (q.type === 'in_text') {
      if (typeof q.statement !== 'string' || !q.statement.trim()) add(`${label} has no statement`)
      if (!IN_TEXT_ANSWERS.includes(q.answer)) add(`${label} answer must be one of ${IN_TEXT_ANSWERS.join(', ')}`)
      if (q.answer !== 'not_said' && q.evidence === undefined) add(`${label} needs evidence when the text does say it`)
    }
    if (q.type === 'sequence') {
      const items = Array.isArray(q.items) ? q.items : []
      if (items.length < 3 || items.length > 5) add(`${label} needs 3 to 5 items`)
      if (new Set(items).size !== items.length || items.some(item => typeof item !== 'string' || !item.trim())) add(`${label} items must be distinct text`)
    }
  })

  const types = questions.map(q => q?.type)
  if (!types.includes('find_evidence')) add('needs at least one find_evidence question')
  if (!types.includes('in_text')) add('needs at least one in_text question')
  const graded = questions.filter(isGraded)
  const recall = graded.filter(q => RECALL_SKILLS.includes(q.skill)).length
  if (recall > graded.length / 2) add(`${recall} of ${graded.length} graded questions are plain recall, at most half may be`)
  const choiceAnswers = questions.filter(q => q?.type === 'choice' || q?.type === 'vocab_context').map(q => q.answer)
  if (choiceAnswers.length >= 3 && new Set(choiceAnswers).size === 1) add('every multiple choice answer is in the same position')
  return problems
}
