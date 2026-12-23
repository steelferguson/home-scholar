// Every kids course in public/content as the Progress section's courses, with
// real lesson numbers and types, for tests that walk a whole semester.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { childCourses } from '../../src/lib/parentProgress.js'

const root = new URL('../../public/content/', import.meta.url)
const TITLES = { 'math-ideas': 'Math Ideas', 'math-practice': 'Math Practice', 'writing-2': 'Writing', 'science-2': 'Science' }
export const MAP = JSON.parse(readFileSync(new URL('skills/grade2.json', root), 'utf8'))
export const SEMESTER = { start: '2027-01-04', end: '2027-05-07' }
const SLUGS = ['checkups', 'math-facts', 'math-strategies', 'times-tables', 'math-ideas', 'money-smart', 'math-practice', 'reading-skills', 'reading-2', 'reading-stories',
  'word-work-2', 'grammar-2', 'grammar-ideas', 'writing-2', 'science-2', 'science-practice', 'social-2', 'social-practice', 'mind-quest', 'typing-1', 'spanish-kids-1']

// skip: course slugs to leave out. stories: pretend the chapter stories (30
// lessons) are there even before their content is.
export function semesterCourses(slots, { skip = [], stories = false, done = {} } = {}) {
  const rows = SLUGS.filter(slug => !skip.includes(slug)).flatMap(slug => {
    const dir = new URL(`${slug}/`, root)
    const list = !existsSync(dir) ? (slug === 'reading-stories' && stories ? Array.from({ length: 30 }, (_, i) => [i + 1, 'reading_passage']) : [])
      : readdirSync(dir).filter(f => /^lesson_\d+\.json$/.test(f)).map(f => [Number(f.match(/\d+/)[0]), JSON.parse(readFileSync(new URL(f, dir), 'utf8')).type])
    return list.map(([n, type]) => ({ id: `${slug}-${n}`, course_id: slug, lesson_number: n, title: `${slug} ${n}`, lesson_type: type }))
  })
  return childCourses({
    courses: SLUGS.map(slug => ({ id: slug, slug, title: TITLES[slug] || slug, audience: 'kids' })), lessons: rows, slots,
    progress: Object.entries(done).map(([lesson_id, day]) => ({ lesson_id, status: 'completed', completed_at: `${day}T18:00:00Z` })),
  })
}
