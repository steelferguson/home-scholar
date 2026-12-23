// Placement check and six-week checkpoints (SECOND_GRADE_PLAN.md 7.9), lesson
// type `checkpoint`. Pure functions so the rules can be unit tested; the
// player is components/checkpoint/Checkpoint.jsx.
//
// A checkpoint is a JSON definition:
//   { "type": "checkpoint", "schema_version": 1, "title": "...", "intro"?: "...",
//     "part_minutes"?: 10, "sections": [section, ...] }
// Section kinds (every section has a unique `id` and a kid-facing `title`):
//   facts          { skill, operation, max?, max_sum?, min_sum?, tables?, questions }
//                  typed answers on the Math Facts keypad; accuracy and median
//                  time of right answers, rated per fact family (= skill)
//   skill_ladder   { skill, start_level?: 2, max_questions?: 8 }  a mathgen skill.
//                  Two right at a level (of at most three) passes it and moves up;
//                  two wrong fails it and moves down. Stops when the level is
//                  pinned (the next level is already decided or off the ends) or
//                  after max_questions. Result: the highest level passed (0 = none).
//   reading_ladder { course, rungs: [{ id, lesson, start_lesson? }] (easy to hard),
//                  start_rung, max_passages?: 3, floor_start?: 1 }
//                  read a passage, answer its graded questions; 80 percent or
//                  better first try moves up a rung, under 60 percent moves down.
//                  Result: a starting lesson, and evidence questions on their own.
//   survey         { questions: [{ id, prompt, report?, multi?, choices: [{ id, label, icon }] }] }
//                  two or three questions for the parent; never graded.
//
// The run's results are plain JSON so a run can stop and resume later:
//   { version: 1, seed, sections: { [id]: { done, answers } } }
//   facts answers   [{ key, value, correct, ms }]
//   ladder answers  [{ level, seed, correct }]
//   reading answers [{ rung, lesson, total, answers: [{ id, type, skill, correct }] }] (one per passage)
//   survey answers  { [questionId]: [choiceId, ...] }
// Nothing a child sees during a check says right or wrong; the results only
// reach the parent (placementOutcome).
import { generateItem, hasSkill, checkAnswer as checkItem, MAX_LEVEL, MIN_LEVEL } from './mathgen/index.js'
import { makeRng, hashString } from './cog/rng.js'
import { buildSet, factsFor, checkAnswer as checkFact, FAST_MS } from './mathFacts.js'
import { isGraded } from './reading.js'

export const SCHEMA_VERSION = 1
export const SECTION_KINDS = ['facts', 'skill_ladder', 'reading_ladder', 'survey']
export const PART_MINUTES = 10
export const LADDER_START = 2
export const LADDER_MAX_QUESTIONS = 8
export const LADDER_PASS = 2 // right answers at a level to pass it (of at most 3)
export const LADDER_FAIL = 2 // wrong answers at a level to fail it
export const READING_UP = 0.8 // first-try share that moves up a rung
export const READING_DOWN = 0.6 // below this moves down a rung
export const READING_MAX_PASSAGES = 3
export const FACTS_ACCURATE = 0.85 // same bar as a good mastery session
export const FACTS_FAST_MS = FAST_MS // median of right answers under this is fast
export const EM_DASH = '\u2014'
const ID = /^[a-z][a-z0-9_]*$/
const SKILL_ID = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$/

import { SKILL_PHRASES, LESSON_WORDS, phraseFor } from './checkpointPhrases.js'
export { SKILL_PHRASES, phraseFor }

