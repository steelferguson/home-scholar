// Skill map and mastery rules (SECOND_GRADE_PLAN.md section 6.1). Pure
// functions so the rules can be unit tested. scripts/setup_skills.sql applies
// the same rule in the database (skill_step()); tests/skills-db.mjs checks the
// two agree on a shared set of cases. Change both together.
//
// A progress record per child and skill (one skill_progress row):
//   { state: 'learning' | 'practicing' | 'mastered',
//     sessions: [{ day, correct, attempts }]   recent sessions, oldest first, at most KEEP_SESSIONS
//     correct_count, attempt_count             lifetime first-try totals
//     mastered_at, last_practiced, next_review 'YYYY-MM-DD' school days (Chicago) or null
//     review_step                              0..3, index into REVIEW_DAYS
//     review_correct, review_attempts }        results gathered for the review that is due
// 'locked' is never stored: it is worked out from the map (prerequisites).

export const SUBJECTS = ['math', 'reading', 'words', 'grammar', 'writing', 'science', 'social']
export const STATES = ['locked', 'learning', 'practicing', 'mastered']
export const SOURCE_ROLES = ['concept', 'practice']

export const GOOD_PCT = 85 // first-try accuracy that counts as a good session
export const SESSION_MIN = 5 // questions on one skill for a session to count (session rule)
export const SESSIONS_NEEDED = 3 // good sessions on different school days to master (session rule)
export const WINDOW_ATTEMPTS = 12 // window rule: the latest sessions holding at least this many questions...
export const WINDOW_DAYS = 3 // ...on at least this many school days, at GOOD_PCT or better
export const REVIEW_DAYS = [3, 7, 21, 60] // days after mastery, then after each passed review
export const REVIEW_PASS_PCT = 70 // below this a review is missed: back to practicing
export const REVIEW_MIN = 4 // questions gathered before a review is judged
export const KEEP_SESSIONS = 20

// Skills with sets of five or more questions use the session rule: three
// sessions on different school days at 85 percent or better. Skills that come
// up once or twice per lesson (reading passages, grammar, concept lessons, and
// times and divide facts, which a mixed set spreads thin) use the window rule.
export const SESSION_PREFIXES = ['facts.add.', 'facts.sub.', 'facts.strategy.', 'pv.', 'add2.', 'sub2.', 'alg.', 'wp.',
  'time.', 'money.', 'meas.', 'data.', 'frac.', 'geo.', 'spell.', 'phon.', 'fin.']
export const ruleFor = skillId => SESSION_PREFIXES.some(prefix => String(skillId).startsWith(prefix)) ? 'session' : 'window'

export const SKILL_ID = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+){1,4}$/
const ALIAS_ID = /^[a-z][a-z0-9_-]*(\.[a-z0-9_-]+){1,4}$/
const EM_DASH = '\u2014'

