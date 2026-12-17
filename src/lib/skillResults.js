// Lesson summaries -> skill results for recordSkillResults()
// ([{ skill, correct, attempts }], docs/SKILLS.md). Pure, so the rules are
// unit tested (tests/skill-results.test.js). `correct` counts questions right
// the first time; `attempts` counts questions asked, once each, even when a
// missed one came back. Entries without a skill id report nothing.
// Reading passages and Math Facts sets have theirs in skills.js
// (readingSkillResults, factSkillResults).

// [{ skill, firstTry }] -> one entry per skill, in first-seen order.
export function tallyFirstTries(answers) {
  const totals = new Map()
  for (const a of Array.isArray(answers) ? answers : []) {
    if (!a || typeof a.skill !== 'string' || !a.skill) continue
    const t = totals.get(a.skill) || { skill: a.skill, correct: 0, attempts: 0 }
    t.attempts++
    if (a.firstTry === true) t.correct++
    totals.set(a.skill, t)
  }
  return [...totals.values()]
}

// skill_practice: createSkillSession().summary().bySkill is
// { [skill]: { total, firstTry, misses } }, keyed by generator skill id.
export const skillPracticeResults = summary => Object.entries(summary?.bySkill || {})
  .filter(([skill, s]) => skill && Number.isInteger(s?.total) && s.total > 0)
  .map(([skill, s]) => ({ skill, correct: Math.min(s.firstTry || 0, s.total), attempts: s.total }))

// word_work: the skill one answer practises. A spell or build word may carry
// its own skill ("spell.hfw" inside a spell.pattern list); otherwise the
// activity's skill.
export function wordWorkSkillFor(activity, word) {
  const own = Array.isArray(activity?.words) ? activity.words.find(w => w?.word === word)?.skill : undefined
  return typeof own === 'string' && own ? own : activity?.skill || null
}

// word_work: createTracker().summary().results is { key: { kind, word, skill, correct, misses } },
// one entry per question with `correct` = right the first time.
export const wordWorkSkillResults = summary => tallyFirstTries(
  Object.values(summary?.results || {}).map(r => ({ skill: r?.skill, firstTry: r?.correct === true })))

// quiz_game: QuestionRound's per-question answers [{ skill, firstTry }]
// (grammar rounds carry `skill`; Spanish rounds have none and report nothing).
export const quizSkillResults = answers => tallyFirstTries(answers)

// Kid visual lessons: firstTries is { [stepIndex]: boolean }, the first answer
// given on each quiz or number step this visit. Steps with a skill count;
// steps never answered (resumed past them) are left out.
export function kidLessonSkillResults(steps, firstTries) {
  const answers = []
  for (const [index, firstTry] of Object.entries(firstTries || {})) {
    const step = Array.isArray(steps) ? steps[Number(index)] : null
    if (!step || (step.type !== 'quiz' && step.type !== 'number')) continue
    answers.push({ skill: step.skill, firstTry })
  }
  return tallyFirstTries(answers)
}
