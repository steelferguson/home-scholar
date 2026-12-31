// Plays the first school days of the default plan in the real app on the
// offline fixture: every step of every day, in order, on a pretend calendar
// that starts on a Monday. Checks what a child and a parent would notice: the
// plan serves the lessons scripts/first_weeks.mjs lists, a finished step ticks,
// only Math Facts pay, every lesson reports sensible mastery numbers, and
// leaving part way (visual lesson, check-up, writing) picks up where he was.
//   PORT=5205 node tests/profiles-serve.mjs &
//   BASE_URL=http://127.0.0.1:5205 node tests/walkthrough-weeks.mjs [days=10]
// SCREENSHOT_DIR keeps the pictures. Ten days take about an hour; with
// SKIP=checkups,math-facts the steps of those courses are ticked, not played,
// and FROM=6 ticks the days before day 6.
import { reviewReport } from './fixtures/plan-review.mjs'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createWalker, kidPage, PLAYERS, LANDSCAPE } from './walkthrough-lib.mjs'
import { firstWeeks } from '../scripts/first_weeks.mjs'
const { chromium } = createRequire(import.meta.url)('playwright')

const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const dir = process.env.SCREENSHOT_DIR || `${tmpdir()}/walkthrough-weeks`
const plan = await firstWeeks(Number(process.argv[2]) || 10)
const REPORTS = new Set(['math_practice', 'skill_practice', 'visual', 'reading_passage', 'word_work', 'quiz_game']) // the others keep their own records
const problems = []
const SKIP = (process.env.SKIP || '').split(',').filter(Boolean)
const browser = await chromium.launch()
const { context, page, errors } = await kidPage(browser)
page.setDefaultTimeout(12000)
// The pretend calendar: the real clock plus a shift.
await context.addInitScript(() => {
  const Real = Date
  const shift = Number(localStorage.getItem('walk:shift') || 0)
  window.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + shift])) } static now() { return Real.now() + shift } }
})
const stored = (key, fallback) => page.evaluate(([key, fallback]) => JSON.parse(localStorage.getItem(key) || 'null') ?? fallback, [key, fallback])
const wrong = text => { problems.push(text); console.log(`   !! ${text}`) }
const w = createWalker(page, { dir, viewport: LANDSCAPE })
const exit = () => page.getByRole('button', { name: /^(Exit|Exit lesson|Stop for now)$/ }).first().tap()
const start = () => page.getByRole('link', { name: 'Start' }).first().tap()

// The first time he meets one of these he stops part way and comes back.
const LEAVE = {
  async visual(content) {
    await PLAYERS.visual(w, content, { upTo: 4 })
    await page.waitForTimeout(900)
    await exit(); await page.getByTestId('plan-progress').waitFor(); await start()
    await page.getByTestId('kid-lesson').waitFor(); await page.waitForTimeout(400)
    const at = await page.getByRole('progressbar', { name: 'Lesson progress' }).getAttribute('aria-valuenow')
    if (at !== '5') wrong(`${w.label}: left on step 5, came back to step ${at}`)
  },
  async checkpoint(content) {
    await PLAYERS.checkpoint(w, content, { stopAfterPart: true, right: () => true })
    await page.getByTestId('plan-progress').waitFor(); await w.snap('plan after part 1'); await start()
    await page.getByTestId('checkpoint-intro').waitFor()
    if (!(await page.getByText('Welcome back!', { exact: false }).count())) wrong('check-up: did not pick up after part 1')
  },
  async writing_prompt() {
    await page.getByRole('button', { name: 'Skip planning' }).tap()
    await page.getByRole('button', { name: 'Type it instead' }).tap()
    await page.locator('#writing-body').fill('My cat naps.')
    await exit(); await page.getByTestId('plan-progress').waitFor(); await start()
    await page.locator('#writing-body').waitFor({ timeout: 4000 }).catch(() => {})
    const kept = await page.locator('#writing-body').inputValue().catch(() => '')
    if (kept !== 'My cat naps.') wrong(`${w.label}: his typed words were gone when he came back`)
    await page.getByRole('button', { name: 'Write on paper instead' }).tap()
    await exit(); await page.getByTestId('plan-progress').waitFor()
    await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('writing-draft:')).forEach(k => localStorage.removeItem(k)))
    await start()
  },
}
const left = new Set()