// ---- Validation (content tests) ----
export function validateCheckpoint(def) {
  const errors = []
  if (def?.type !== 'checkpoint') errors.push('type must be checkpoint')
  if (def?.schema_version !== SCHEMA_VERSION) errors.push(`schema_version must be ${SCHEMA_VERSION}`)
  if (typeof def?.title !== 'string' || !def.title.trim()) errors.push('needs a title')
  if (!Array.isArray(def?.sections) || !def.sections.length) { errors.push('needs sections'); return errors }
  const ids = new Set()
  for (const [i, s] of def.sections.entries()) {
    const at = `section ${i + 1}${s?.id ? ` (${s.id})` : ''}`
    if (!ID.test(s?.id || '')) errors.push(`${at}: id must be lowercase letters, digits and _`)
    else if (ids.has(s.id)) errors.push(`${at}: duplicate id`)
    ids.add(s?.id)
    if (!SECTION_KINDS.includes(s?.kind)) { errors.push(`${at}: unknown kind ${s?.kind}`); continue }
    if (typeof s.title !== 'string' || !s.title.trim()) errors.push(`${at}: needs a kid-facing title`)
    if (s.kind === 'facts') {
      if (!SKILL_ID.test(s.skill || '')) errors.push(`${at}: needs a skill id`)
      const n = s.questions
      if (!Number.isInteger(n) || n < 4 || n > 20) errors.push(`${at}: questions must be 4 to 20`)
      else if (factsFor(s).length < n) errors.push(`${at}: only ${factsFor(s).length} facts for ${n} questions`)
    } else if (s.kind === 'skill_ladder') {
      if (!hasSkill(s.skill)) errors.push(`${at}: no generator for ${s.skill}`)
      const start = s.start_level ?? LADDER_START
      if (!Number.isInteger(start) || start < MIN_LEVEL || start > MAX_LEVEL) errors.push(`${at}: start_level must be ${MIN_LEVEL} to ${MAX_LEVEL}`)
      const max = s.max_questions ?? LADDER_MAX_QUESTIONS
      if (!Number.isInteger(max) || max < 3 || max > 12) errors.push(`${at}: max_questions must be 3 to 12`)
    } else if (s.kind === 'reading_ladder') {
      if (!ID.test((s.course || '').replace(/-/g, '_'))) errors.push(`${at}: needs a course slug`)
      const rungs = Array.isArray(s.rungs) ? s.rungs : []
      if (rungs.length < 2) errors.push(`${at}: needs at least two rungs`)
      const rungIds = new Set()
      let last = 0
      for (const r of rungs) {
        if (!ID.test(r?.id || '') || rungIds.has(r.id)) errors.push(`${at}: rung ids must be unique`)
        rungIds.add(r?.id)
        if (!Number.isInteger(r?.lesson) || r.lesson <= last) errors.push(`${at}: rung lessons must rise`)
        if (r?.start_lesson !== undefined && (!Number.isInteger(r.start_lesson) || r.start_lesson < 1)) errors.push(`${at}: bad start_lesson`)
        last = r?.lesson || last
      }
      if (!rungIds.has(s.start_rung)) errors.push(`${at}: start_rung must be one of the rungs`)
      const max = s.max_passages ?? READING_MAX_PASSAGES
      if (!Number.isInteger(max) || max < 1 || max > READING_MAX_PASSAGES) errors.push(`${at}: max_passages must be 1 to ${READING_MAX_PASSAGES}`)
    } else if (s.kind === 'survey') {
      const qs = Array.isArray(s.questions) ? s.questions : []
      if (qs.length < 1 || qs.length > 3) errors.push(`${at}: a survey has 1 to 3 questions`)
      for (const q of qs) {
        if (!ID.test(q?.id || '') || typeof q?.prompt !== 'string' || !q.prompt.trim()) errors.push(`${at}: each question needs an id and a prompt`)
        const choices = Array.isArray(q?.choices) ? q.choices : []
        if (choices.length < 2 || choices.length > 8) errors.push(`${at}: ${q?.id} needs 2 to 8 choices`)
        if (new Set(choices.map(c => c?.id)).size !== choices.length || choices.some(c => !ID.test(c?.id || '') || !c.label || !c.icon)) {
          errors.push(`${at}: ${q?.id} choices need unique ids, a label and an icon`)
        }
      }
    }
  }
  if (JSON.stringify(def).includes(EM_DASH)) errors.push('no em dash')
  return errors
}

