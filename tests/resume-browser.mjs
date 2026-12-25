// Offline browser check: leaving a lesson partway never loses a child's work
// (src/lib/lessonMemory.js). For Math Facts, a practice set, Word Work, a
// grammar round, Mind Quest and typing: answer some (one wrong on purpose),
// reload in the middle, see "Welcome back!", go on to the end. The plan ticks
// once, only the Math Facts set pays, and every question counts once with the
// miss still a miss. Then: leaving on a wrong answer, Start over, a save that
// fails, extra practice, the check-up and a new day. ONLY=rules runs just those.
// Usage: PORT=5223 node tests/profiles-serve.mjs & BASE_URL=http://127.0.0.1:5223 node tests/resume-browser.mjs
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { createWalker, kidPage, PLAYERS, prop, LANDSCAPE, PORTRAIT, PHONE } from './walkthrough-lib.mjs'
const { chromium } = createRequire(process.argv[2] || import.meta.url)('playwright')

const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const dir = process.env.SCREENSHOT_DIR || `${tmpdir()}/resume-browser`
const STEPS = [
  { slug: 'math-facts', lesson: 1, paid: true }, { slug: 'math-practice', lesson: 1 }, { slug: 'word-work-2', lesson: 1 },
  { slug: 'grammar-2', lesson: 1 }, { slug: 'mind-quest', lesson: 1 }, { slug: 'typing-1', lesson: 1 },
  { slug: 'math-facts', lesson: 2, paid: true }, { slug: 'math-practice', lesson: 2 }, { slug: 'math-facts', lesson: 3, paid: true }, { slug: 'checkups', lesson: 1 },
]
const contentOf = ({ slug, lesson }) => JSON.parse(readFileSync(new URL(`../public/content/${slug}/lesson_${String(lesson).padStart(2, '0')}.json`, import.meta.url), 'utf8'))
const browser = await chromium.launch()
const { context, page, errors } = await kidPage(browser)
page.setDefaultTimeout(10000)
await context.addInitScript(() => {
  const Real = Date, shift = Number(localStorage.getItem('walk:shift') || 0)
  if (shift) window.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [Real.now() + shift])) } static now() { return Real.now() + shift } }
})
const stored = (key, fallback = []) => page.evaluate(([key, fallback]) => JSON.parse(localStorage.getItem(key) || 'null') ?? fallback, [key, fallback])
const memories = () => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('lesson-memory:')))
const wallet = () => stored('fixture:wallet_entries')
const events = from => stored('fixture:skill_events').then(all => all.slice(from))
const doneSteps = async () => (await page.locator('.plan-step.is-done').count())
const w = createWalker(page, { dir, viewport: LANDSCAPE, wrongEvery: 100000 }) // one miss: the second question
w.turned = true
const fresh = label => { w.label = label; w.asked = 0; w.wrong = 0 }
const back = page.getByTestId('welcome-back')
const exact = name => page.getByRole('button', { name, exact: true })
const home = async () => { await page.goto(`${base}/`); await page.getByTestId('plan-progress').waitFor() }
const open = async ({ slug, lesson }, query = '') => { await page.goto(`${base}/course/${slug}/lesson/${lesson}${query}`) }
const reloadToWelcome = async text => {
  await page.reload(); await back.waitFor()
  assert.ok((await back.innerText()).includes(text), `"${text}" in "${(await back.innerText()).replace(/\n/g, ' ')}"`)
}
const type = async value => { for (const ch of String(value)) await exact(ch).tap(); await exact('Check answer').tap() }
const fact = async () => {
  const [a, op, b] = (await page.getByTestId('answer').locator('xpath=..').locator('> span').allInnerTexts()).map(t => t.trim())
  return { text: `${a}${op}${b}`, answer: op === '+' ? Number(a) + Number(b) : Number(a) - Number(b) }
}
const finish = async () => {
  await exact('Done').or(exact('All done for today')).tap()
  await page.waitForURL(url => url.pathname === '/'); await page.getByTestId('plan-progress').waitFor()
}

