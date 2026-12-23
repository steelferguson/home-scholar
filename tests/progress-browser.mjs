// Offline browser check for the parent's Progress section
// (src/components/family/progress) on its own page, tests/progress.html:
// course pace and semester dates, the skills drill-down, the lesson library
// with answer keys, and the preview, which must not write anything.
// Usage: PORT=5203 node tests/profiles-serve.mjs & PORT=5203 node tests/progress-browser.mjs [/abs/path/package.json with playwright]
// BASE_URL overrides http://127.0.0.1:$PORT (5191). Screenshots go to SCREENSHOT_DIR when it is set.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const shots = process.env.SCREENSHOT_DIR
const base = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 5191}`
const SIZES = [['ipad-landscape', 1024, 768], ['ipad-portrait', 768, 1024], ['phone', 390, 844]]
const browser = await chromium.launch()
const errors = []
try {
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, hasTouch: true, reducedMotion: 'reduce' })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  const fetched = []
  page.on('request', request => { if (/\/content\/[^/]+\/lesson_/.test(request.url())) fetched.push(new URL(request.url()).pathname) })
  const everySize = async name => {
    for (const [size, width, height] of SIZES) {
      await page.setViewportSize({ width, height }); await page.waitForTimeout(120)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} at ${size}: no sideways scroll`)
      if (shots) await page.screenshot({ path: `${shots}/progress-${name}-${size}.png` })
    }
    await page.setViewportSize({ width: 1024, height: 768 })
  }
  const storage = () => page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))
  const open = async (setup = {}) => {
    await page.goto(`${base}/tests/progress.html`)
    await page.evaluate(items => { localStorage.clear(); for (const [k, v] of Object.entries(items)) localStorage.setItem(k, v) }, setup)
    await page.reload()
  }
  const tab = name => page.getByRole('tab', { name }).click()
  const row = (lessonId, day) => ({ profile_id: 'rush', lesson_id: lessonId, status: 'completed', completed_at: `${day}T18:00:00Z` })
  const seeded = {
    'fixture:grade2': '1', 'fixture:skills': 'sample',
    'fixture:user_progress': JSON.stringify([row('checkups-1', '2026-12-01'), ...[1, 2, 3].map(n => row(`math-ideas-${n}`, `2026-12-0${n + 1}`)), row('reading-2-1', '2026-12-08'),
      { ...row('science-2-1', '2026-12-09'), profile_id: 'zinc' }]),
  }

  // 1. Courses and pace.
  await open(seeded)
  await page.getByTestId('pace-summary').waitFor()
  assert.equal(fetched.length, 0, 'no lesson file is loaded for the overview')
  const ideas = page.getByTestId('pace-math-ideas')
  await ideas.getByText('3 of 52').waitFor(); await ideas.getByText('Dec 4').waitFor()
  assert.match(await page.getByTestId('pace-science-2').innerText(), /0 of 20/, 'another child’s progress is not his')
  assert.equal(await page.getByTestId('pace-math-facts').getAttribute('data-status'), 'daily')
  assert.equal(await page.getByTestId('pace-times-tables').count(), 0)
  await everySize('courses')

  // Semester dates: refused when backward, saved, and the estimates follow.
  const semester = page.getByTestId('semester')
  await semester.getByRole('button', { name: 'Change dates' }).click()
  await semester.getByLabel('First day').fill('2030-01-07'); await semester.getByLabel('Last day').fill('2029-01-07')
  await semester.getByRole('button', { name: 'Save dates' }).click()
  await semester.getByText('The end date has to be after the start date.').waitFor()
  await semester.getByRole('button', { name: '18 weeks from the first day' }).click()
  assert.equal(await semester.getByLabel('Last day').inputValue(), '2030-05-10')
  await semester.getByRole('button', { name: 'Save dates' }).click()
  await semester.getByText('Saved.').waitFor()
  await semester.getByText('Semester: Jan 7, 2030 to May 10, 2030').waitFor()
  // The recommended plan reaches everything; one with math practice on two days does not, and says what would fix it.
  await page.getByText('Nothing needs a change.').waitFor()
  assert.equal(await page.getByTestId('pace-math-practice').getAttribute('data-status'), 'on_pace')
  await page.evaluate(() => localStorage.setItem('fixture:plan_template:rush', JSON.stringify([{ kind: 'rotate', config: { courses: ['math-ideas', 'math-practice'], mode: 'weekday' }, paid: false, label: null }])))
  await page.reload()
  await page.getByTestId('pace-math-practice').getByText(/Add \d more Math Practice days a week/).waitFor()
  assert.equal(await page.getByTestId('pace-math-practice').getAttribute('data-status'), 'late')
  await page.evaluate(() => localStorage.removeItem('fixture:plan_template:rush'))
  await page.reload()
  await semester.getByText('Semester: Jan 7, 2030 to May 10, 2030').waitFor()
  // A next lesson opens its parent view in the library.
  await ideas.getByRole('button', { name: 'Hundreds, Tens and Ones' }).click()
  await page.getByTestId('lesson-key').waitFor()
  assert.equal(await page.getByTestId('lesson-list-math-ideas-18').getAttribute('aria-expanded'), 'true')
  assert.deepEqual([...new Set(fetched)], ['/content/math-ideas/lesson_18.json'], 'only the opened lesson is fetched')

  // 2. Skills.
  await tab('Skills')
  const changes = page.getByTestId('week-changes')
  await changes.getByText('Stuck', { exact: true }).waitFor()
  await page.getByTestId('skill-facts.sub.within10').waitFor()
  assert.equal(await page.getByTestId('skill-facts.sub.within10').getAttribute('data-state'), 'due')
  await changes.getByRole('button', { name: 'Figure it out' }).click()
  const panel = page.getByTestId('skill-panel')
  await panel.getByText('TEKS 2.6F').waitFor()
  await panel.getByText('At home:').waitFor(); await panel.getByText('0 of 1 first try').waitFor()
  await everySize('skills')
  await panel.getByRole('button', { name: /^Show all/ }).click() // lessons already done come last
  await panel.getByRole('button', { name: 'The Pancake Surprise' }).click()

  // 3. The answer key of a passage: every answer, with its proof.
  const key = page.getByTestId('lesson-key')
  await key.getByText('He was covered in flour.', { exact: true }).waitFor()
  await key.getByText(/He stirred so fast that a puff of flour flew up and landed on Biscuit, their dog\.$/).waitFor()
  await everySize('passage')

  // Every type opens, from a search.
  const search = page.getByLabel('Find a lesson')
  for (const [slug, n, title, type, text] of [
    ['grammar-2', 5, 'Verbs: Past', 'quiz_game', 'Tomorrow we will play soccer.'], ['word-work-2', 5, 'Bossy r: ar and or', 'word_work', 'Word list'],
    ['writing-2', 1, 'The Day My Shoes', 'writing_prompt', 'What to look for when you rate it'], ['science-2', 3, 'Heating and Cooling', 'visual', 'Try it at home: Melt Race'],
    ['math-practice', 12, 'Add and Regroup', 'skill_practice', 'Sample problems'], ['mind-quest', 1, 'Number Patterns', 'cog_practice', 'Sample puzzles'],
    ['typing-1', 3, 'S and L', 'typing_practice', 'the left ring finger'], ['checkups', 1, 'Getting Started', 'checkpoint', 'Sitting 1'], ['math-facts', 2, 'Subtraction', 'math_practice', 'Sample problems']]) {
    await search.fill(title)
    await page.getByTestId(`lesson-list-${slug}-${n}`).click()
    await page.locator(`[data-testid=lesson-key][data-type=${type}]`).getByText(text).first().waitFor()
  }
  await search.fill('zzzz'); await page.getByTestId('library-empty').waitFor(); await search.fill('')

  // Tomorrow: a weekday, lessons in plan order; today's fixture plan has the next idea, so tomorrow has one after it or another course.
  const tomorrow = page.getByTestId('tomorrow')
  assert.match(await tomorrow.locator('h4').innerText(), /^Next school day: (Mon|Tue|Wed|Thu|Fri), /)
  assert.ok(await tomorrow.locator('.pg-lesson').count() >= 6)
  await tomorrow.getByText('Handwriting on paper').waitFor()
  await everySize('library')

  // 4. The preview is the real player and writes nothing, start to finish.
  const preview = page.getByTestId('lesson-preview')
  const tryIt = async (title, slug, n) => {
    await search.fill(title)
    const lessonRow = page.getByTestId(`lesson-list-${slug}-${n}`)
    if (await lessonRow.getAttribute('aria-expanded') === 'false') await lessonRow.click()
    await page.getByRole('button', { name: 'Try it like Rush sees it' }).click()
    await preview.waitFor()
  }
  const before = await storage()
  await tryIt('Subtraction', 'math-facts', 2)
  await preview.getByRole('button', { name: 'Start' }).click()
  for (let i = 0; i < 60 && !await preview.getByText('Set complete!').isVisible(); i++) {
    const [a, b] = (await preview.locator('[aria-live=polite]').first().innerText()).split(/[^0-9]+/).filter(Boolean).map(Number)
    for (const digit of String(a - b)) await preview.getByRole('button', { name: digit, exact: true }).click()
    await preview.getByRole('button', { name: 'Check answer' }).click()
  }
  await preview.getByText('Set complete!').waitFor()
  await preview.getByRole('button', { name: 'Done' }).click()
  assert.equal(await preview.count(), 0)
  // A kid visual lesson looks the child up itself: with Rush active it must still report nothing.
  await tryIt('What Is a Map?', 'social-2', 1)
  await preview.getByTestId('kid-lesson').waitFor()
  await everySize('preview')
  const bar = await preview.locator('.pg-preview-bar').boundingBox(), lesson = await preview.getByTestId('kid-lesson').boundingBox()
  assert.ok(lesson.y >= bar.y + bar.height - 1, 'the lesson sits below the preview bar')
  await page.keyboard.press('Escape'); assert.equal(await preview.count(), 0)
  await tryIt('The Pancake Surprise', 'reading-2', 1)
  await preview.getByText('The Pancake Surprise').first().waitFor()
  if (shots) await page.screenshot({ path: `${shots}/progress-preview-reading.png` })
  await preview.getByRole('button', { name: 'Close preview' }).click()
  // A visual lesson all the way to Finish, answering its questions.
  await tryIt('Rules and Laws', 'social-2', 7)
  await finishKidLesson(preview, page)
  await page.waitForTimeout(500) // a report would go out in the background
  assert.equal(await storage(), before, 'previews leave no trace: no progress, pay, skills or work items')

  // 5. A lesson file that fails can be retried.
  await context.route('**/content/reading-2/lesson_02.json', route => route.abort())
  await search.fill('Armadillos'); await page.locator('.pg-course .pg-lesson button').first().click()
  await page.getByText('This lesson did not load. Check the connection.').waitFor()
  await context.unroute('**/content/reading-2/lesson_02.json')
  await page.getByRole('button', { name: 'Try again' }).click()
  await key.getByText('What does an armadillo use to find food?', { exact: false }).waitFor()

  // 6. Without the scripts: a plain line, and everything else still works.
  await open({ ...seeded, 'fixture:semester': 'missing', 'fixture:skills': 'missing', 'fixture:report': '' })
  await semester.getByRole('button', { name: 'Change dates' }).click()
  await semester.getByRole('button', { name: 'Save dates' }).click()
  await semester.getByText(/setup_semester\.sql/).waitFor()
  await tab('Skills'); await page.getByText('scripts/setup_skills.sql').waitFor()
  await open({ ...seeded, 'fixture:report': 'missing' })
  await page.getByTestId('pace-summary').waitFor()
  await tab('Skills'); await page.getByText(/need the reports/).waitFor()

  assert.deepEqual(errors, [])
  console.log('PASS: progress and lesson library: pace, semester dates, skills, answer keys for every type, previews that write nothing, retry, missing scripts, three sizes')
} finally { await browser.close() }

// Steps through a kid lesson, trying each control until Next unlocks.
async function finishKidLesson(preview, page) {
  for (let step = 0; step < 30; step++) {
    const next = preview.getByTestId('kid-next')
    for (let tries = 0; tries < 120 && await next.getAttribute('data-locked') === 'yes'; tries++) {
      const buttons = preview.locator('main button:enabled:not([data-hear-word])') // not the words he can tap to hear
      const count = await buttons.count()
      if (count) await buttons.nth(tries % count).click({ timeout: 1000 }).catch(() => {})
      await page.waitForTimeout(30)
    }
    assert.equal(await next.getAttribute('data-locked'), 'no', `step ${step + 1} unlocks`)
    await next.click()
    if (await preview.getByTestId('kid-celebration').isVisible()) break
  }
  await preview.getByRole('button', { name: 'All done' }).click()
  assert.equal(await preview.count(), 0)
}
