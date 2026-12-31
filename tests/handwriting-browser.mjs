// Run with tests/profiles-serve.mjs and an optional path to a package.json with Playwright.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { kidPage, PORTRAIT, LANDSCAPE, PHONE } from './walkthrough-lib.mjs'

const { chromium } = createRequire(process.argv[2] || import.meta.url)('playwright')
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const { page, errors } = await kidPage(browser, PORTRAIT, true)
  page.setDefaultTimeout(8000)
  const tap = name => page.getByRole('button', { name, exact: true }).tap()
  const active = page.locator('[data-trace-active]')
  const input = await page.context().newCDPSession(page)
  const touch = (type, ...touchPoints) => input.send('Input.dispatchTouchEvent', { type, touchPoints })
  async function trace(reverse = false) {
    const path = await active.evaluate(p => {
      const n = Math.ceil(p.getTotalLength() / 14)
      return Array.from({ length: n + 1 }, (_, i) => {
        const { x, y } = p.getPointAtLength(p.getTotalLength() * i / n).matrixTransform(p.getScreenCTM())
        return { x, y, id: 1 }
      })
    })
    if (reverse) path.reverse()
    await touch('touchStart', path[0])
    for (const pt of path.slice(1)) await touch('touchMove', pt)
    await touch('touchEnd')
  }

  await page.goto(base)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('fixture:skill-courses', '1')
    localStorage.setItem('fixture:handwriting', '1')
    localStorage.setItem('fixture:plan_template:rush', JSON.stringify([
      { kind: 'course_lesson', config: { course: 'writing-print', lesson_number: 1 }, paid: false, label: 'Handwriting' },
    ]))
  })
  await page.goto(base + '/parent/family')
  await page.getByRole('button', { name: /^Rush/ }).tap()
  await page.locator('.plan-step a').first().tap()
  await page.locator('[data-trace-pad]').waitFor()
  for (const viewport of [PHONE, LANDSCAPE, PORTRAIT]) {
    await page.setViewportSize(viewport)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.querySelector('.hw-tools').getBoundingClientRect().bottom <= innerHeight))
  }
  await tap('Show me')
  assert.match(await page.evaluate(() => window.__spoken.at(-1)), /down/i)
  await trace(true)
  assert.equal(await page.getByRole('button', { name: 'Next' }).count(), 0)
  await trace()
  await tap('Next')
  await page.getByText(/Number 4 · Stroke 1/).waitFor()
  await page.reload()
  await tap('Keep going')
  await page.getByText(/Number 4 · Stroke 1/).waitFor()
  await page.evaluate(() => localStorage.setItem('fixture:fail-plan-finish', '1'))
  for (let i = 1; i < 6; i++) {
    await trace()
    if (i % 3 === 1) {
      await page.getByText(/Number 4 · Stroke 2/).waitFor()
      assert.equal(await page.getByRole('button', { name: 'Next' }).count(), 0)
      await trace()
    }
    await tap(i === 5 ? 'Finish' : 'Next')
  }
  await page.getByRole('button', { name: 'Save my work' }).waitFor()
  await page.evaluate(() => localStorage.removeItem('fixture:fail-plan-finish'))
  await tap('Save my work')
  await tap('All done')
  await page.getByTestId('plan-progress').waitFor()
  assert.equal(await page.locator('.plan-step.is-done').count(), 1)
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('lesson-memory:'))), [])
  assert.deepEqual(errors, [])
  console.log('PASS: touch direction, multi-stroke order, resume, save retry and daily plan completion')
} finally { await browser.close() }