try {
  await page.goto(`${base}/`)
  await page.evaluate(steps => {
    localStorage.clear(); localStorage.setItem('fixture:grade2', '1')
    localStorage.setItem('fixture:plan_template:rush', JSON.stringify(steps.map(s => ({ kind: 'course_lesson', config: { course: s.slug, lesson_number: s.lesson }, paid: Boolean(s.paid), label: s.slug }))))
    localStorage.setItem('fixture:child_settings:rush', JSON.stringify({ any_order: true }))
  }, STEPS)
  await page.goto(`${base}/parent/family`)
  await page.getByRole('button', { name: /^Rush/ }).tap()
  await page.getByTestId('plan-progress').waitFor()
  assert.equal(await page.locator('.plan-step').count(), STEPS.length)

  const ONLY = process.env.ONLY
  /* ---------- every kind: leave after some answers, reload, go on ---------- */
  const typed = 14
  const MIDDLE = {
    'math-facts': { play: { upTo: 6 }, welcome: 'You are on question 6 of 20.', now: async () => (await fact()).text, result: '19 of 20 right the first time' },
    'math-practice': { play: { upTo: 4 }, welcome: 'You are on question 4 of 10.', now: () => page.getByTestId('prompt').innerText(), result: '9 of 10 right the first time' },
    'word-work-2': { play: { upTo: 4 }, welcome: 'You are on part 2 of 4.', now: async () => (await prop(page.locator('main'), 'step')).word },
    'grammar-2': { play: { upTo: 4, gentle: true }, then: { from: 4, gentle: true }, welcome: 'You are on question 5 of 11.', now: () => page.locator('.bg-amber-50').first().innerText(), result: '10 / 11 first try' },
    'mind-quest': { play: { upTo: 3 }, welcome: 'You are on puzzle 4 of 9.', now: () => page.getByTestId('cog-prompt').innerHTML(), result: '8 of 9 puzzles right' },
    'typing-1': { play: { upTo: typed }, then: { from: typed }, welcome: 'You are on line 2 of 6.', now: () => page.locator('[data-testid=typing-line]').innerText() },
  }
  for (const [i, step] of (ONLY ? [] : STEPS.slice(0, 6)).entries()) {
    const content = contentOf(step), plan = MIDDLE[step.slug]
    const player = PLAYERS[content.type]
    fresh(step.slug)
    const [paidBefore, eventsBefore] = [(await wallet()).length, (await stored('fixture:skill_events')).length]
    await open(step)
    await player(w, content, plan.play)
    await page.waitForTimeout(300)
    const asked = await plan.now()
    assert.equal((await memories()).length, 1, `${step.slug}: kept`)
    assert.equal((await events(eventsBefore)).length, 0, 'nothing is reported halfway')
    await reloadToWelcome(plan.welcome)
    if (step.slug === 'math-facts') for (const [name, size] of Object.entries({ landscape: LANDSCAPE, portrait: PORTRAIT, phone: PHONE })) {
      await page.setViewportSize(size); await page.waitForTimeout(150); await page.screenshot({ path: `${dir}/welcome-${name}.png` })
    }
    await page.setViewportSize(LANDSCAPE)
    // Look, leave with the X, and come back once more: still there, still the same.
    await exact('Keep going').tap(); await page.waitForTimeout(300)
    assert.equal(await plan.now(), asked, `${step.slug}: the same question`)
    await page.getByRole('button', { name: 'Exit' }).first().tap().catch(() => page.goBack())
    await page.getByTestId('plan-progress').waitFor()
    assert.equal(await doneSteps(), i, `${step.slug}: not ticked yet`)
    await open(step); await back.waitFor()
    await player(w, content, plan.then || {})
    if (plan.result) assert.ok((await page.locator('body').innerText()).includes(plan.result), `${step.slug}: ${plan.result} in ${(await page.locator('body').innerText()).slice(0, 200)}`)
    if (step.slug === 'word-work-2') { const [, right, total] = (await page.getByTestId('first-try').innerText()).match(/(\d+) of (\d+)/); assert.ok(total - right >= 2, 'the sorting and building misses are still there') }
    if (step.slug === 'typing-1') assert.match(await page.getByTestId('typing-accuracy').innerText(), /^9\d% right|^8\d% right/)
    await finish()
    await page.waitForFunction(n => document.querySelectorAll('.plan-step.is-done').length === n, i + 1)
    assert.deepEqual(await memories(), [], `${step.slug}: forgotten once it is saved`)
    assert.equal((await wallet()).length - paidBefore, step.paid ? 1 : 0, `${step.slug}: paid ${step.paid ? 'once' : 'nothing'}`)
    const reported = await events(eventsBefore)
    assert.equal(new Set(reported.map(r => r.skill)).size, reported.length, `${step.slug}: each skill reported once`)
    // A fact belongs to exactly one of the within 10 and within 20 skills.
    if (step.slug === 'math-facts') assert.deepEqual(['attempts', 'correct'].map(k => reported.reduce((n, r) => n + r[k], 0)), [20, 19])
    if (step.slug === 'math-practice') assert.deepEqual([Math.max(...reported.map(r => r.attempts)), Math.max(...reported.map(r => r.correct))], [10, 9])
    if (content.type === 'quiz_game') for (const r of reported) { const n = content.questions.filter(q => q.skill === r.skill).length; if (n) assert.equal(r.attempts, n) }
    if (step.slug === 'math-facts') {
      const rows = await stored('fixture:flashcard_progress')
      assert.equal(rows.reduce((n, r) => n + r.correct_count + r.incorrect_count, 0), 20, 'each fact counted once')
    }
    console.log(`ok ${step.slug}: left partway, came back, counted once`)
  }

  /* ---------- a miss survives leaving on the answer, and Start over ---------- */
  const facts2 = STEPS[6]
  await open(facts2); await exact('Start').tap()
  const first = await fact(); await type(first.answer)
  await page.waitForTimeout(100)
  const missed = await fact(); await type(missed.answer === 9 ? 8 : missed.answer + 1)
  await exact('Got it').waitFor()
  await reloadToWelcome('You are on question 2 of 20.')
  await exact('Keep going').tap()
  assert.notEqual((await fact()).text, missed.text, 'the missed one waits at the end')
  await page.reload(); await back.waitFor()
  await exact('Start over').tap()
  assert.equal((await fact()).text, first.text, 'the same questions from the top')
  await page.evaluate(() => localStorage.setItem('fixture:fail-plan-finish', '1'))
  for (let i = 0; i < 20; i++) { await type((await fact()).answer); await page.waitForTimeout(60) }
  await page.getByText('19 of 20 right the first time').waitFor()
  /* ---------- and a save that failed is not lost either ---------- */
  await exact('Retry save').waitFor()
  const [paid, sent] = [(await wallet()).length, (await stored('fixture:skill_events')).length]
  await reloadToWelcome('You did it all.')
  await page.screenshot({ path: `${dir}/welcome-finished.png` })
  await page.evaluate(() => localStorage.removeItem('fixture:fail-plan-finish'))
  await exact('Save my work').tap()
  await page.getByText('19 of 20 right the first time').waitFor()
  await finish()
  assert.equal((await wallet()).length, paid + 1, 'paid once')
  assert.equal((await stored('fixture:skill_events')).length, sent, 'mastery was sent the first time only')
  assert.deepEqual(await memories(), [])
  console.log('ok a miss survives leaving and Start over; a failed save is finished later')

  /* ---------- extra practice and the preview keep out of the plan's attempt ---------- */
  const practice = STEPS[7]
  await open(practice); await exact('Start').tap()
  await page.getByTestId('prompt').waitFor(); await page.waitForTimeout(100)
  const planKept = (await memories())[0]
  assert.match(planKept, /:rush:plan:/)
  const dataOf = key => page.evaluate(k => JSON.stringify(JSON.parse(localStorage.getItem(k)).data), key)
  const planData = await dataOf(planKept)
  await open({ slug: 'math-practice', lesson: 5 }, '?from=path')
  await exact('Start').tap(); await page.getByTestId('prompt').waitFor()
  assert.equal((await memories()).filter(k => k.includes(':extra:')).length, 1)
  assert.equal(await dataOf(planKept), planData)
  // Started, nothing answered: the plain start screen, but the same first problem.
  await open(practice)
  const promptAt = async () => { await exact('Start').tap(); return JSON.stringify(await prop(page.getByTestId('prompt'), 'item')) }
  const one = await promptAt(); await page.reload()
  assert.equal(await promptAt(), one, 'reloading does not deal easier questions')
  console.log('ok extra practice has its own memory; reloading does not deal new questions')

  /* ---------- the check-up: the exact question ---------- */
  await open(STEPS[9]); await page.getByTestId('checkpoint-intro').waitFor(); await exact('Start').tap()
  const survey = page.getByTestId('survey')
  await survey.waitFor(); await page.getByTestId('survey-choice').first().tap(); await exact('Next').tap()
  const second = await survey.locator('h1').innerText()
  await page.reload(); await exact('Keep going').tap()
  assert.equal(await survey.locator('h1').innerText(), second, 'the second survey question, not the first')
  for (let i = 0; i < 5 && await survey.count(); i++) { await page.getByTestId('survey-choice').first().tap(); await exact('Next').tap(); await page.waitForTimeout(1000) }
  for (let i = 0; i < 3; i++) { await page.getByTestId('fact').waitFor(); await type((await fact()).answer); await page.getByTestId('got-it').waitFor(); await page.getByTestId('got-it').waitFor({ state: 'detached' }) }
  const [checkFact, count] = [(await fact()).text, await page.getByText(/^4 of \d+$/).innerText()]
  // The last save never reached the database (closed right after the tap).
  await page.evaluate(() => { const runs = JSON.parse(localStorage.getItem('fixture:checkpoint_runs')); const id = Object.keys(runs[0].results.sections).pop(); runs[0].results.sections[id].answers.pop(); localStorage.setItem('fixture:checkpoint_runs', JSON.stringify(runs)) })
  await page.reload(); await page.getByText('Welcome back!', { exact: false }).waitFor(); await exact('Keep going').tap()
  assert.equal((await fact()).text, checkFact); assert.equal(await page.getByText(/^4 of \d+$/).innerText(), count)
  await type((await fact()).answer); await page.getByTestId('got-it').waitFor()
  assert.equal((await stored('fixture:checkpoint_runs')).length, 1, 'still one run')
  console.log('ok check-up: the exact question, also when the last save was lost')

  /* ---------- a new school day starts fresh ---------- */
  await open(STEPS[8]); await exact('Start').tap(); await type((await fact()).answer); await page.waitForTimeout(100)
  assert.ok((await memories()).length >= 3)
  await page.evaluate(() => localStorage.setItem('walk:shift', String(86400000)))
  await home()
  await page.getByRole('link', { name: 'Start' }).first().tap()
  await exact('Start').waitFor()
  assert.equal(await back.count(), 0)
  assert.deepEqual(await memories(), [], 'yesterday is cleaned up')
  console.log('ok a new day starts fresh')
  for (const issue of w.issues) console.log(`  look: ${issue}`)
  assert.deepEqual(errors, [])
  console.log('PASS: every practice lesson goes on where he left it, counts once and pays once')
} catch (error) {
  await page.screenshot({ path: `${dir}/STOPPED.png` }).catch(() => {})
  console.log(`STOPPED at ${w.label} ${page.url()}\n${(await page.locator('body').innerText().catch(() => '')).slice(0, 500)}\n${errors.join('\n')}`)
  throw error
} finally { await browser.close() }
