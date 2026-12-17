// Links every course's lessons to the skill map, then writes the map. Run it
// whenever lessons are added or renumbered, then commit
// public/content/skills/grade2.json.
//   1. Generator sources ({generator, level}) get the course and lesson_number
//      of the skill_practice lesson that plays them.
//   2. Every skill id a lesson's content carries ("skill" or "skills", at any
//      depth, by map id or alias) gets that lesson as a source: visual
//      lessons as concept, every other lesson type as practice.
// Fails, writing nothing, on a skill id the map does not know (add the skill
// or an alias first) or on a map that does not validate.
// Usage: node scripts/link_content_sources.mjs [--check]   (--check: report, write nothing)
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { linkGeneratorSources, linkContentSources, validateSkillMap } from '../src/lib/skills.js'
const root = new URL('../', import.meta.url)
const contentDir = new URL('public/content/', root)
const mapFile = new URL('skills/grade2.json', contentDir)
const check = process.argv.includes('--check')

const lessons = []
for (const course of readdirSync(contentDir).sort()) {
  if (course === 'skills' || !statSync(new URL(`${course}/`, contentDir)).isDirectory()) continue
  const files = readdirSync(new URL(`${course}/`, contentDir)).filter(f => /^lesson_\d+\.json$/.test(f))
  for (const file of files) lessons.push({ course, lesson_number: Number(file.match(/\d+/)[0]), content: JSON.parse(readFileSync(new URL(`${course}/${file}`, contentDir), 'utf8')) })
}
lessons.sort((a, b) => (a.course < b.course ? -1 : a.course > b.course ? 1 : a.lesson_number - b.lesson_number))

const before = readFileSync(mapFile, 'utf8')
const generated = linkGeneratorSources(JSON.parse(before), lessons)
const { map, linked, unknown } = linkContentSources(generated.map, lessons)
if (unknown.length) {
  console.error('Skill ids not in the map (add the skill or an alias):')
  for (const u of unknown) console.error(`  ${u.id}  (${u.course} lesson ${u.lesson_number})`)
  process.exit(1)
}
const errors = validateSkillMap(map)
if (errors.length) { console.error(errors.join('\n')); process.exit(1) }
const after = JSON.stringify(map, null, 2) + '\n'
if (check) {
  console.log(after === before ? 'The map is up to date.' : `The map is out of date: ${generated.linked} generator and ${linked} content sources to link.`)
  process.exit(after === before ? 0 : 1)
}
writeFileSync(mapFile, after)
console.log(`Linked ${generated.linked} generator sources and ${linked} content sources from ${lessons.length} lessons.`)
