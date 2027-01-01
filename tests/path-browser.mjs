// Offline browser check for the kid path (/path): math and reading paths with
// mixed progress (tests/fixtures/skills.js), a node sheet, a locked node, a
// practice set launched from the path that records skill results but pays
// nothing and leaves the plan alone, and the fail-soft view when the skill
// tables are missing. Screenshots at phone and tablet sizes go to SCREENSHOT_DIR.
// Usage: node tests/profiles-serve.mjs & node tests/path-browser.mjs [/abs/path/package.json with playwright]
// BASE_URL overrides http://127.0.0.1:5191.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const shots = process.env.SCREENSHOT_DIR || '/private/tmp'
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const browser = await chromium.launch()
const errors = []
const phone = { width: 390, height: 844 }, tablet = { width: 810, height: 1080 }
try {
  const context = await browser.newContext({ viewport: phone, hasTouch: true, reducedMotion: 'reduce' })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  const both = async (name, fullPage = true) => {
    for (const [size, viewport] of [['phone', phone], ['tablet', tablet]]) {
      await page.setViewportSize(viewport); await page.waitForTimeout(200)
      await page.screenshot({ path: `${shots}/${name}-${size}.png`, fullPage })
    }
    await page.setViewportSize(phone)
  }
  const node = name => page.locator('.path-node', { has: page.locator('.path-node-name', { hasText: new RegExp(`^${name}$`) }) })
  const label = async name => node(name).getAttribute('aria-label')

  await page.goto(`${base}/parent/family`)
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('fixture:skill-courses', '1'); localStorage.setItem('fixture:skills', 'sample') })
  await page.reload()
  await page.getByRole('button', { name: /^Rush/ }).click()
  await page.getByTestId('plan-progress').waitFor()
  const planBefore = await page.getByTestId('plan-progress').innerText()
  await page.getByRole('link', { name: 'My path' }).click()
  await page.getByRole('heading', { name: 'My path' }).waitFor()

  await page.getByRole('link', { name: 'Today', exact: true }).tap()
  await page.getByTestId('plan-progress').waitFor()
  assert.equal(await page.getByTestId('plan-progress').innerText(), planBefore)
  await page.getByRole('link', { name: 'My path', exact: true }).tap()
  // Math: tabs only for subjects with lessons; node states from the sample.
  await page.locator('.path-node').first().waitFor()
  assert.deepEqual((await page.locator('.path-tab').allInnerTexts()).map(t => t.replace(/\s+/g, ' ')), ['🔢 Math', '📖 Reading'])
  assert.equal(await page.getByRole('button', { name: 'Math' }).getAttribute('aria-pressed'), 'true')
  assert.equal(await label('Adding to 10'), 'Adding to 10: mastered')
  assert.equal(await label('Taking away from 10'), 'Taking away from 10: mastered, time to review')
  assert.equal(await label('Doubles'), 'Doubles: start here', 'the first open skill is next up')
  assert.equal(await label('Plus 10'), 'Plus 10: practicing')
  assert.equal(await label('Near doubles'), 'Near doubles: ready to start', 'Doubles is practicing, so Near doubles opens')
  assert.equal(await label('Plus 9'), 'Plus 9: locked')
  assert.equal(await label('Hundreds, tens, ones'), 'Hundreds, tens, ones: coming soon', 'generator lessons are not built yet')
  assert.equal(await page.locator('.path-start').count(), 1)
  await page.getByText('1 to review').waitFor()
  await page.evaluate(() => window.scrollTo(0, 0))
  await both('path-math')

  // A locked node says what to finish first; the prereq opens its own sheet.
  await node('Plus 9').click()
  const sheet = page.getByRole('dialog')
  await sheet.getByText('Finish this first:').waitFor()
  assert.equal(await sheet.locator('.path-lesson').count(), 0, 'no lessons on a locked node')
  await page.screenshot({ path: `${shots}/path-locked-sheet-phone.png` })
  await page.setViewportSize(tablet); await page.waitForTimeout(150)
  await page.screenshot({ path: `${shots}/path-locked-sheet-tablet.png` }); await page.setViewportSize(phone)
  await sheet.getByRole('button', { name: /Make ten/ }).click()
  await sheet.getByRole('heading', { name: 'Make ten' }).waitFor()
  assert.deepEqual(await sheet.locator('.path-lesson').allInnerTexts(), ['💡\nLEARN\nMake Ten\n›', '🎯\nPRACTICE\nMake Ten\n›'],
    'concept lesson first, then practice')
  await page.screenshot({ path: `${shots}/path-node-sheet-phone.png` })
  await page.setViewportSize(tablet); await page.waitForTimeout(150)
  await page.screenshot({ path: `${shots}/path-node-sheet-tablet.png` }); await page.setViewportSize(phone)
  await page.keyboard.press('Escape')
  assert.equal(await page.getByRole('dialog').count(), 0)

  // A practicing node: progress, lessons; opens a practice set from the path.
  await node('Plus 10').click()
  await sheet.getByText('You are getting it. Keep practicing!').waitFor()
  assert.equal(await sheet.getByRole('progressbar').getAttribute('aria-valuenow'), '33')
  await page.screenshot({ path: `${shots}/path-practicing-sheet-phone.png` })
  const link = sheet.getByRole('link', { name: /Plus 10/ })
  assert.match(await link.getAttribute('href'), /\/course\/math-strategies\/lesson\/6\?from=path$/)
  await link.click()
  async function playSet() {
    await page.getByRole('button', { name: 'Start', exact: true }).click()
    const answer = page.getByTestId('answer')
    for (let i = 0; i < 30; i++) {
      if (await page.getByRole('heading', { name: 'Set complete!' }).count()) break
      await page.getByRole('button', { name: 'Check answer' }).waitFor()
      const [a, op, b] = await answer.locator('xpath=..').locator('span').allInnerTexts()
      const value = op === '+' ? Number(a) + Number(b) : Number(a) - Number(b)
      for (const ch of String(value)) await page.getByRole('button', { name: ch, exact: true }).click()
      await page.getByRole('button', { name: 'Check answer' }).click()
      await page.getByText('Yes!').or(page.getByRole('heading', { name: 'Set complete!' })).first().waitFor()
      await page.waitForTimeout(550)
    }
    await page.getByRole('heading', { name: 'Set complete!' }).waitFor()
    await page.getByRole('button', { name: 'Done' }).click()
  }
  await playSet()
  await page.getByRole('heading', { name: 'My path' }).waitFor()
  const stored = await page.evaluate(() => ({
    progress: JSON.parse(localStorage.getItem('fixture:skill_progress:rush') || '{}'),
    wallet: JSON.parse(localStorage.getItem('fixture:wallet_entries') || '[]'),
  }))
  assert.equal(await page.locator('.path-award').count(), 0, 'extra practice is not a finish receipt')
  assert.equal(stored.progress['facts.strategy.plus10'].sessions.length, 2, 'the set reported the strategy skill')
  assert.ok(stored.progress['facts.add.within10'] || stored.progress['facts.add.within20'], 'and the facts skills')
  assert.deepEqual(stored.wallet, [], 'path practice pays nothing')
  assert.equal(await label('Plus 10'), 'Plus 10: practicing')
  await page.goto(`${base}/`)
  assert.equal(await page.getByTestId('plan-progress').innerText(), planBefore, 'the plan is untouched')
  // A non-kids course from the path goes back to the path; plan order still holds without ?from=path.
  await page.goto(`${base}/course/harmony/lesson/1?from=path`)
  await page.waitForURL(`${base}/path`)
  await page.goto(`${base}/course/math-strategies/lesson/6`)
  await page.waitForURL(`${base}/`)

  // Reading.
  await page.goto(`${base}/path`)
  await page.getByRole('button', { name: 'Reading' }).click()
  assert.equal(await label('Prove it'), 'Prove it: mastered, time to review', 'due today')
  assert.equal(await label('Characters'), 'Characters: start here')
  assert.equal(await label('Figure it out'), 'Figure it out: ready to start')
  assert.equal(await label('Where and when'), 'Where and when: coming soon')
  await page.evaluate(() => window.scrollTo(0, 0))
  await both('path-reading')
  await node('Retell in order').click()
  await sheet.getByText('Finish this first:').waitFor()
  await page.keyboard.press('Escape')

  // Skill tables missing: everything open, nothing locked, no crash.
  await page.evaluate(() => localStorage.setItem('fixture:skills', 'missing'))
  await page.reload()
  await page.getByRole('heading', { name: 'My path' }).waitFor()
  await page.getByRole('button', { name: 'Math' }).click()
  await page.locator('.path-node').first().waitFor()
  assert.equal(await page.locator('.path-node.is-locked').count(), 0)
  assert.equal(await label('Make ten'), 'Make ten: ready to start')
  assert.deepEqual(errors, [])
  await page.evaluate(async () => {
    const { sampleProgress } = await import('/tests/fixtures/skills.js')
    localStorage.setItem('fixture:skill_progress:zinc', JSON.stringify(sampleProgress()))
    localStorage.setItem('fixture:course_assignments', JSON.stringify(['strategies', 'math'].map(course_id => ({ profile_id: 'zinc', course_id }))))
    localStorage.setItem('fixture:skills', 'sample')
    localStorage.setItem('fixture:prior-days:zinc', '4')
    sessionStorage.clear()
  })
  await page.goto(base + '/')
  await page.getByLabel('Switch profile').selectOption('zinc')
  await page.goto(base + '/path')
  await node('Plus 10').click()
  await sheet.getByRole('link', { name: /Plus 10/ }).click()
  await playSet()
  await page.waitForURL(base + '/path')
  await page.locator("dialog.path-reveal").getByText('You earned Comet Pilot!').filter({ visible: true }).waitFor()
  await page.getByRole('dialog', { name: 'Buddy milestone' }).waitFor()
  await both('suit', false)
  await page.getByRole('button', { name: 'Back to my path' }).tap()
  await page.reload()
  await page.locator("aside").getByText('You earned Comet Pilot!').filter({ visible: true }).waitFor()
  assert.equal(await page.locator('aside .path-award').count(), 1)
  assert.equal(await page.locator('.path-reveal[open]').count(), 0)
  assert.deepEqual(errors, [])
  console.log('PASS: math and reading paths with mixed progress, next-up node, locked node sheet, concept-first lessons, path practice records skills without pay or plan changes, fail-soft without skill tables; no page errors')
} catch (error) {
  const page = browser.contexts()[0]?.pages()[0]
  if (page) console.log('AT FAILURE:', page.url(), '| headings:', (await page.locator('h1, h2').allInnerTexts().catch(() => [])).join(' | '), '| page errors:', errors.join(' || '))
  throw error
} finally { await browser.close() }
