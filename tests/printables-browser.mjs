// Offline browser check for the parent printables page (src/pages/Printables.jsx):
// the parent lock, the link from the parent page, every sheet type renders
// pages that fit on the paper, a sheet number reprints the same sheet, the
// print layout hides the controls, and personalized practice fails soft.
// Usage: node tests/profiles-serve.mjs & node tests/printables-browser.mjs [/abs/path/to/playwright]
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const BASE = `http://127.0.0.1:${process.env.PORT || 5191}`
const browser = await chromium.launch(process.env.PLAYWRIGHT_BROWSERS_PATH ? {} : { channel: 'chrome' })
try {
  const context = await browser.newContext({ viewport: { width: 900, height: 1100 } })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const page = await context.newPage()
  const errors = []; page.on('pageerror', error => errors.push(error.message))
  const pages = () => page.locator('.print-page')
  const open = async query => {
    await page.goto(`${BASE}/parent/print?${query}`)
    await pages().first().waitFor()
    // Nothing may spill out of a page body or a problem box.
    const spills = await page.evaluate(() => [...document.querySelectorAll('.ps-body, .ps-cell, .ps-pic')]
      .filter(el => el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2).map(el => el.className))
    assert.deepEqual(spills, [], `${query} fits the paper`)
    return pages().count()
  }

  // The parent page links to printables.
  await page.goto(`${BASE}/parent`)
  await page.getByRole('link', { name: /^Printables/ }).click()
  await page.getByRole('heading', { name: 'Printables' }).waitFor()

  // Simulate an unavailable template, then an empty result and a recovery.
  // Keep the fixture's real default for the existing checklist test below.
  await page.goto(`${BASE}/parent/print?sheet=report&child=rush`)
  await pages().first().waitFor()
  await page.evaluate(async () => {
    const { supabase } = await import('/src/supabaseClient.js')
    const original = supabase.rpc.bind(supabase)
    window.planResult = 'error'
    window.printCalls = 0
    window.print = () => { window.printCalls++ }
    supabase.rpc = async (name, args) => {
      if (name !== 'plan_template') return original(name, args)
      if (window.planResult === 'error') return { error: { message: 'Offline' } }
      if (window.planResult === 'empty') return { data: [] }
      return { data: [{ kind: 'offline', label: 'Reading', config: { title: 'Read the third chapter' } }] }
    }
  })
  await page.getByRole('button', { name: 'Weekly plan' }).click()
  const print = page.getByRole('button', { name: 'Print', exact: true })
  const retry = page.getByRole('button', { name: 'Try again' })
  const blocked = async () => {
    assert.equal(await print.isDisabled(), true, 'unavailable plans cannot be printed')
    await page.emulateMedia({ media: 'print' })
    assert.equal(await pages().count(), 0, 'browser print must not substitute work')
    await page.emulateMedia({ media: null })
  }
  await page.getByRole('alert').filter({ hasText: /Rush/ }).waitFor({ timeout: 5000 })
  await blocked()
  await page.evaluate(() => { window.planResult = 'empty' })
  await retry.click()
  await page.getByRole('status').filter({ hasText: /no weekly activities/i }).waitFor()
  await blocked()
  await page.getByRole('button', { name: 'Show sample week' }).click()
  await pages().first().waitFor()
  assert.equal(await print.isEnabled(), true)
  await print.click()
  assert.equal(await page.evaluate(() => window.printCalls), 1)
  await page.emulateMedia({ media: 'print' })
  assert.match(await pages().first().innerText(), /Sample week/)
  assert.doesNotMatch(await pages().first().innerText(), /Rush|Zinc/)
  await page.emulateMedia({ media: null })
  await page.getByRole('button', { name: 'Back to weekly plan' }).click()
  await retry.waitFor()
  await page.evaluate(() => { window.planResult = 'ready' })
  await retry.click()
  await pages().first().waitFor()
  assert.match(await pages().first().innerText(), /Rush's school week/)
  assert.match(await pages().first().innerText(), /Read the third chapter/)
  assert.doesNotMatch(await pages().first().innerText(), /Sample week|Math Facts/)
  await page.goto(`${BASE}/parent/print?sheet=plan&child=zinc`)
  await page.getByText(/Zinc chooses/).waitFor()
  await blocked()
  await page.goto(`${BASE}/parent/print?sheet=plan&child=unknown`)
  await page.getByText(/Choose a child/).first().waitFor()
  await blocked()

  // Every sheet type.
  assert.ok(await open('skills=add2.regroup,time.read,money.count,data.graph,meas.length&level=2&n=12&seed=4821') >= 3)
  const first = await page.locator('.print-sheets').innerText()
  assert.match(first, /Answer key: Mixed math practice/)
  assert.match(first, /Sheet 4821/)
  await page.goto(`${BASE}/parent/print?skills=add2.regroup,time.read,money.count,data.graph,meas.length&level=2&n=12&seed=4821`)
  await pages().first().waitFor()
  assert.equal(await page.locator('.print-sheets').innerText(), first, 'the same sheet number prints the same sheet')
  await page.getByRole('button', { name: 'New problems' }).click()
  await page.waitForFunction(() => !document.querySelector('.print-sheets').innerText.includes('Sheet 4821'))
  // Newer skills: area, composed shapes, estimates, picture choices of solids and fractions.
  for (const level of [1, 2, 3, 4]) {
    for (const skill of ['meas.area', 'geo.compose', 'meas.estimate', 'frac.compare', 'geo.solids', 'money.notation', 'add2.multi', 'fin.earn', 'fin.bank']) await open(`skills=${skill}&level=${level}&n=8&seed=77`)
  }
  await open('skills=geo.solids&level=1&n=6&seed=2')
  assert.match(await pages().last().innerText(), /\b[a-c]\) (cube|rectangular prism|cylinder|cone|sphere|triangular prism|pyramid)/)
  await open('skills=meas.area&level=1&n=6&seed=2')
  assert.equal(await page.locator('.ps-pic [data-testid=area]').count(), 6)
  assert.equal(await open('sheet=facts&set=times&tables=2,5&layout=mad&seed=8'), 2)
  assert.equal(await open('sheet=facts&set=add20&n=40&seed=3'), 3)
  assert.equal(await open('sheet=grid&kind=addition&fill=some&seed=3'), 2)
  assert.equal(await open('sheet=spelling&week=1&layout=test'), 2)
  assert.match(await pages().nth(1).innerText(), /The rain fell on our tent all night\./)
  assert.equal(await open('sheet=spelling&week=18&layout=lcwc'), 1)
  assert.equal(await open('sheet=handwriting&source=words&week=2'), 2)
  assert.equal(await page.getByRole('img', { name: 'Trace: green green   sleep sleep' }).count(), 1)
  assert.equal(await open('sheet=handwriting&source=blank&pages=2'), 2)
  assert.ok(await open('sheet=passage&passage=1') >= 3)
  assert.match(await pages().last().innerText(), /Answer key: The Pancake Surprise/)
  for (const n of [91, 105, 120]) assert.ok(await open(`sheet=passage&passage=${n}`) >= 3, `passage ${n}`)
  assert.equal(await open('sheet=log&start=2027-01-06'), 1)
  assert.match(await pages().first().innerText(), /week of Jan 4/)
  assert.equal(await open('sheet=report'), 1)
  assert.equal(await open('sheet=plan&child=rush'), 1)
  assert.match(await pages().first().innerText(), /Rush's school week/)
  assert.match(await pages().first().innerText(), /Math Facts x 4/)

  // Print layout: only the sheets.
  await page.emulateMedia({ media: 'print' })
  for (const part of ['.print-controls', '.pd-header', '.pd-nav']) assert.equal(await page.locator(part).isVisible(), false, part)
  assert.equal(await pages().first().isVisible(), true)
  await page.emulateMedia({ media: null })

  // Personalized practice: from the child's skills, and soft when they cannot be read.
  await page.evaluate(() => localStorage.setItem('fixture:skill_progress:rush', JSON.stringify({
    'time.read': { state: 'practicing', sessions: [] }, 'add2.regroup': { state: 'learning', sessions: [] },
  })))
  assert.ok(await open('sheet=personal&child=rush&seed=5') >= 2)
  await page.getByText('Telling Time (level 2, practicing); Adding with Regrouping (level 1, learning).').waitFor()
  await page.evaluate(() => localStorage.setItem('fixture:skills', 'missing'))
  await page.goto(`${BASE}/parent/print?sheet=personal&child=rush`)
  await page.getByRole('alert').filter({ hasText: 'could not be read' }).waitFor()
  await page.evaluate(() => { localStorage.removeItem('fixture:skills'); localStorage.removeItem('fixture:skill_progress:rush') })

  // Behind the parent lock: a child on the iPad gets the password form.
  await page.goto(`${BASE}/parent/family`)
  await page.getByRole('button', { name: /^Rush/ }).click()
  await page.waitForURL(`${BASE}/`)
  await page.goto(`${BASE}/parent/print?sheet=report`)
  await page.getByLabel('Parent password', { exact: true }).waitFor()
  assert.equal(await pages().count(), 0)
  await page.getByLabel('Parent password', { exact: true }).fill('test-parent-password')
  await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  await page.getByRole('heading', { name: 'Printables' }).waitFor()
  assert.equal(await pages().count(), 1)
  assert.deepEqual(errors, [])
  console.log('PASS: printables linked from the parent page and locked behind it; every sheet type fits the paper; sheet numbers reprint; print hides the controls; personalized practice reads skills and fails soft')
} finally { await browser.close() }
