// Where the daily plan serves a lesson inside its course (lessons.plan_order,
// set by scripts/setup_plan_order.sql; tests/plan-order.test.js checks the
// SQL table is this one). Lessons not listed keep their lesson_number as
// their place, so a value of 12.5 means "after lesson 12, before lesson 13".
// The Course page and the path stay in lesson_number order.
//
// The order follows the weeks of SECOND_GRADE_PLAN.md section 5, for the
// default day (DEFAULT_PLAN in dailyPlan.js), so that every second grade skill
// gets its idea lesson and then practice before the semester ends
// (tests/plan-pace.test.js walks the whole semester and checks it):
//
// math-ideas with money-smart, math-practice with math-strategies: each pair
// is one stream (config.pairs) and every lesson of it has a place here, so a
// lesson added to one of the four later must be added to the list
// (tests/plan-order.test.js fails until it is). Four idea lessons and five
// practice sets a week. Practice of a skill starts on or after the day of its
// first idea lesson; its harder levels come one to four weeks later; each
// block review comes after everything it reviews. Three strand spirals (78, 80,
// 81) bring place value, stories and groups back in the middle; the others
// close the course.
//
// writing-2: two writing days a week (36 in the semester). Sentence building
// on writing days 1, 3 and 5; the three revising prompts after a few drafts
// each. How-to, research and the letter to third grade come early enough to be
// reached; a few of the many story prompts (6, 8, 13, 15, 19, 20) go last.
//
// reading-2 with reading-stories: passages in order, except that the first
// ones on text features (60), setting, predicting and point of view (91, 94,
// 95), comparing two texts (74) and figurative language (37) come earlier than
// their number, or they would fall after May. A chapter story is five reading
// days in a row: the first one after passage 12 (once Reading Detective is
// done), then five passages between stories.
//
// science-practice and social-practice: the rounds that meet every skill
// once, each after the last idea lesson it uses, a review closing each unit.
// 36 days hold the 20 idea lessons and these 12 or 13 rounds; the other
// rounds follow in order.
//
// grammar-ideas: each concept lesson just before the first grammar-2 round
// that practises its skill (the daily plan pairs the two courses, so these
// values are on grammar-2's lesson_number scale).

// Lessons of paired courses in one line: 12 is lesson 12 of the main course,
// 'x3' is lesson 3 of its partner. Places are 0.5, 1.5, 2.5 and so on.
function inOneStream(main, partner, line) {
  const out = { [main]: {}, [partner]: {} }
  line.trim().split(/\s+/).forEach((item, i) => {
    if (item[0] === 'x') out[partner][Number(item.slice(1))] = i + 0.5
    else out[main][Number(item)] = i + 0.5
  })
  return out
}
// Practice rounds: { round: place } for the ones the semester holds, the rest
// after the 20 idea lessons, in order.
function rounds(count, placed) {
  let later = 21.5
  return Object.fromEntries(Array.from({ length: count }, (_, i) => [i + 1, placed[i + 1] ?? later++]))
}
// Chapter N of a story: five days in a row after a passage.
const stories = after => Object.fromEntries(after.flatMap((place, s) => [1, 2, 3, 4, 5].map(c => [s * 5 + c, Number((place + c / 100).toFixed(2))])))

export const PLAN_ORDER = {
  // Each line is about two school weeks.
  ...inOneStream('math-ideas', 'money-smart', `
    1 18 2 19 6 20 10 21
    22 3 8 23 4 5 7 9
    51 24 11 12 13 14 15 16
    17 52 25 26 27 28 29 30
    31 32 33 34 x1 x2 x3 x4
    x5 x6 35 36 37 38 39 40
    41 42 43 44 45 46 47 48
    49 50`),
  ...inOneStream('math-practice', 'math-strategies', `
    x1 x2 1 x3 x4 x6 x5 3 18 2
    4 25 15 x7 5 14 28 26 11 43
    75 7 13 6 16 19 9 38 12 20
    8 10 17 27 50 39 29 46 76 23
    41 42 21 24 51 22 44 78 52 80
    45 81 53 72 32 57 73 33 60 58
    36 74 63 66 34 61 37 69 64 54
    30 67 35 40 49 77 59 62 70 47
    31 55 65 68 48 71 56 79 82 83 84 85`),
  'writing-2': {
    37: 0.5, 38: 1.5, 39: 2.5, // sentence building
    40: 3.5, 41: 9.5, 42: 17.5, // revising
    30: 12.5, // how-to
    33: 28.1, 34: 28.2, 35: 28.3, // research project, a letter to third grade me
    6: 36.1, 8: 36.2, 13: 36.3, 15: 36.4, 19: 36.5, 20: 36.6, // more stories, if there is time
  },
  'reading-2': {
    60: 15.5, // text features
    91: 18.5, // setting, predicting, point of view
    37: 28.5, // figurative language
    94: 29.6, 95: 32.6, // point of view, predicting again
    74: 31.5, // comparing two texts
    72: 34.5, // text features again
  },
  'reading-stories': stories([12.1, 16.1, 20.1, 25.1, 29.1, 32.1]),
  'science-practice': rounds(31, {
    2: 2.5, 4: 4.5, 7: 5.5, // matter
    9: 7.5, 13: 10.5, 14: 10.6, // force, motion and sound
    16: 12.5, 20: 14.5, 22: 15.5, // earth and space
    25: 17.5, 26: 18.5, 29: 20.5, 30: 20.6, // living things
  }),
  'social-practice': rounds(33, {
    2: 2.5, 3: 3.5, 7: 5.5, // maps and places
    9: 7.5, 10: 8.5, 17: 10.5, // citizens and government
    19: 12.5, 21: 14.5, 24: 15.5, // long ago
    26: 17.5, 28: 19.5, 32: 20.5, // money and work
  }),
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