// ---- Parts: sections grouped into short sittings ----
export function estimateMinutes(section) {
  switch (section?.kind) {
    case 'facts': return (section.questions || 8) * 7 / 60
    case 'skill_ladder': return (section.max_questions ?? LADDER_MAX_QUESTIONS) * 20 / 60
    case 'reading_ladder': return 12
    case 'survey': return 1.5
    default: return 1
  }
}

// Greedy packing in order: a part holds sections until the next one would push
// it past part_minutes. A long section (the reading ladder) gets a part alone.
export function checkpointParts(def) {
  const limit = Number(def?.part_minutes) > 0 ? Number(def.part_minutes) : PART_MINUTES
  const parts = []
  let current = null
  for (const section of (def?.sections || []).filter(s => SECTION_KINDS.includes(s?.kind))) {
    const minutes = estimateMinutes(section)
    if (!current || current.minutes + minutes > limit) {
      current = { index: parts.length, sections: [], minutes: 0 }
      parts.push(current)
    }
    current.sections.push(section.id)
    current.minutes += minutes
  }
  // A short leftover part (one last ladder) joins the part before it.
  const last = parts[parts.length - 1]
  if (parts.length > 1 && last.minutes < limit * 0.4 && parts[parts.length - 2].minutes + last.minutes <= limit * 1.3) {
    parts.pop()
    parts[parts.length - 1].sections.push(...last.sections)
    parts[parts.length - 1].minutes += last.minutes
  }
  return parts.map(p => ({ ...p, minutes: Math.round(p.minutes) }))
}

// ---- Run state ----
export function newResults(seed) {
  return { version: 1, seed: Number.isInteger(seed) ? seed : Math.floor(Math.random() * 1e9), sections: {} }
}
export const sectionResult = (results, id) => results?.sections?.[id] || { done: false, answers: null }
export const sectionById = (def, id) => (def?.sections || []).find(s => s.id === id) || null

// Where the run is: the first section not done, with its part.
export function nextPosition(def, results) {
  const parts = checkpointParts(def)
  for (const part of parts) {
    for (const id of part.sections) {
      if (!sectionResult(results, id).done) return { part: part.index, section: id, parts: parts.length }
    }
  }
  return null
}
export const isComplete = (def, results) => nextPosition(def, results) === null
export function partsDone(def, results) {
  return checkpointParts(def).filter(p => p.sections.every(id => sectionResult(results, id).done)).length
}

// Immutable update of one section's result.
export function withSection(results, id, patch) {
  const prev = sectionResult(results, id)
  return { ...results, sections: { ...results.sections, [id]: { ...prev, ...patch } } }
}

const seedFor = (results, ...parts) => hashString(`checkpoint:${results?.seed ?? 0}:${parts.join(':')}`)

// ---- facts ----
export function factsQuestions(section, results) {
  const rng = makeRng(seedFor(results, section.id))
  return buildSet(factsFor(section), {}, section.questions || 8, rng.next)
}

export function answerFact(section, results, value, ms) {
  const questions = factsQuestions(section, results)
  const answers = [...(sectionResult(results, section.id).answers || [])]
  const question = questions[answers.length]
  if (!question) return results
  answers.push({ key: question.key, value: String(value), correct: checkFact(question, value), ms: Number.isFinite(ms) ? Math.round(ms) : null })
  return withSection(results, section.id, { answers, done: answers.length >= questions.length })
}

export function median(values) {
  const list = values.filter(v => Number.isFinite(v)).sort((a, b) => a - b)
  if (!list.length) return null
  const mid = Math.floor(list.length / 2)
  return list.length % 2 ? list[mid] : Math.round((list[mid - 1] + list[mid]) / 2)
}

// Rating per fact family: fast (accurate, median of right answers under FACTS_FAST_MS),
// slow (accurate but slower), needs_work (under FACTS_ACCURATE).
export function factsSummary(section, answers = []) {
  const total = answers.length
  const correct = answers.filter(a => a.correct).length
  const accuracy = total ? correct / total : 0
  const medianMs = median(answers.filter(a => a.correct).map(a => a.ms))
  const rating = !total || accuracy < FACTS_ACCURATE ? 'needs_work' : medianMs !== null && medianMs < FACTS_FAST_MS ? 'fast' : 'slow'
  return { section: section.id, skill: section.skill, total, correct, accuracy: Math.round(accuracy * 100) / 100, median_ms: medianMs, rating }
}

