// Adds every reading passage to the practice sources of the skills its
// questions carry. Run after adding passages, then commit the skill map.
// Usage: node scripts/link_reading_sources.mjs
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { validateSkillMap } from '../src/lib/skills.js'
const root = new URL('../', import.meta.url)
const mapFile = new URL('public/content/skills/grade2.json', root)
const dir = new URL('public/content/reading-2/', root)
const map = JSON.parse(readFileSync(mapFile, 'utf8'))
const byId = new Map()
for (const skill of map.skills) { byId.set(skill.id, skill); for (const alias of skill.aliases || []) byId.set(alias, skill) }
let linked = 0
const unknown = new Set()
for (const file of readdirSync(dir).filter(f => /^lesson_\d+\.json$/.test(f)).sort()) {
  const n = Number(file.match(/\d+/)[0])
  const content = JSON.parse(readFileSync(new URL(file, dir), 'utf8'))
  for (const id of new Set(content.questions.map(q => q.skill).filter(Boolean))) {
    const skill = byId.get(id)
    if (!skill) { unknown.add(id); continue }
    if (skill.sources.some(s => s.course === 'reading-2' && s.lesson_number === n)) continue
    skill.sources.push({ course: 'reading-2', lesson_number: n, role: 'practice' })
    linked++
  }
}
for (const skill of map.skills) skill.sources.sort((a, b) => (a.course === 'reading-2' && b.course === 'reading-2' ? a.lesson_number - b.lesson_number : 0))
if (unknown.size) { console.error(`Skills not in the map: ${[...unknown].join(', ')}`); process.exit(1) }
const errors = validateSkillMap(map)
if (errors.length) { console.error(errors.join('\n')); process.exit(1) }
writeFileSync(mapFile, JSON.stringify(map, null, 2) + '\n')
console.log(`Linked ${linked} reading sources.`)
