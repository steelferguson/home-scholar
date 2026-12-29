// Offline browser check: a parent assigns courses; children see only theirs.
// Usage: node tests/profiles-serve.mjs & node tests/assignments-browser.mjs [/abs/path/to/package.json with playwright]
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const shots = process.env.SCREENSHOT_DIR || '/private/tmp'
const browser = await chromium.launch({ headless: true, channel: 'chrome' })
try {
  const context = await browser.newContext({ viewport: { width: 810, height: 1080 }, hasTouch: true })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const page = await context.newPage()
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${base}/`)
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('fixture:course_assignments', JSON.stringify([{ profile_id: 'zinc', course_id: 'kids' }, { profile_id: 'zinc', course_id: 'math' }])) }); await page.reload()
  await page.getByRole('link', { name: 'Parent', exact: true }).click()
  await page.getByRole('navigation', { name: 'Parent sections' }).getByRole('link', { name: 'Family' }).click()
  await page.getByRole('button', { name: /^Rush/ }).click()
  await page.getByRole('link', {name:'Start'}).waitFor()
  // Default plan: four paid Math Facts sets, the rotating Spanish slot, two
  // off-screen cards; courses not in the fixture (checkups, math-ideas,
  // reading-2, word work and the rest) are skipped.
  assert.deepEqual(await page.locator('.plan-step h2').allTextContents(), [
    'Addition','Subtraction','Mixed','Mixed','A new beginning','Read a real book for 20 minutes','Handwriting on paper',
  ])
  assert.deepEqual(await page.locator('.plan-step-label').allTextContents(), [
    'Math Facts 🪙','Math Facts 🪙','Math Facts 🪙','Math Facts 🪙','Spanish Quest','Reading time','Handwriting',
  ])
  assert.equal(await page.locator('.plan-step a').count(),1)
  assert.equal(await page.getByTestId('plan-progress').innerText(), '0 of 7 done')
  for (const path of ['/course/harmony', '/course/math-facts/lesson/2', '/course/spanish-kids-1/lesson/1']) {
    await page.goto(base + path)
    await page.waitForURL(`${base}/`)
  }
  await page.getByLabel('Switch profile').selectOption('zinc')
  assert.equal(await page.locator('.account-email').innerText(),'Zinc')
  await page.getByRole('link', {name:/Spanish Quest/}).waitFor()
  assert.deepEqual(await page.locator('.course-button h2').allTextContents(), ['Spanish Quest','Math Facts'])
  for (const path of ['/course/harmony', '/course/harmony/lesson/3']) {
    await page.goto(base + path)
    await page.waitForURL(`${base}/`)
  }
  await page.goto(`${base}/course/math-facts`)
  await page.getByRole('heading', {name:'Math Facts'}).waitFor()
  await page.goto(`${base}/course/math-facts/lesson/1`)
  await page.getByRole('button', { name: 'Start', exact: true }).click()
  for (let i = 0; i < 25 && !(await page.getByRole('heading', { name: 'Set complete!' }).count()); i++) {
    await page.getByRole('button', { name: 'Check answer' }).waitFor()
    const [a, op, b] = await page.getByTestId('answer').locator('xpath=..').locator('span').allInnerTexts()
    for (const ch of String(op === '+' ? Number(a) + Number(b) : Number(a) - Number(b))) await page.getByRole('button', { name: ch, exact: true }).click()
    await page.getByRole('button', { name: 'Check answer' }).click()
    await page.getByText('Yes!').or(page.getByRole('heading', { name: 'Set complete!' })).first().waitFor(); await page.waitForTimeout(550)
  }
  assert.equal(await page.getByTestId('earned').innerText(), '+10¢ 💵')
  await page.goto(`${base}/parent`)
  await page.getByLabel('Parent password').waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS: Rush default daily plan, Zinc sees only his two assigned courses, direct links guarded; no page errors')
} finally { await browser.close() }