// ---- skill_ladder ----
const looksLike = item => JSON.stringify([item.prompt, item.display, item.choices?.map(c => c.text ?? c.display)])

// Where a ladder stands after its answers (in order).
//   { done, level, passed: [levels], failed: [levels], result, asked }
export function ladderState(section, answers = []) {
  const max = section.max_questions ?? LADDER_MAX_QUESTIONS
  let level = Math.min(MAX_LEVEL, Math.max(MIN_LEVEL, section.start_level ?? LADDER_START))
  const passed = new Set(), failed = new Set()
  let right = 0, wrong = 0, pinned = false
  for (const a of answers) {
    if (pinned) break
    if (a.correct) right++; else wrong++
    let move = 0
    if (right >= LADDER_PASS) { passed.add(level); move = 1 }
    else if (wrong >= LADDER_FAIL) { failed.add(level); move = -1 }
    if (!move) continue
    right = 0; wrong = 0
    const next = level + move
    if (next < MIN_LEVEL || next > MAX_LEVEL || passed.has(next) || failed.has(next)) pinned = true
    else level = next
  }
  const result = passed.size ? Math.max(...passed) : 0
  const done = pinned || answers.length >= max
  return { done, level, passed: [...passed].sort(), failed: [...failed].sort(), result, asked: answers.length }
}

// The next problem, the same every time for the same run (the seed) and
// answers so far, and never one that looks like an earlier one in this ladder.
export function ladderItem(section, results) {
  const answers = sectionResult(results, section.id).answers || []
  const state = ladderState(section, answers)
  if (state.done) return null
  const seen = new Set(answers.map(a => looksLike(generateItem(section.skill, a.level, a.seed))))
  const base = seedFor(results, section.id, answers.length) % 1e6
  for (let i = 0; i < 50; i++) {
    const item = generateItem(section.skill, state.level, base + i * 7919)
    if (!seen.has(looksLike(item)) || i === 49) return { item, seed: base + i * 7919, level: state.level }
  }
  return null
}

export function answerLadder(section, results, response) {
  const next = ladderItem(section, results)
  if (!next) return results
  const answers = [...(sectionResult(results, section.id).answers || []), { level: next.level, seed: next.seed, correct: checkItem(next.item, response) }]
  return withSection(results, section.id, { answers, done: ladderState(section, answers).done })
}

// ---- reading_ladder ----
export const isEvidenceQuestion = q => q?.type === 'find_evidence' || q?.type === 'in_text' || q?.skill === 'comp.evidence'
// The questions a check asks: graded ones only (no typed answers in a check).
export const checkQuestions = content => (Array.isArray(content?.questions) ? content.questions : []).filter(isGraded)
export const passageUrl = (section, lesson) => `/content/${section.course}/lesson_${String(lesson).padStart(2, '0')}.json`

const passageScore = p => {
  const total = p.total || 0
  const firstTry = (p.answers || []).filter(a => a.correct).length
  return { total, first_try: firstTry, pct: total ? firstTry / total : 0, finished: (p.answers || []).length >= total }
}