// ---- Dates (school days on the Chicago clock, like src/lib/wallet.js) ----
export function chicagoDate(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
}
export function addDays(day, days) {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

// ---- The mastery state machine ----
export const emptyRecord = () => ({
  state: 'learning', sessions: [], correct_count: 0, attempt_count: 0,
  mastered_at: null, last_practiced: null, next_review: null, review_step: 0, review_correct: 0, review_attempts: 0,
})
const good = (correct, attempts) => attempts > 0 && correct * 100 >= GOOD_PCT * attempts

// Session rule: good sessions (SESSION_MIN+ questions, GOOD_PCT+) on SESSIONS_NEEDED different days.
export function goodDays(sessions) {
  return new Set(sessions.filter(s => s.attempts >= SESSION_MIN && good(s.correct, s.attempts)).map(s => s.day)).size
}
// Window rule: walk back from the newest session until the run holds
// WINDOW_ATTEMPTS questions on WINDOW_DAYS days; mastered if that run is good.
export function windowResult(sessions) {
  let correct = 0, attempts = 0
  const days = new Set()
  for (let i = sessions.length - 1; i >= 0; i--) {
    correct += sessions[i].correct; attempts += sessions[i].attempts; days.add(sessions[i].day)
    if (attempts >= WINDOW_ATTEMPTS && days.size >= WINDOW_DAYS) return { full: true, good: good(correct, attempts) }
  }
  return { full: false, good: false }
}
export function isMasteredBy(sessions, rule) {
  return rule === 'session' ? goodDays(sessions) >= SESSIONS_NEEDED : windowResult(sessions).good
}
// Practicing: at least one good session (session rule: with SESSION_MIN+ questions).
export function isPracticingBy(sessions, rule) {
  return sessions.some(s => (rule === 'window' || s.attempts >= SESSION_MIN) && good(s.correct, s.attempts))
}

// One session's first-try results for one skill on a school day -> the new record.
export function applySession(prev, { correct, attempts }, day, rule) {
  const rec = { ...emptyRecord(), ...(prev || {}) }
  rec.sessions = Array.isArray(rec.sessions) ? rec.sessions.slice() : []
  rec.correct_count += correct
  rec.attempt_count += attempts
  rec.last_practiced = day
  if (rec.state === 'mastered') {
    // Before the review date, practice keeps counts only. Once due, results
    // gather until REVIEW_MIN questions, then the review is judged.
    if (rec.next_review && day >= rec.next_review) {
      rec.review_correct += correct
      rec.review_attempts += attempts
      if (rec.review_attempts >= REVIEW_MIN) {
        if (rec.review_correct * 100 >= REVIEW_PASS_PCT * rec.review_attempts) {
          rec.review_step = Math.min(rec.review_step + 1, REVIEW_DAYS.length - 1)
          rec.next_review = addDays(day, REVIEW_DAYS[rec.review_step])
        } else {
          Object.assign(rec, { state: 'practicing', sessions: [], mastered_at: null, next_review: null, review_step: 0 })
        }
        rec.review_correct = 0
        rec.review_attempts = 0
      }
    }
    return rec
  }
  rec.sessions = [...rec.sessions, { day, correct, attempts }].slice(-KEEP_SESSIONS)
  if (isMasteredBy(rec.sessions, rule)) {
    Object.assign(rec, { state: 'mastered', mastered_at: day, review_step: 0, next_review: addDays(day, REVIEW_DAYS[0]), review_correct: 0, review_attempts: 0 })
  } else if (rec.state === 'learning' && isPracticingBy(rec.sessions, rule)) rec.state = 'practicing'
  return rec
}

// Results as the RPC takes them: valid entries only, one per skill (summed).
// Same filter as record_skill_results(): ids like "comp.inference", whole
// numbers, 1 to 200 attempts, 0 to attempts correct.
export function sanitizeResults(results) {
  const merged = new Map()
  for (const r of Array.isArray(results) ? results : []) {
    if (!r || typeof r.skill !== 'string' || r.skill.length > 60 || !SKILL_ID.test(r.skill)) continue
    const { correct, attempts } = r
    if (!Number.isInteger(attempts) || !Number.isInteger(correct) || attempts < 1 || attempts > 200 || correct < 0 || correct > attempts) continue
    const sum = merged.get(r.skill) || { skill: r.skill, correct: 0, attempts: 0 }
    sum.correct += correct; sum.attempts += attempts
    merged.set(r.skill, sum)
  }
  return [...merged.values()].sort((a, b) => (a.skill < b.skill ? -1 : a.skill > b.skill ? 1 : 0))
}

// Applies one lesson's results to a progress map { skillId: record }.
export function recordResults(progress, results, day) {
  const next = { ...progress }
  for (const r of sanitizeResults(results)) next[r.skill] = applySession(next[r.skill], r, day, ruleFor(r.skill))
  return next
}

// ---- The map ----
export const skillIndex = map => new Map((map?.skills || []).map(skill => [skill.id, skill]))

// Every id content may use (map ids and aliases) -> the map skill ids it
// stands for. A map id stands for itself; an alias can stand for several
// skills ("facts.mult.2-5-10").
export function skillOwners(map) {
  const owners = new Map()
  for (const skill of map?.skills || []) owners.set(skill.id, [skill.id])
  for (const skill of map?.skills || []) for (const alias of skill.aliases || []) {
    if (owners.get(alias)?.[0] === alias) continue // a map id wins over an alias
    owners.set(alias, [...owners.get(alias) || [], skill.id])
  }
  return owners
}

// Lesson results may name an alias (an id used in content, such as
// "mult.concept.equal-groups") or a skill that also credits others
// (credited_by). Returns results on canonical ids; unknown ids pass through.
export function expandResults(map, results) {
  const owners = skillOwners(map)
  const creditors = new Map()
  for (const skill of map?.skills || []) {
    for (const from of skill.credited_by || []) creditors.set(from, [...creditors.get(from) || [], skill.id])
  }
  const out = []
  for (const r of Array.isArray(results) ? results : []) {
    if (!r || typeof r.skill !== 'string') continue
    const targets = new Set(owners.get(r.skill) || [r.skill])
    for (const id of [...targets]) for (const extra of creditors.get(id) || []) targets.add(extra)
    for (const id of targets) out.push({ skill: id, correct: r.correct, attempts: r.attempts })
  }
  return out
}

// Problems with a map, as messages. Empty means valid.
export function validateSkillMap(map) {
  const errors = []
  const add = message => errors.push(message)
  if (!map || !Array.isArray(map.skills) || !Array.isArray(map.units)) return ['map needs skills and units lists']
  if (JSON.stringify(map).includes(EM_DASH)) add('no em dashes')
  const index = new Map()
  for (const skill of map.skills) {
    const at = `skill ${skill?.id}`
    if (typeof skill?.id !== 'string' || !SKILL_ID.test(skill.id)) { add(`${at}: bad id`); continue }
    if (index.has(skill.id)) add(`${at}: duplicate id`)
    index.set(skill.id, skill)
    if (typeof skill.name !== 'string' || !skill.name.trim() || skill.name.length > 32) add(`${at}: name must be 1 to 32 letters`)
    if (typeof skill.description !== 'string' || !skill.description.trim()) add(`${at}: needs a description`)
    if (!SUBJECTS.includes(skill.subject)) add(`${at}: unknown subject ${skill.subject}`)
    if (typeof skill.strand !== 'string' || !skill.strand) add(`${at}: needs a strand`)
    if (!Array.isArray(skill.prereqs)) add(`${at}: prereqs must be a list`)
    if (!Array.isArray(skill.sources)) add(`${at}: sources must be a list`)
    for (const source of skill.sources || []) {
      if (!SOURCE_ROLES.includes(source.role)) add(`${at}: source role must be concept or practice`)
      const lesson = typeof source.course === 'string' && Number.isInteger(source.lesson_number) && source.lesson_number >= 1
      const generator = typeof source.generator === 'string' && Number.isInteger(source.level) && source.level >= 1 && source.level <= 4
      if (!lesson && !generator) add(`${at}: a source needs {course, lesson_number} or {generator, level}`)
    }
    for (const alias of skill.aliases || []) if (!ALIAS_ID.test(alias)) add(`${at}: bad alias ${alias}`)
  }
  for (const skill of map.skills) {
    for (const id of skill.prereqs || []) {
      if (!index.has(id)) add(`skill ${skill.id}: unknown prereq ${id}`)
      if (id === skill.id) add(`skill ${skill.id}: is its own prereq`)
    }
    for (const alias of skill.aliases || []) if (index.has(alias)) add(`skill ${skill.id}: alias ${alias} is a skill id`)
    for (const id of skill.credited_by || []) if (!index.has(id)) add(`skill ${skill.id}: credited_by unknown skill ${id}`)
  }
  // Cycles: depth-first walk over prerequisites.
  const mark = new Map()
  const visit = (id, trail) => {
    if (mark.get(id) === 'done' || !index.has(id)) return
    if (mark.get(id) === 'open') { add(`prereq cycle: ${[...trail, id].join(' -> ')}`); return }
    mark.set(id, 'open')
    for (const next of index.get(id).prereqs || []) visit(next, [...trail, id])
    mark.set(id, 'done')
  }
  for (const id of index.keys()) visit(id, [])
  // Units: every skill in exactly one unit of its subject; prereqs in the
  // same subject come earlier on the path.
  const unitOf = new Map()
  const unitIds = new Set()
  for (const unit of map.units) {
    if (!unit?.id || unitIds.has(unit.id)) add(`unit ${unit?.id}: missing or duplicate id`)
    unitIds.add(unit?.id)
    if (!SUBJECTS.includes(unit?.subject)) add(`unit ${unit?.id}: unknown subject`)
    if (typeof unit?.title !== 'string' || !unit.title) add(`unit ${unit?.id}: needs a title`)
    for (const id of unit?.skills || []) {
      if (!index.has(id)) add(`unit ${unit.id}: unknown skill ${id}`)
      else if (index.get(id).subject !== unit.subject) add(`unit ${unit.id}: ${id} is a ${index.get(id).subject} skill`)
      if (unitOf.has(id)) add(`skill ${id}: in two units`)
      unitOf.set(id, unit.id)
    }
  }
  for (const id of index.keys()) if (!unitOf.has(id)) add(`skill ${id}: in no unit`)
  for (const subject of SUBJECTS) {
    const order = pathOrder(map, subject)
    const pos = new Map(order.map((id, i) => [id, i]))
    for (const id of order) for (const pre of index.get(id)?.prereqs || []) {
      if (pos.has(pre) && pos.get(pre) > pos.get(id)) add(`skill ${id}: prereq ${pre} comes later on the path`)
    }
  }
  return errors
}

// Skill ids of a subject in path order (units in map order).
export const pathOrder = (map, subject) => (map?.units || []).filter(unit => unit.subject === subject).flatMap(unit => unit.skills || [])

// ---- What the path shows ----
const atLeastPracticing = rec => rec?.state === 'practicing' || rec?.state === 'mastered'

// available(skill) says whether a skill can be practiced now (it has a lesson
// that exists). Prerequisites that are not available never lock anything, so
// a course that is not built yet cannot block the path. With open: true
// (progress could not be loaded) nothing is locked.
export function skillState(map, progress, skillId, { available = () => true, open = false } = {}) {
  const rec = progress?.[skillId]
  if (rec?.state && STATES.includes(rec.state)) return rec.state
  if (open) return 'learning'
  const index = skillIndex(map)
  const skill = index.get(skillId)
  const blocked = (skill?.prereqs || []).some(id => index.has(id) && available(index.get(id)) && !atLeastPracticing(progress?.[id]))
  return blocked ? 'locked' : 'learning'
}

// Prerequisites still to reach practicing before a skill opens.
export function missingPrereqs(map, progress, skillId, { available = () => true } = {}) {
  const index = skillIndex(map)
  return (index.get(skillId)?.prereqs || []).filter(id => index.has(id) && available(index.get(id)) && !atLeastPracticing(progress?.[id]))
}

export const isReviewDue = (rec, today) => rec?.state === 'mastered' && Boolean(rec.next_review) && rec.next_review <= today

// Mastered skills due for review today, oldest due first, then path order.
export function dueForReview(map, progress, today) {
  const order = new Map(SUBJECTS.flatMap(subject => pathOrder(map, subject)).map((id, i) => [id, i]))
  return (map?.skills || []).filter(skill => isReviewDue(progress?.[skill.id], today))
    .sort((a, b) => progress[a.id].next_review.localeCompare(progress[b.id].next_review) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    .map(skill => skill.id)
}

// The node the path highlights: the first open skill (learning or practicing)
// in path order that can be practiced; when every one is done, the oldest
// review that is due; otherwise null.
export function nextUp(map, progress, today, { subject, available = () => true, open = false } = {}) {
  const index = skillIndex(map)
  const subjects = subject ? [subject] : SUBJECTS
  for (const s of subjects) for (const id of pathOrder(map, s)) {
    const skill = index.get(id)
    if (!skill || !available(skill)) continue
    const state = skillState(map, progress, id, { available, open })
    if (state === 'learning' || state === 'practicing') return id
  }
  return dueForReview(map, progress, today).find(id => subjects.includes(index.get(id)?.subject) && available(index.get(id))) || null
}

// How far a skill is toward mastery, 0 to 1, for the progress ring.
export function masteryProgress(rec, rule) {
  if (!rec) return 0
  if (rec.state === 'mastered') return 1
  const sessions = rec.sessions || []
  if (rule === 'session') return Math.min(1, goodDays(sessions) / SESSIONS_NEEDED)
  const attempts = sessions.reduce((sum, s) => sum + s.attempts, 0)
  const days = new Set(sessions.map(s => s.day)).size
  return Math.min(1, attempts / WINDOW_ATTEMPTS, days / WINDOW_DAYS)
}

// ---- Turning lesson summaries into results ----

// Reading passage summary (src/lib/reading.js summarize): first try per skill.
export const readingSkillResults = summary => Object.entries(summary?.bySkill || {})
  .filter(([skill]) => skill !== 'unknown')
  .map(([skill, s]) => ({ skill, correct: s.firstTry, attempts: s.total }))

// The facts.* skills one Math Facts key counts toward. Content is the set's
// JSON: `tables` keeps times and divide facts on the tables the set is about.
export function factSkillsForKey(key, content = {}) {
  const tables = Array.isArray(content.tables) && content.tables.length ? content.tables : null
  const table = n => (tables ? tables.includes(n) : n >= 2 && n <= 10)
  let m
  if ((m = /^(\d+)\+(\d+)$/.exec(key))) return [Number(m[1]) + Number(m[2]) <= 10 ? 'facts.add.within10' : 'facts.add.within20']
  if ((m = /^(\d+)-(\d+)$/.exec(key))) return [Number(m[1]) <= 10 ? 'facts.sub.within10' : 'facts.sub.within20']
  if ((m = /^(\d+)x(\d+)$/.exec(key))) return [...new Set([Number(m[1]), Number(m[2])].filter(table))].map(n => `facts.mult.${n}`)
  if ((m = /^(\d+)\/(\d+)$/.exec(key))) return table(Number(m[2])) ? [`facts.div.${Number(m[2])}`] : []
  return []
}

// Math Facts set summary (createSession().summary(): results keyed by fact,
// correct = right the first time) -> results per facts.* skill, plus the
// set's strategy skill for the whole set.
export function factSkillResults(content, summary) {
  const totals = new Map()
  const add = (skill, correct) => {
    const t = totals.get(skill) || { skill, correct: 0, attempts: 0 }
    t.attempts++; if (correct) t.correct++
    totals.set(skill, t)
  }
  const entries = Object.entries(summary?.results || {})
  for (const [key, entry] of entries) for (const skill of factSkillsForKey(key, content || {})) add(skill, entry.correct)
  if (content?.strategy && SKILL_ID.test(`facts.strategy.${content.strategy}`)) for (const [, entry] of entries) add(`facts.strategy.${content.strategy}`, entry.correct)
  return [...totals.values()]
}

// Generator sources ({generator, level}) become playable once a skill_practice
// lesson exists for them. lessons: [{ course, lesson_number, content }] with
// content {type: "skill_practice", skill, level}. Returns a new map whose
// matching sources carry course and lesson_number (scripts/link_content_sources.mjs).
export function linkGeneratorSources(map, lessons) {
  const byKey = new Map()
  for (const lesson of lessons) {
    const c = lesson.content
    if (c?.type !== 'skill_practice' || typeof c.skill !== 'string' || !Number.isInteger(c.level)) continue
    const key = `${c.skill}:${c.level}`
    if (!byKey.has(key)) byKey.set(key, lesson)
  }
  let linked = 0
  const skills = map.skills.map(skill => ({ ...skill, sources: skill.sources.map(source => {
    const lesson = source.generator && byKey.get(`${source.generator}:${source.level}`)
    if (!lesson || (source.course === lesson.course && source.lesson_number === lesson.lesson_number)) return source
    linked++
    return { ...source, course: lesson.course, lesson_number: lesson.lesson_number }
  }) }))
  return { map: { ...map, skills }, linked }
}

// ---- Linking content to the map (scripts/link_content_sources.mjs) ----

// Every skill id a lesson's content carries: any "skill": "<id>" string and
// any "skills": ["<id>", ...] list, at any depth (questions, steps,
// activities, words). Sorted, no repeats.
export function contentSkillIds(content) {
  const found = new Set()
  const walk = node => {
    if (Array.isArray(node)) { node.forEach(walk); return }
    if (!node || typeof node !== 'object') return
    for (const [key, value] of Object.entries(node)) {
      if (key === 'skill' && typeof value === 'string') found.add(value)
      else if (key === 'skills' && Array.isArray(value)) for (const v of value) if (typeof v === 'string') found.add(v)
      walk(value)
    }
  }
  walk(content)
  return [...found].sort()
}

// Content type -> source role: visual lessons teach (concept), every other
// kid lesson type practises.
export const sourceRoleFor = content => (content?.type === 'visual' ? 'concept' : 'practice')

// Adds a source { course, lesson_number, role } to every skill a lesson's
// content names (by id or alias), unless the skill already lists that lesson
// (a linked generator source counts). Sources stay concept first, otherwise in
// the order they were added. lessons: [{ course, lesson_number, content }],
// sorted by course then number. Returns { map, linked, unknown }, where
// unknown lists [{ id, course, lesson_number }] for ids the map does not know.
export function linkContentSources(map, lessons) {
  const owners = skillOwners(map)
  const skills = map.skills.map(skill => ({ ...skill, sources: skill.sources.slice() }))
  const byId = new Map(skills.map(skill => [skill.id, skill]))
  const unknown = []
  let linked = 0
  for (const { course, lesson_number, content } of lessons) {
    for (const id of contentSkillIds(content)) {
      const targets = owners.get(id)
      if (!targets) { unknown.push({ id, course, lesson_number }); continue }
      // A check-up measures skills; it is never a place to practise one.
      if (content?.type === 'checkpoint') continue
      for (const target of targets) {
        const skill = byId.get(target)
        if (skill.sources.some(s => s.course === course && s.lesson_number === lesson_number)) continue
        skill.sources.push({ course, lesson_number, role: sourceRoleFor(content) })
        linked++
      }
    }
  }
  const rank = source => (source.role === 'concept' ? 0 : 1)
  for (const skill of skills) skill.sources = skill.sources.map((s, i) => [s, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([s]) => s)
  return { map: { ...map, skills }, linked, unknown }
}
