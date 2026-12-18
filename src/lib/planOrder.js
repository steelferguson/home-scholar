// Where the daily plan serves a lesson inside its course (lessons.plan_order,
// set by scripts/setup_plan_order.sql; tests/plan-order.test.js checks the
// SQL table is this one). Lessons not listed keep their lesson_number as
// their place, so a value of 12.5 means "after lesson 12, before lesson 13".
// The Course page and the path stay in lesson_number order.
//
// math-practice 51 to 85 were appended after the original 50. Gap skills go
// next to the practice lessons of the same strand, at the point of the
// semester SECOND_GRADE_PLAN.md section 5 teaches them; each block review
// comes right after the last practice lesson of a skill it reviews (the
// original 1 to 50 do not follow the weeks exactly, so that is the end of
// its block in this course); the strand spirals (78 to 85) stay at the end.
// writing-2 37 to 42: the default plan has one writing day a week (18 in the
// semester), so sentence building comes in the first five writing days (37,
// 38, 39 before story prompts 1, 2, 3) and the three revising prompts are
// spread through the semester, on writing days 7, 12 and 17, each after a few
// drafts to revise. Story prompts 1 to 36 keep their own order.
// science-practice and social-practice: round N right after concept lesson
// 2N (key 2N + 0.5), so the paired slot serves two concept lessons, then a
// practice round, and the 20 concept lessons fit the semester's 36 days; a
// round never comes before the lessons that teach its skills (round N uses
// lessons 1 to N). Rounds 11 on follow once the concept course is finished.
// grammar-ideas: each concept lesson just before the first grammar-2 round
// that practises its skill (the daily plan pairs the two courses, so these
// values are on grammar-2's lesson_number scale).
// Round N of a practice course right after concept lesson 2N.
function everySecond(rounds) {
  return Object.fromEntries(Array.from({ length: rounds }, (_, i) => [i + 1, 2 * (i + 1) + 0.5]))
}

export const PLAN_ORDER = {
  'math-practice': {
    51: 22.1, // Cents Sign, after the coin lessons (weeks 13 to 14)
    52: 45.1, 53: 45.2, // dollar sign and decimal point, after Count to a Dollar
    54: 48.1, 55: 48.2, 56: 48.3, // three- and four-addend sums (weeks 17 to 18)
    57: 33.1, 58: 33.2, 59: 33.3, // estimating length, after measuring (weeks 15 to 16)
    60: 33.4, 61: 33.5, 62: 33.6, // area with squares (weeks 15 to 16)
    63: 37.1, 64: 37.2, 65: 37.3, // solid shapes, after sides and vertices
    66: 37.4, 67: 37.5, 68: 37.6, // putting shapes together and apart
    69: 35.1, 70: 35.2, 71: 35.3, // comparing fractions, after naming them
    72: 45.3, 73: 45.4, 74: 45.5, // Money Smart (economics, weeks 15 to 16)
    75: 26.5, // Review: Weeks 1 to 6 (place value, adding), once ordering numbers (25, 26) is practised
    76: 46.5, // Review: Weeks 7 to 12 (subtracting, story problems, groups), once two-step problems (46) are practised
    77: 48.9, // Review: Weeks 13 to 18, after the last new skill, before the Big Mix
  },
  'writing-2': {
    37: 0.5, 38: 1.5, 39: 2.5, // sentence building, writing days 1, 3, 5
    40: 3.5, 41: 7.5, 42: 11.5, // revising, writing days 7, 12, 17
  },
  'science-practice': everySecond(31),
  'social-practice': everySecond(33),
  'grammar-ideas': {
    1: 0.1, 2: 0.2, 6: 0.3, // sentences, end marks, capitals: round 1
    3: 1.1, // nouns: round 2
    4: 2.1, // special names: round 3
    7: 3.1, 8: 3.2, // verbs, tense: round 4
    9: 5.1, // words that match: round 6
    10: 7.1, // contractions: round 8
    11: 8.1, // adjectives: round 9
    12: 9.1, // adverbs: round 10
    15: 10.1, // pronouns: round 11
    16: 11.1, // where words: round 12
    17: 12.1, // joining words: round 13
    13: 13.1, // commas in a list: round 14
    14: 14.1, // commas in dates and letters: round 15
    5: 15.1, // one and more than one: round 16
  },
}

// A lesson's place in the plan: its plan_order, else its number.
export const planKey = (slug, number) => PLAN_ORDER[slug]?.[number] ?? number

// Lesson numbers of a course in plan order.
export const planSequence = (slug, numbers) => numbers.slice().sort((a, b) => planKey(slug, a) - planKey(slug, b) || a - b)