// Which rung comes next: { done, rung (id to read next), placed (rung id or null), start_lesson }.
export function readingState(section, passages = []) {
  const rungs = section.rungs || []
  const index = id => rungs.findIndex(r => r.id === id)
  const max = section.max_passages ?? READING_MAX_PASSAGES
  const visited = new Set(passages.map(p => p.rung))
  let rung = section.start_rung
  let done = false
  const last = passages[passages.length - 1]
  if (last) {
    const score = passageScore(last)
    if (!score.finished) rung = last.rung
    else {
      const move = score.pct >= READING_UP ? 1 : score.pct < READING_DOWN ? -1 : 0
      const next = rungs[index(last.rung) + move]
      if (!move || !next || visited.has(next.id) || passages.length >= max) done = true
      else rung = next.id
    }
  }
  // Placed at the hardest rung read at 60 percent or better.
  let placed = null
  for (const p of passages) {
    const score = passageScore(p)
    if (score.finished && score.pct >= READING_DOWN && (placed === null || index(p.rung) > index(placed))) placed = p.rung
  }
  const placedRung = rungs[index(placed)]
  const startLesson = placedRung ? placedRung.start_lesson ?? placedRung.lesson : section.floor_start ?? 1
  return { done, rung: done ? null : rung, lesson: done ? null : rungs[index(rung)]?.lesson ?? null, placed, start_lesson: startLesson }
}

// Start a passage (total = how many graded questions it has) or answer its
// next question. `question` is the content question, `response` what he picked.
export function startPassage(section, results, total) {
  const passages = [...(sectionResult(results, section.id).answers || [])]
  const state = readingState(section, passages)
  if (state.done) return results
  const last = passages[passages.length - 1]
  if (last && last.rung === state.rung && (last.answers || []).length < last.total) return results // already open
  passages.push({ rung: state.rung, lesson: state.lesson, total, answers: [] })
  return withSection(results, section.id, { answers: passages, done: total === 0 && readingState(section, passages).done })
}

export function answerReading(section, results, question, correct) {
  const passages = (sectionResult(results, section.id).answers || []).map(p => ({ ...p, answers: [...(p.answers || [])] }))
  const open = passages[passages.length - 1]
  if (!open || open.answers.length >= open.total) return results
  open.answers.push({ id: question.id || `q${open.answers.length + 1}`, type: question.type, skill: question.skill || null, correct: Boolean(correct) })
  return withSection(results, section.id, { answers: passages, done: readingState(section, passages).done })
}

export function readingSummary(section, passages = []) {
  const state = readingState(section, passages)
  const evidence = { first_try: 0, total: 0 }
  for (const p of passages) for (const a of p.answers || []) {
    if (!isEvidenceQuestion(a)) continue
    evidence.total++
    if (a.correct) evidence.first_try++
  }
  return {
    course: section.course,
    start_lesson: state.start_lesson,
    placed_rung: state.placed,
    passages: passages.map(p => { const s = passageScore(p); return { rung: p.rung, lesson: p.lesson, first_try: s.first_try, total: s.total } }),
    evidence,
  }
}

// ---- survey ----
export function answerSurvey(section, results, answers) {
  const clean = {}
  for (const q of section.questions || []) {
    const ids = new Set((q.choices || []).map(c => c.id))
    const picked = [].concat(answers?.[q.id] ?? []).filter(id => ids.has(id))
    clean[q.id] = q.multi ? [...new Set(picked)] : picked.slice(0, 1)
  }
  return withSection(results, section.id, { answers: clean, done: true })
}

// How far a run has come, to choose between the copy on this device and the saved one.
export function answersGiven(results) {
  return Object.values(results?.sections || {}).reduce((n, s) => n + (s?.done ? 1 : 0) + (Array.isArray(s?.answers)
    ? s.answers.reduce((k, a) => k + 1 + (Array.isArray(a?.answers) ? a.answers.length : 0), 0) : s?.at || 0), 0)
}

// Partway through a survey: what he picked so far and which question is next.
export const surveyProgress = (section, results, answers, at) => withSection(results, section.id, { answers, at, done: false })

