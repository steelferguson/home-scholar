// Shared mastery cases: tests/skills.test.js checks the expected states with
// src/lib/skills.js, and tests/skills-db.mjs runs the same steps through the
// SQL skill_step() and checks every record matches the JS one.
// Each step is one session: { day, correct, attempts }. `expect` is the state
// after each step.
export const CASES = [
  {
    name: 'session rule: three good days master; same day counts once',
    skill: 'facts.add.within20',
    steps: [
      { day: '2027-01-04', correct: 9, attempts: 10 },
      { day: '2027-01-04', correct: 10, attempts: 10 },
      { day: '2027-01-05', correct: 17, attempts: 20 },
      { day: '2027-01-06', correct: 6, attempts: 7 },
    ],
    expect: ['practicing', 'practicing', 'practicing', 'mastered'],
  },
  {
    name: 'session rule: too few questions or below 85 percent do not count',
    skill: 'pv.read',
    steps: [
      { day: '2027-01-04', correct: 4, attempts: 4 },
      { day: '2027-01-05', correct: 8, attempts: 10 },
      { day: '2027-01-06', correct: 4, attempts: 4 },
      { day: '2027-01-07', correct: 6, attempts: 6 },
      { day: '2027-01-08', correct: 17, attempts: 20 },
      { day: '2027-01-11', correct: 5, attempts: 5 },
    ],
    expect: ['learning', 'learning', 'learning', 'practicing', 'practicing', 'mastered'],
  },
  {
    name: 'window rule: reading skills gather 12 questions over 3 days',
    skill: 'comp.evidence',
    steps: [
      { day: '2027-01-04', correct: 2, attempts: 2 },
      { day: '2027-01-04', correct: 3, attempts: 3 },
      { day: '2027-01-05', correct: 2, attempts: 3 },
      { day: '2027-01-05', correct: 3, attempts: 3 },
      { day: '2027-01-06', correct: 1, attempts: 1 },
    ],
    expect: ['practicing', 'practicing', 'practicing', 'practicing', 'mastered'],
  },
  {
    name: 'window rule: a miss in the window keeps it under 85 percent until it slides out',
    skill: 'comp.inference',
    steps: [
      { day: '2027-01-04', correct: 0, attempts: 2 },
      { day: '2027-01-05', correct: 1, attempts: 2 },
      { day: '2027-01-06', correct: 4, attempts: 4 },
      { day: '2027-01-07', correct: 4, attempts: 4 },
      { day: '2027-01-08', correct: 4, attempts: 4 },
      { day: '2027-01-11', correct: 2, attempts: 2 },
    ],
    expect: ['learning', 'learning', 'practicing', 'practicing', 'mastered', 'mastered'],
  },
  {
    name: 'reviews: due after 3 days; passing moves to 7 then 21 then 60; a missed review goes back to practicing',
    skill: 'facts.sub.within10',
    steps: [
      { day: '2027-01-04', correct: 10, attempts: 10 },
      { day: '2027-01-05', correct: 10, attempts: 10 },
      { day: '2027-01-06', correct: 10, attempts: 10 }, // mastered, review 2027-01-09
      { day: '2027-01-07', correct: 0, attempts: 10 }, // before the review date: counts only
      { day: '2027-01-09', correct: 2, attempts: 3 }, // review gathering (3 < 4)
      { day: '2027-01-09', correct: 3, attempts: 3 }, // 5 of 6: passed, next in 7 days
      { day: '2027-01-16', correct: 4, attempts: 4 }, // passed, next in 21 days
      { day: '2027-02-06', correct: 4, attempts: 5 }, // passed (80 percent), next in 60
      { day: '2027-04-07', correct: 5, attempts: 5 }, // passed, stays at 60
      { day: '2027-06-06', correct: 2, attempts: 5 }, // missed: practicing, sessions cleared
      { day: '2027-06-07', correct: 5, attempts: 5 },
    ],
    expect: ['practicing', 'practicing', 'mastered', 'mastered', 'mastered', 'mastered', 'mastered', 'mastered', 'mastered', 'practicing', 'practicing'],
    reviews: [null, null, '2027-01-09', '2027-01-09', '2027-01-09', '2027-01-16', '2027-02-06', '2027-04-07', '2027-06-06', null, null],
  },
  {
    name: 'times facts use the window rule',
    skill: 'facts.mult.7',
    steps: [
      { day: '2027-03-01', correct: 2, attempts: 2 },
      { day: '2027-03-02', correct: 5, attempts: 5 },
      { day: '2027-03-03', correct: 5, attempts: 5 },
    ],
    expect: ['practicing', 'practicing', 'mastered'],
  },
]

// Deterministic pseudo-random sessions for parity runs (mulberry32).
export function randomCases(count, seed = 7) {
  let t = seed
  const rand = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296 }
  const skills = ['facts.add.within10', 'comp.evidence', 'pv.compare', 'lit.theme', 'facts.div.4']
  const cases = []
  for (let c = 0; c < count; c++) {
    let day = Date.UTC(2027, 0, 4)
    const steps = []
    for (let i = 0, n = 5 + Math.floor(rand() * 25); i < n; i++) {
      day += Math.floor(rand() * 3) * 86400000 * (rand() < 0.2 ? 8 : 1)
      const attempts = 1 + Math.floor(rand() * (rand() < 0.5 ? 3 : 20))
      const correct = rand() < 0.7 ? attempts - Math.floor(rand() * 2 * (attempts > 1 ? 1 : 0)) : Math.floor(rand() * (attempts + 1))
      steps.push({ day: new Date(day).toISOString().slice(0, 10), correct: Math.max(0, Math.min(attempts, correct)), attempts })
    }
    cases.push({ name: `random ${c}`, skill: skills[c % skills.length], steps })
  }
  return cases
}