try {
  await page.goto(`${base}/`)
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('fixture:grade2', '1') })
  for (const day of plan) {
    await page.evaluate(date => { localStorage.setItem('walk:shift', String(new Date(`${date}T15:00:00Z`).getTime() - (window.performance.timeOrigin + window.performance.now()))) }, day.date)
    await page.goto(`${base}${day.schoolDay === 1 ? '/parent/family' : '/'}`)
    if (day.schoolDay === 1) await page.getByRole('button', { name: /^Rush/ }).tap()
    await page.getByTestId('plan-progress').waitFor()
    if (day.schoolDay < (Number(process.env.FROM) || 1)) {
      await page.evaluate(key => localStorage.setItem(key, JSON.stringify(JSON.parse(localStorage.getItem(key)).map(s => ({ ...s, completed: true })))), `fixture:plan:rush:${day.date}`)
      continue
    }
    w.label = `day-${day.schoolDay}-plan`; await w.snap('morning')
    let minutes = 0
    console.log(`Day ${day.schoolDay}`)
    for (const [i, step] of day.steps.entries()) {
      const row = page.locator('.plan-step').nth(i)
      if (!(await row.innerText()).includes(step.title)) { wrong(`day ${day.schoolDay} step ${i + 1} should be ${step.title}: ${(await row.innerText()).replace(/\n/g, ' ')}`); break }
      w.label = `day-${day.schoolDay}-${step.slug ? `${step.slug}-${step.lesson}` : `card-${i}`}`
      w.turned = day.schoolDay > 2 && step.slug === 'math-facts'; w.seconds = 0; w.asked = 0; w.wrong = 0
      if (SKIP.includes(step.slug)) {
        await page.evaluate(([key, i]) => { const steps = JSON.parse(localStorage.getItem(key)); steps[i].completed = true; localStorage.setItem(key, JSON.stringify(steps)) }, [`fixture:plan:rush:${day.date}`, i])
        await page.reload(); await page.getByTestId('plan-progress').waitFor()
        continue
      }
      const events = (await stored('fixture:skill_events', [])).length
      const paid = (await stored('fixture:wallet_entries', [])).length
      if (step.kind === 'offline') {
        const log = page.getByRole('button', { name: 'Log my book' })
        if (await log.count()) {
          await log.tap()
          const sheet = page.getByTestId('reading-log-sheet')
          await sheet.waitFor(); await w.snap('log')
          await sheet.getByRole('button', { name: 'Save my book' }).tap(); await w.snap('log empty')
          await sheet.getByLabel('What book did you read?').fill('Frog and Toad')
          await sheet.getByRole('radio', { name: '4 stars' }).tap()
          await sheet.getByRole('button', { name: 'Save my book' }).tap()
          await sheet.waitFor({ state: 'detached' }).catch(async () => { await w.snap('log saved'); await sheet.getByRole('button', { name: 'Close' }).tap().catch(() => {}) })
        } else await page.getByRole('button', { name: 'I did it' }).first().tap()
        await row.getByText('Waiting for a parent').waitFor()
        await reviewReport(page)
      } else {
        const content = JSON.parse(readFileSync(new URL(`../public/content/${step.slug}/lesson_${String(step.lesson).padStart(2, '0')}.json`, import.meta.url), 'utf8'))
        await start()
        await page.waitForURL(`**/course/${step.slug}/lesson/${step.lesson}`)
        await page.waitForTimeout(500)
        if (LEAVE[step.type] && !left.has(step.type)) { left.add(step.type); await LEAVE[step.type](content) }
        // The check-up: facts right, a few ladder answers wrong, as a real second grader would.
        await PLAYERS[step.type](w, content, step.type === 'checkpoint' ? { right: (title, n) => n % 4 !== 1 } : step.type === 'writing_prompt' ? { mode: step.lesson === 1 ? 'typed' : 'paper' } : {})
        await page.getByRole('button', { name: /^(Done|All done|All done for today)$/ }).tap()
      }
      await page.waitForURL(url => url.pathname === '/', { timeout: 6000 })
      await page.getByTestId('plan-progress').waitFor()
      await page.waitForFunction(i => document.querySelectorAll('.plan-step')[i]?.classList.contains('is-done'), i, { timeout: 5000 }).catch(() => wrong(`${w.label}: finished, but the plan does not tick it`))
      const reported = (await stored('fixture:skill_events', [])).slice(events)
      if (REPORTS.has(step.type)) {
        if (!reported.length) wrong(`${w.label}: no mastery reported`)
        for (const r of reported) if (!(r.attempts >= 1 && r.correct >= 0 && r.correct <= r.attempts)) wrong(`${w.label}: odd mastery ${JSON.stringify(r)}`)
      }
      const money = (await stored('fixture:wallet_entries', [])).length - paid
      if (money && !step.paid) wrong(`${w.label}: paid money, but only Math Facts pay`)
      if (!money && step.paid) wrong(`${w.label}: Math Facts did not pay`)
      minutes += w.seconds / 60
      console.log(`  ${w.label.padEnd(28)} ${step.kind === 'offline' ? '' : `about ${(w.seconds / 60).toFixed(1)} min `}${reported.map(r => `${r.skill} ${r.correct}/${r.attempts}`).join(', ')}`)
    }
    w.label = `day-${day.schoolDay}-plan`; await w.snap('all done')
    if (!(await page.getByRole('heading', { name: 'Daily plan complete!' }).count())) wrong(`day ${day.schoolDay} is not complete`)
    console.log(`  about ${Math.round(minutes)} minutes in the app`)
  }
} catch (error) {
  problems.push(error.message)
  await page.screenshot({ path: `${dir}/STOPPED.png` }).catch(() => {})
  console.log(`STOPPED at ${w.label} ${page.url()}: ${error.message.split('\n').slice(0, 4).join(' | ')}`)
} finally { await browser.close() }
for (const e of new Set(errors)) { problems.push(e); console.log(`   ${e}`) }
console.log('\nWorth a look:'); const seen = new Set()
for (const line of w.issues) { const what = line.replace(/^[^:]*: (\[.*?\] )?/, ''); if (!seen.has(what)) { seen.add(what); console.log(`   ${line}`) } }
console.log(problems.length ? `\n${problems.length} problems` : '\nPASS: every step of every day finishes, ticks, pays and reports as it should')
process.exitCode = problems.length ? 1 : 0
