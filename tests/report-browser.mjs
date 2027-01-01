// Offline browser check for the parent report (src/components/family/report,
// RPCs mirrored by tests/fixtures/report.js): each tab with sample data, week
// navigation, the CSV download, saving settings, the print layout, and the
// fail-soft note when scripts/setup_reports.sql has not been run. Screenshots
// of the report at phone and tablet sizes, and a PDF of the printed weekly
// report, go to SCREENSHOT_DIR.
// Usage: node tests/profiles-serve.mjs & node tests/report-browser.mjs [/abs/path/package.json with playwright]
// BASE_URL overrides http://127.0.0.1:5191.
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const shots = process.env.SCREENSHOT_DIR || '/private/tmp'
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const browser = await chromium.launch()
const errors = []
const phone = { width: 390, height: 844 }, tablet = { width: 820, height: 1180 }
try {
  const context = await browser.newContext({ viewport: phone, hasTouch: true, reducedMotion: 'reduce', acceptDownloads: true })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  const report = page.getByTestId('parent-report')
  const both = async name => {
    for (const [size, viewport] of [['phone', phone], ['tablet', tablet]]) {
      await page.setViewportSize(viewport); await page.waitForTimeout(200)
      await report.screenshot({ path: `${shots}/report-${name}-${size}.png` })
    }
    await page.setViewportSize(phone)
  }
  const tab = name => page.getByRole('tab', { name })

  await page.goto(`${base}/parent/family`)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('fixture:skill-courses', '1'); localStorage.setItem('fixture:skills', 'sample')
    // Math Facts stats for Rush: most adding facts known, some fast, a few shaky; times 2, 5, 10 started.
    const rows = []
    const add = (key, right, wrong, fast = 0) => rows.push({ profile_id: 'rush', deck_id: 'deck-math', card_key: key, correct_count: right, incorrect_count: wrong, fast_days: fast })
    for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10; b++) {
      const s = a + b, seed = (a * 7 + b * 3) % 10
      if (s <= 10) add(`${a}+${b}`, 6, seed === 0 ? 3 : 0, s <= 6 ? 3 : 0)
      else if (seed < 7) add(`${a}+${b}`, 2 + (seed % 3), seed % 2)
      if (s <= 10 && seed < 8) add(`${s}-${b}`, 3, seed === 1 ? 2 : 0, s <= 5 ? 3 : 0)
    }
    for (const t of [2, 5, 10]) for (let n = 0; n <= 10; n++) if ((n + t) % 3) add(`${t}x${n}`, 3, n === 7 ? 2 : 0)
    localStorage.setItem('fixture:flashcard_progress', JSON.stringify(rows))
  })
  await page.reload()
  await page.getByRole('button', { name: /^Rush/ }).click()
  await page.getByRole('link', { name: 'Parent', exact: true }).click()
  await page.getByLabel('Parent password').fill('test-parent-password')
  await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  await page.getByTestId('needs-you').waitFor()
  await page.goto(`${base}/parent/reports`)
  await page.getByLabel('Parent password').fill('test-parent-password')
  await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  await page.getByRole('heading', { name: 'Reports' }).waitFor()
  assert.equal(await report.getByRole('group', { name: 'Whose report' }).count(), 0, 'one planned child: no picker (Zinc is free choice)')

  // This week.
  await page.getByTestId('tile-steps').waitFor()
  const title = await report.locator('.rp-weektitle').innerText()
  assert.match(title, /^[A-Z][a-z]{2} \d+(, \d{4})? to /)
  assert.equal(await page.getByTestId('day-strip').locator('.rp-day').count(), 5, 'quiet weekends are hidden')
  assert.equal(await page.locator('.rp-day.is-today').count() <= 1, true)
  await report.getByText('How to help: Use clues in the text').waitFor()
  assert.match(await page.getByTestId('evidence-sentence').innerText(), /^(Finds the proof on the first try .+ out of \d+\.|No proof-it questions this week\.)$/)
  await both('week')
  await page.clock.install()
  const note = report.getByText('Private paper check')
  assert.equal(await note.count(), 0)
  await report.getByRole('button', { name: 'Review history' }).click()
  const password = report.getByLabel('Parent password')
  await password.fill('wrong')
  await report.getByRole('button', { name: 'Show history' }).click()
  await report.getByRole('alert').waitFor()
  assert.equal(await password.inputValue(), '')
  assert.equal(await note.count(), 0)
  await password.fill('test-parent-password')
  await report.getByRole('button', { name: 'Show history' }).click()
  await note.waitFor()
  await report.getByText(/Step 3 · Handwriting/).waitFor()
  await both('private-history')
  await page.emulateMedia({ media: 'print' })
  assert.equal(await note.isVisible(), false)
  await page.emulateMedia({ media: 'screen' })
  assert.ok(await note.isVisible())
  assert.ok(!await page.evaluate(() => JSON.stringify(localStorage).includes('Private paper check')))

  const openHistory = async () => {
    await report.getByRole('button', { name: 'Review history' }).click()
    await password.fill('test-parent-password')
    await report.getByRole('button', { name: 'Show history' }).click()
  }
  await page.clock.fastForward(61000)
  await note.waitFor({ state: 'detached' })
  await openHistory()
  await note.waitFor()
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await note.waitFor({ state: 'detached' })
  await page.getByLabel('Parent password').fill('test-parent-password')
  await page.getByRole('button', { name: 'Unlock parent controls' }).click()
  await page.getByTestId('tile-steps').waitFor()
  await page.evaluate(() => {
    window.waitForHistory = () => new Promise(resolve => { window.releaseHistory = resolve })
  })
  await openHistory()
  await page.waitForFunction(() => typeof window.releaseHistory === 'function')
  await report.getByRole('button', { name: 'Hide history' }).click()
  await page.evaluate(() => { window.releaseHistory(); delete window.waitForHistory })
  assert.equal(await note.count(), 0)
  await openHistory()
  await note.waitFor()

  // Last week: a full week, tiles change; Next comes back; Next is off on this week.
  assert.equal(await report.getByRole('button', { name: 'Next week' }).isDisabled(), true)
  await report.getByRole('button', { name: 'Previous week' }).click()
  await page.waitForFunction(t => document.querySelector('.rp-weektitle')?.innerText !== t, title)
  await page.getByTestId('tile-steps').waitFor()
  assert.equal(await page.getByTestId('day-strip').locator('.rp-day.is-done').count() >= 4, true, 'last week was mostly done')
  assert.equal(await note.count(), 0, 'changing weeks clears private history')
  await report.getByText('Slipped back to practicing: Adding to 10.').waitFor()
  await report.locator('.rp-daydetail').first().locator('summary').click()
  await both('last-week')

  // Print layout of last week: only the report, title with the child's name.
  await page.setViewportSize(tablet)
  await page.emulateMedia({ media: 'print' })
  for (const part of ['.pd-header', '.pd-nav', '.pd-title']) assert.equal(await page.locator(part).isVisible(), false, `the rest of the parent page is hidden in print (${part})`)
  assert.equal(await report.getByRole('tab', { name: 'This week' }).isVisible(), false)
  assert.match(await report.locator('.rp-weektitle').innerText(), /^Rush, weekly report: /)
  await page.screenshot({ path: `${shots}/report-print-week.png`, fullPage: true })
  await page.pdf({ path: `${shots}/report-print-week.pdf`, format: 'Letter', printBackground: true })
  await page.emulateMedia({ media: 'screen' })
  await page.setViewportSize(phone)
  // Two weeks further back the sample has its first week; far back is empty.
  for (let i = 0; i < 6; i++) await report.getByRole('button', { name: 'Previous week' }).click()
  await report.getByText('No plan steps or lessons this week.').waitFor()

  // Coverage.
  await tab('Coverage').click()
  await page.getByTestId('coverage-summary').waitFor()
  const math = page.getByTestId('coverage-math')
  assert.equal(await math.getAttribute('open'), '', 'math opens first')
  assert.match(await math.locator('summary').innerText(), /of \d+ mastered/)
  assert.equal(await math.locator('.rp-skill', { hasText: 'Adding to 10' }).getAttribute('data-state'), 'mastered')
  assert.equal(await math.locator('.rp-skill', { hasText: 'Doubles' }).first().getAttribute('data-state'), 'practicing')
  assert.match(await math.locator('.rp-skill', { hasText: 'Adding to 10' }).innerText(), /2\.4A/)
  await page.getByTestId('coverage-reading').locator('summary').click()
  assert.equal(await page.getByTestId('coverage-reading').locator('.rp-skill', { hasText: 'Predict' }).getAttribute('data-state'), 'coming_soon')
  await page.getByTestId('coverage-reading').locator('summary').click()
  await both('coverage')

  // Math facts: the child's grids.
  await tab('Facts').click()
  await page.getByTestId('fact-grid').waitFor()
  assert.ok(await page.locator('[data-testid=fact-grid] [data-state=fast]').count() > 10)
  await both('facts-adding')
  await report.getByRole('button', { name: 'Times' }).click()
  await page.locator('[data-testid=fact-grid][data-kind=multiplication]').waitFor()
  assert.ok(await page.locator('[data-testid=fact-grid] [data-state=known]').count() > 10)
  await both('facts-times')

  // Records: preview, CSV.
  await tab('Records').click()
  await page.getByTestId('records-table').waitFor()
  const count = Number((await report.getByText(/^\d+ records$/).innerText()).split(' ')[0])
  assert.ok(count > 40, `records over two weeks (${count})`)
  const [download] = await Promise.all([page.waitForEvent('download'), report.getByRole('button', { name: 'Download CSV' }).click()])
  assert.match(download.suggestedFilename(), /^Rush-records-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.csv$/)
  const csv = await readFile(await download.path(), 'utf8')
  const lines = csv.trim().split('\r\n')
  assert.equal(lines[0], 'Date,Subject,Course,Lesson,Kind,Result')
  assert.equal(lines.length, count + 1)
  assert.ok(lines.some(l => l.includes('"19 of 20 right first try, earned 10 cents"') || l.includes('"20 of 20 right first try, earned 10 cents"')), 'results with commas are quoted')
  await both('records')
  await page.setViewportSize(tablet)
  await page.emulateMedia({ media: 'print' })
  await page.pdf({ path: `${shots}/report-print-records.pdf`, format: 'Letter', printBackground: true })
  await page.emulateMedia({ media: 'screen' })
  await page.setViewportSize(phone)

  // Settings: defaults, save, saved values come back.
  await tab('Settings').click()
  await report.getByLabel('Daily app time').waitFor()
  assert.equal(await report.getByLabel('Daily app time').inputValue(), '60')
  assert.equal(await report.getByLabel('Grade').inputValue(), '2')
  assert.equal(await report.getByRole('button', { name: 'Save settings' }).isDisabled(), true)
  await report.getByLabel('Daily app time').selectOption('45')
  await report.getByLabel('Show a timer').check()
  await report.getByRole('button', { name: 'Save settings' }).click()
  await report.getByText('Saved.').waitFor()
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('fixture:child_settings:rush'))), { extra: { daily_minutes_budget: 45, timer_visible: true } })
  await both('settings')
  await tab('This week').click(); await tab('Settings').click()
  assert.equal(await report.getByLabel('Daily app time').inputValue(), '45')
  assert.equal(await report.getByLabel('Show a timer').isChecked(), true)

  // Fail soft: the reports script not run.
  await page.evaluate(() => localStorage.setItem('fixture:report', 'missing'))
  await tab('This week').click()
  await page.getByTestId('report-missing').waitFor()
  assert.match(await page.getByTestId('report-missing').innerText(), /Reports need the database update \(scripts\/setup_reports\.sql\)/)
  await tab('Records').click(); await page.getByTestId('report-missing').waitFor()
  await tab('Settings').click(); await page.getByTestId('report-missing').waitFor()
  await tab('This week').click(); await page.getByTestId('report-missing').waitFor()
  await both('missing')
  assert.deepEqual(errors, [])
  console.log(`PASS: parent report tabs, week navigation, print, CSV (${count} records), settings and the missing-script note; screenshots in ${shots}`)
} finally { await browser.close() }