// ---- The outcome for the parent ----
const RANK = { learning: 0, practicing: 1, mastered: 2 }
const better = (a, b) => (RANK[a] ?? 0) >= (RANK[b] ?? 0) ? a : b
const levelsFor = level => Object.fromEntries(Array.from({ length: MAX_LEVEL }, (_, i) => {
  const l = i + MIN_LEVEL
  return [l, level >= MAX_LEVEL || l < level ? 'mastered' : l === level ? 'practicing' : 'learning']
}))
const list = words => (words.length < 3 ? words.join(' and ') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`)
// "Animals" -> "animals", but "I love it" stays.
const lowerFirst = s => (/^I\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1))
const cap = s => s.charAt(0).toUpperCase() + s.slice(1)

// The lesson that practices a skill, from the skill map's sources: the
// highest-level practice source that names a lesson, else the first practice
// source, else the first source with a lesson. apply_placement stores it so the
// daily plan's review slot has a lesson for a skill placed as mastered before
// it ever reported results. null when the map names no lesson.
export function practiceSource(mapSkill) {
  const withLesson = (mapSkill?.sources || []).filter(s => typeof s?.course === 'string' && Number.isInteger(s.lesson_number) && s.lesson_number > 0)
  const practice = withLesson.filter(s => s.role === 'practice')
  const leveled = practice.filter(s => Number.isInteger(s.level))
  const pick = leveled.length ? leveled.reduce((a, b) => (b.level > a.level ? b : a)) : practice[0] || withLesson[0]
  return pick ? { course: pick.course, lesson_number: pick.lesson_number } : null
}

// placementOutcome(definition, results, skillMap) ->
//   { version, title, complete,
//     skills:  [{ skill, name, kind: 'ladder'|'facts'|'credited', level?, max_level?, state, levels?, start_level?, correct, asked, source? }]
//     facts:   [{ section, skill, name, total, correct, accuracy, median_ms, rating }]
//     reading: { course, start_lesson, placed_rung, passages: [{ rung, lesson, first_try, total }], evidence: { first_try, total } } | null
//     survey:  [{ id, prompt, report, answers: [{ id, label, icon }] }]
//     findings: [plain sentences for the parent] }
// A ladder at level L suggests: levels below L mastered, L practicing (the
// skill is practicing); all four levels passed suggests mastered. 0 suggests
// nothing (learning). Facts: fast -> mastered, slow -> practicing. Only
// finished sections count. skillMap is optional (names, credited_by, prereqs).
export function placementOutcome(def, results, skillMap) {
  const mapSkills = new Map((skillMap?.skills || []).map(s => [s.id, s]))
  const nameOf = id => mapSkills.get(id)?.name || id
  const skills = new Map()
  const put = entry => {
    const prev = skills.get(entry.skill)
    if (!prev || RANK[entry.state] > RANK[prev.state]) skills.set(entry.skill, prev ? { ...entry, state: better(entry.state, prev.state) } : entry)
  }
  const facts = []
  let reading = null
  const survey = []
  const ladders = []
  for (const section of def?.sections || []) {
    const r = sectionResult(results, section.id)
    if (!r.done) continue
    if (section.kind === 'facts') {
      const summary = { ...factsSummary(section, r.answers || []), name: nameOf(section.skill) }
      facts.push(summary)
      const state = summary.rating === 'fast' ? 'mastered' : summary.rating === 'slow' ? 'practicing' : 'learning'
      put({ skill: section.skill, name: summary.name, kind: 'facts', state, correct: summary.correct, asked: summary.total })
    } else if (section.kind === 'skill_ladder') {
      const answers = r.answers || []
      const st = ladderState(section, answers)
      const level = st.result
      const state = level >= MAX_LEVEL ? 'mastered' : level >= MIN_LEVEL ? 'practicing' : 'learning'
      const entry = { skill: section.skill, name: nameOf(section.skill), kind: 'ladder', level, max_level: MAX_LEVEL, state,
        levels: levelsFor(level), start_level: Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, level || MIN_LEVEL)),
        correct: answers.filter(a => a.correct).length, asked: answers.length }
      put(entry)
      ladders.push(entry)
    } else if (section.kind === 'reading_ladder') {
      reading = readingSummary(section, r.answers || [])
    } else if (section.kind === 'survey') {
      for (const q of section.questions || []) {
        const picked = (r.answers?.[q.id] || []).map(id => q.choices.find(c => c.id === id)).filter(Boolean)
        survey.push({ id: q.id, prompt: q.prompt, report: q.report || q.prompt, answers: picked.map(c => ({ id: c.id, label: c.label, icon: c.icon })) })
      }
    }
  }
  // Results on a skill also count for map skills that list it in credited_by.
  for (const entry of [...skills.values()]) {
    if (entry.kind === 'credited' || entry.state === 'learning') continue
    for (const s of mapSkills.values()) {
      if ((s.credited_by || []).includes(entry.skill) && !skills.has(s.id)) {
        put({ skill: s.id, name: s.name, kind: 'credited', state: entry.state === 'mastered' ? 'mastered' : 'practicing', from: entry.skill, correct: entry.correct, asked: entry.asked })
      }
    }
  }
  // A practice lesson per skill (practiceSource) for the review slot.
  const withSource = entry => {
    const source = practiceSource(mapSkills.get(entry.skill))
    return source ? { ...entry, source } : entry
  }
  return {
    version: 1,
    title: def?.title || 'Check-up',
    complete: isComplete(def, results),
    skills: [...skills.values()].map(withSource),
    facts,
    reading,
    survey,
    findings: findingsFor({ ladders, facts, reading, survey, mapSkills }),
  }
}

function findingsFor({ ladders, facts, reading, survey, mapSkills }) {
  const out = []
  if (reading) {
    const read = reading.passages.filter(p => p.total).map(p => `passage ${p.lesson}: ${p.first_try} of ${p.total}`)
    out.push(`Reading: start at passage ${reading.start_lesson}${read.length ? ` (first-try answers, ${read.join('; ')})` : ''}.`)
    const e = reading.evidence
    if (e.total) {
      out.push(e.first_try / e.total >= READING_UP
        ? `Answers evidence questions right on the first try ${e.first_try} times out of ${e.total}: finding the proof in the text is a strength.`
        : `Answers evidence questions right on the first try ${e.first_try} times out of ${e.total}: keep practicing finding the proof sentence.`)
    }
  }
  const byRating = rating => facts.filter(f => f.rating === rating).map(f => phraseFor(f.skill))
  if (byRating('fast').length) out.push(`Facts accurate and fast: ${list(byRating('fast'))}.`)
  if (byRating('slow').length) out.push(`Facts accurate but slow: ${list(byRating('slow'))}. Daily Math Facts sets will build speed.`)
  if (byRating('needs_work').length) out.push(`Facts that need work: ${list(byRating('needs_work'))}.`)

  // Math ladders: "Solid on X. Start Y lessons." when a skill that builds on a
  // solid one was not passed, then the rest grouped.
  const used = new Set()
  for (const l of ladders) {
    if (l.level < 3 || used.has(l.skill)) continue
    const nextSkill = ladders.find(n => n.level === 0 && !used.has(n.skill) && (mapSkills.get(n.skill)?.prereqs || []).includes(l.skill))
    if (!nextSkill) continue
    used.add(l.skill); used.add(nextSkill.skill)
    out.push(`Solid on ${phraseFor(l.skill)}. Start ${LESSON_WORDS[nextSkill.skill] || phraseFor(nextSkill.skill)} lessons.`)
  }
  const rest = ladders.filter(l => !used.has(l.skill))
  const solid = rest.filter(l => l.level >= 3).map(l => phraseFor(l.skill))
  const partway = rest.filter(l => l.level >= 1 && l.level < 3)
  const notYet = rest.filter(l => l.level === 0).map(l => phraseFor(l.skill))
  if (solid.length) out.push(`Solid on ${list(solid)}.`)
  for (const at of [2, 1]) {
    const here = partway.filter(l => l.level === at).map(l => phraseFor(l.skill))
    if (here.length) out.push(`Partway, level ${at} of ${MAX_LEVEL}: ${list(here)}. Practice starts at level ${at}.`)
  }
  if (notYet.length) out.push(`Not yet: ${list(notYet)}. These start from the first lesson.`)
  for (const q of survey) if (q.answers.length) out.push(`${cap(q.report)}: ${list(q.answers.map(a => lowerFirst(a.label)))}.`)
  return out
}
