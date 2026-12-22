// Plays lessons one at a time in /preview.html and photographs every screen.
//   PORT=5205 node tests/profiles-serve.mjs &
//   BASE_URL=http://127.0.0.1:5205 node tests/walkthrough-lesson.mjs math-ideas/lesson_01 [more...]
// With no lessons named it plays every lesson of the first ten school days
// (scripts/first_weeks.mjs). SIZE=portrait or phone picks the screen (iPad
// landscape by default); SCREENSHOT_DIR keeps the pictures. Exits 1 when a
// lesson cannot be finished or a page error shows up.
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createWalker, kidPage, PLAYERS, LANDSCAPE, PORTRAIT, PHONE } from './walkthrough-lib.mjs'
import { firstWeeks, lessonList } from '../scripts/first_weeks.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')

const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const viewport = { portrait: PORTRAIT, phone: PHONE }[process.env.SIZE] || LANDSCAPE
const dir = process.env.SCREENSHOT_DIR || `${tmpdir()}/walkthrough`
const named = process.argv.slice(2)
const lessons = named.length ? named : lessonList(await firstWeeks()).map(l => `${l.slug}/lesson_${String(l.lesson).padStart(2, '0')}`)
const browser = await chromium.launch()
let bad = 0
try {
  for (const key of lessons) {
    const content = JSON.parse(readFileSync(new URL(`../public/content/${key}.json`, import.meta.url), 'utf8'))
    const { context, page, errors } = await kidPage(browser, viewport)
    const w = createWalker(page, { dir, viewport })
    w.label = key
    let result = 'finished'
    try {
      await page.goto(`${base}/preview.html?seed=11&lesson=${key}`)
      await PLAYERS[content.type](w, content)
    } catch (error) {
      result = `STOPPED: ${error.message.split('\n')[0]}`; bad++
      await page.screenshot({ path: `${dir}/${key.replace(/\W+/g, '-')}-STOPPED.png` }).catch(() => {})
    }
    console.log(`${key.padEnd(30)} ${result}, about ${(w.seconds / 60).toFixed(1)} minutes, ${w.shots} screens`)
    for (const line of [...new Set(errors)]) { console.log(`   ${line}`); bad++ }
    // One line per kind of problem, with the first screen it showed on.
    const kinds = new Map()
    for (const line of w.issues) {
      const [, where, what] = line.replace(`${key}: `, '').match(/^(?:\[(.*?)\] )?(.*)$/s)
      kinds.set(what, [...(kinds.get(what) || []), where].filter(Boolean))
    }
    for (const [what, where] of kinds) console.log(`   ${what}${where.length ? ` (${where[0]}${where.length > 1 ? ` and ${where.length - 1} more` : ''})` : ''}`)
    await context.close()
  }
} finally { await browser.close() }
process.exitCode = bad ? 1 : 0
