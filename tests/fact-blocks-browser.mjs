// Run with tests/profiles-serve.mjs and an optional path to a package.json with Playwright.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { factsFor } from '../src/lib/mathFacts.js'
import { kidPage, PHONE } from './walkthrough-lib.mjs'

const { chromium } = createRequire(process.argv[2] || import.meta.url)('playwright')
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
try {
  const { page, errors } = await kidPage(browser, PHONE)
  page.setDefaultTimeout(7000)
  const tap = name => page.getByRole('button', { name, exact: true }).tap()
  const equation = () => page.getByTestId('block-equation').innerText()
  const choose = page.getByRole('combobox', { name: 'Choose a fact' })
  const open = async path => {
    await page.goto(base + '/course/' + path)
    await page.getByRole('button', { name: 'Start', exact: true }).waitFor()
  }
  await page.goto(base + '/parent/family')
  await page.evaluate(() => localStorage.setItem('fixture:skill-courses', '1'))
  await open('math-facts/lesson/1')
  assert.equal(await equation(), '8 + 7 = ?')
  await tap('Hear this step')
  assert.match(await page.evaluate(() => window.__spoken.at(-1)), /8 plus 7/)
  await tap('Move 2 blocks')
  assert.equal(await equation(), '10 + 5 = ?')
  await tap('Show total')
  assert.equal(await equation(), '8 + 7 = 15')
  await tap('Previous step')
  await tap('Previous step')
  assert.equal(await equation(), '8 + 7 = ?')
  await tap('6 + 4')
  await tap('Move 4 blocks')
  assert.equal(await equation(), '6 + 4 = 10')
  await tap('Replay')
  assert.equal(await equation(), '6 + 4 = ?')
  await open('math-facts/lesson/2')
  await tap('Take away 5')
  assert.equal(await equation(), '10 − 2 = ?')
  await tap('Take away 2 more')
  assert.equal(await equation(), '15 − 7 = 8')
  assert.equal(await page.locator('[data-gone]').count(), 7)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 320, height: 568 })
  for (let n = 1; n <= 6; n++) {
    await open('math-facts/lesson/' + n)
    assert.equal(await page.locator('.fb-nav [aria-pressed]').count(), 3)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await tap('All facts')
    const bank = factsFor(JSON.parse(readFileSync(new URL(`../public/content/math-facts/lesson_0${n}.json`, import.meta.url))))
    assert.deepEqual(await choose.locator('option').evaluateAll(options => options.map(o => o.value).sort()), bank.map(f => f.key).sort())
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await choose.selectOption(bank[0].key)
    await tap('Next fact')
    await tap('Previous fact')
    assert.equal(await choose.inputValue(), bank[0].key)
    await tap('Examples')
  }
  assert.deepEqual(await page.evaluate(() => Object.keys(localStorage).filter(k =>
    k.startsWith('lesson-memory:') || ['fixture:flashcard_progress', 'fixture:wallet_entries', 'fixture:skill_events'].includes(k))), [])

  // The underlying arithmetic, even when an operand was the blank.
  await tap('Start')
  await tap('9'); await tap('9'); await tap('Check answer')
  const parts = await page.getByTestId('answer').locator('xpath=..').locator('> span:not([data-testid=wrong])').allInnerTexts()
  await page.getByText('Show with blocks').tap()
  assert.equal(await equation(), `${parts[0]} ${parts[1].replace('-', '−')} ${parts[2]} = ?`)
  await tap('Got it')
  assert.equal(await page.getByTestId('block-equation').count(), 0)
  await open('times-tables/lesson/1')
  assert.equal(await page.getByRole('region', { name: 'Learn with blocks' }).count(), 0)
  assert.deepEqual(errors, [])
  console.log('PASS: two-way block steps, narration, all six fact banks, unscored study, missing-number corrections and Times Tables')
} finally { await browser.close() }
