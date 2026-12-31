// All inputs belong to the one selected learner. Recommendations never
// change skill state, the plan, awards, or whether a lesson is available.
import { addDays, GOOD_PCT, isReviewDue, REVIEW_PASS_PCT, SKILL_ID } from './skills.js'

const dateOnly = day => typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
  && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day)
const ranks = ['model', 'recall', 'practice', 'explain']

function evidence(skill, record, today) {
  if (!dateOnly(today) || !record || !SKILL_ID.test(skill?.id) || skill.id.length > 60) return null
  if (!skill.sources?.some(s => s.course && s.course !== 'checkups' && Number.isInteger(s.lesson_number) && s.lesson_number > 0)) return null
  if (record.state === 'mastered') {
    return dateOnly(record.next_review) && isReviewDue(record, today)
      ? { approach: 'recall', due: record.next_review } : null
  }
  if (!['learning', 'practicing'].includes(record.state) || !Array.isArray(record.sessions)) return null
  const first = addDays(today, -6)
  let correct = 0, attempts = 0
  const days = new Set()
  for (const s of record.sessions) {
    if (!dateOnly(s?.day) || s.day < first || s.day > today) continue
    if (!Number.isInteger(s.correct) || !Number.isInteger(s.attempts) || s.attempts < 1 || s.attempts > 200
      || s.correct < 0 || s.correct > s.attempts) continue
    days.add(s.day)
    correct += s.correct
    attempts += s.attempts
  }
  // Replaying several sets in a single sitting is not evidence across days.
  if (attempts < 6 || days.size < 2) return null
  const percentage = 100 * correct / attempts
  const approach = percentage < REVIEW_PASS_PCT ? 'model' : percentage >= GOOD_PCT ? 'explain' : 'practice'
  return { approach, percentage, correct, attempts, days: days.size }
}

// For a trusted skill selected from the curriculum. No free text or
// assessment data, and no student identifiers, history, or scores.
export function cueForSkill(skill, record, today) {
  const result = evidence(skill, record, today)
  return result ? { skillId: skill.id, approach: result.approach } : null
}

export const learnerPrompt = {
  model: 'Try one example together. Then try a new one on your own.',
  recall: 'Can you remember how to do it? Try first, then check.',
  practice: 'Say the first step out loud. What comes next?',
  explain: 'Try teaching this to someone. Can you show another way?',
}

export function practiceIdeas(map, progress, today, available = () => true) {
  if (!progress) return []
  const ideas = []
  for (const skill of map?.skills || []) {
    const result = evidence(skill, progress[skill.id], today)
    if (result && available(skill)) ideas.push({ skill, result })
  }
  return ideas.sort(({ result: a }, { result: b }) =>
    ranks.indexOf(a.approach) - ranks.indexOf(b.approach)
    || (a.due ? a.due.localeCompare(b.due) : a.percentage - b.percentage)
  ).slice(0, 3).map(({ skill, result: r }) => ({
    id: skill.id, name: skill.name, approach: r.approach,
    reason: r.due ? 'Scheduled review due' : `${r.correct} of ${r.attempts} across ${r.days} days`,
  }))
}
