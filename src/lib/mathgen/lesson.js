import { hasSkill } from './index.js'
import { MIN_LEVEL, MAX_LEVEL } from './item.js'

// The skill_practice lesson content:
//   { "type": "skill_practice", "title": "...", "skill": "add2.regroup", "level": 2, "questions": 10 }
// or a mixed review set:
//   { "type": "skill_practice", "title": "...", "skills": ["pv.compare", { "skill": "time.read", "level": 3 }],
//     "level": 2, "questions": 12 }
// A bare string in `skills` uses the top-level `level`.
export const DEFAULT_QUESTIONS = 10
export const MAX_QUESTIONS = 30

// The (skill, level) pairs a lesson asks for, split into the ones this build
// can generate and the ones it cannot (newer content on an older app).
export function lessonEntries(content) {
  const fallback = Number.isInteger(content?.level) ? content.level : MIN_LEVEL
  const raw = Array.isArray(content?.skills) && content.skills.length ? content.skills
    : content?.skill ? [content.skill] : []
  const entries = raw.map((e) => (typeof e === 'string' ? { skill: e, level: fallback } : { skill: e?.skill, level: e?.level ?? fallback }))
  const levelOk = (l) => Number.isInteger(l) && l >= MIN_LEVEL && l <= MAX_LEVEL
  return {
    ready: entries.filter((e) => hasSkill(e.skill) && levelOk(e.level)),
    unknown: entries.filter((e) => !hasSkill(e.skill) || !levelOk(e.level)),
  }
}

export function questionCount(content) {
  const n = Number(content?.questions)
  return Number.isInteger(n) && n > 0 ? Math.min(n, MAX_QUESTIONS) : DEFAULT_QUESTIONS
}

// Problems for the content tests; an empty list means the lesson is good.
export function validateLesson(content) {
  const errors = []
  if (content?.type !== 'skill_practice') errors.push('type must be skill_practice')
  if (typeof content?.title !== 'string' || !content.title.trim()) errors.push('needs a kid-facing title')
  if (!content?.skill && !(Array.isArray(content?.skills) && content.skills.length)) errors.push('needs skill or skills')
  if (content?.skill && content?.skills) errors.push('use skill or skills, not both')
  const { unknown } = lessonEntries(content || {})
  for (const e of unknown) errors.push(`no generator for ${e.skill} at level ${e.level}`)
  if (content?.questions !== undefined && (!Number.isInteger(content.questions) || content.questions < 1 || content.questions > MAX_QUESTIONS)) {
    errors.push(`questions must be 1 to ${MAX_QUESTIONS}`)
  }
  return errors
}
