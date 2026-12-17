// Fills course and lesson_number into the skill map's generator sources from
// the skill_practice lessons that exist. Run after adding or renumbering
// skill_practice lessons, then commit public/content/skills/grade2.json.
// Usage: node scripts/link_skill_sources.mjs [course slug, default math-practice]
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs'
import { linkGeneratorSources, validateSkillMap } from '../src/lib/skills.js'
const root = new URL('../', import.meta.url)
const course = process.argv[2] || 'math-practice'
const mapFile = new URL('public/content/skills/grade2.json', root)
const dir = new URL(`public/content/${course}/`, root)
if (!existsSync(dir)) { console.log(`No public/content/${course}/ yet; nothing to link.`); process.exit(0) }
const lessons = readdirSync(dir).filter(f => /^lesson_\d+\.json$/.test(f)).map(f => ({
  course, lesson_number: Number(f.match(/\d+/)[0]), content: JSON.parse(readFileSync(new URL(f, dir), 'utf8')),
}))
const { map, linked } = linkGeneratorSources(JSON.parse(readFileSync(mapFile, 'utf8')), lessons)
const errors = validateSkillMap(map)
if (errors.length) { console.error(errors.join('\n')); process.exit(1) }
writeFileSync(mapFile, JSON.stringify(map, null, 2) + '\n')
console.log(`Linked ${linked} generator sources to ${course} lessons.`)
