// Offline browser check for reading: the proof coach (a first miss opens the
// text without giving the answer, the right sentence is pinned, two wrong ones
// narrow it and a third shows it), "It does not say", going on after a reload,
// the kinds of slips saved for the parent, and a chapter 2 with its "Before
// you read" step and recap. Screenshots at iPad and phone sizes go to SCREENSHOT_DIR.
// Usage: PORT=5224 node tests/profiles-serve.mjs & BASE_URL=http://127.0.0.1:5224 node tests/reading-coach-browser.mjs [/abs/path/package.json with playwright]
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const shots = process.env.SCREENSHOT_DIR || tmpdir()
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const SIZES = { wide: { width: 1024, height: 768 }, tall: { width: 768, height: 1024 }, phone: { width: 390, height: 844 } }
const read = path => JSON.parse(readFileSync(new URL(`../public/content/${path}`, import.meta.url), 'utf8'))
const pancake = read('reading-2/lesson_01.json'), chapter2 = read('reading-stories/lesson_02.json')
const browser = await chromium.launch()
const errors = []
try {
  const context = await browser.newContext({ viewport: SIZES.wide, hasTouch: true, reducedMotion: 'reduce' })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  const button = (name, exact = true) => page.getByRole('button', { name, exact })
  const choice = text => page.locator('main').getByRole('button', { name: text, exact: true })
  const hunt = page.getByTestId('coach-hunt')
  const sentence = id => hunt.locator(`[data-sentence="${id}"]`)
  const stage = () => hunt.getAttribute('data-stage')
  // Every new screen at each size: nothing wider than the screen, and the
  // button he needs next is on it.
  const everySize = async (name, needed) => {
    for (const [size, viewport] of Object.entries(SIZES)) {
      await page.setViewportSize(viewport); await page.waitForTimeout(250)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${name} at ${size}: no sideways scrolling`)
      if (needed) {
        const box = await needed.boundingBox()
        assert.ok(box && box.x >= 0 && box.x + box.width <= viewport.width && box.y >= 0 && box.y + box.height <= viewport.height, `${name} at ${size}: the button is on the screen ${JSON.stringify(box)}`)
      }
      await page.screenshot({ path: `${shots}/coach-${name}-${size}.png` })
    }
    await page.setViewportSize(SIZES.wide)
  }
  const finishReading = async () => {
    await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => b.innerText.includes('I finished reading') && !b.disabled), null, { timeout: 25000 })
    await button('I finished reading').click()
  }
  const answer = async (q, right = true) => {
    if (q.type === 'find_evidence') await page.locator(`main [data-sentence="${[].concat(q.answer)[0]}"]`).click()
    else if (q.type === 'in_text') await page.locator('main button', { hasText: { yes: 'The text says this.', no: 'The text says something different.', not_said: 'The text does not tell us.' }[q.answer] }).click()
    else if (q.type === 'sequence') for (const item of q.items) await choice(item).click()
    else await choice(q.choices[right ? q.answer : (q.answer + 1) % q.choices.length]).click()
    await button('Check').click()
  }
  const next = async () => { await button('Next').click(); await page.waitForTimeout(80) }

  await page.goto(`${base}/parent/family`)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('fixture:grade2', '1')
    localStorage.setItem('fixture:course_assignments', JSON.stringify(['reading-2', 'reading-stories'].map(course_id => ({ profile_id: 'rush', course_id }))))
  })
  await page.reload()
  await page.getByRole('button', { name: /^Rush/ }).click()
  await page.waitForURL(`${base}/`)

  // ---- The proof coach ----
  const [q1, q2, , q4, q5] = pancake.questions
  await page.goto(`${base}/course/reading-2/lesson/1?from=path`)
  await finishReading()

  // 1. A first miss: his slip in kid words, the text opens, no answer.
  await answer(q1, false)
  await hunt.waitFor()
  assert.equal(await page.getByTestId('coach-nudge').innerText(), 'Good thinking, but does the story SAY that? Go back and find a clue.')
  assert.equal(await stage(), 'hunt')
  assert.ok(!(await hunt.innerText()).includes(q1.choices[q1.answer]), 'the answer is not on the hunt screen')
  assert.equal(await page.getByTestId('reveal').count(), 0)
  assert.equal(await hunt.locator('p.bg-yellow-200').count(), 0, 'nothing is marked')
  await everySize('hunt', button('I need help'))
  // 2. The right sentence, then back to the choices with it pinned.
  await sentence('p2.s4').click()
  assert.equal(await stage(), 'found')
  await everySize('found', button('Back to the question'))
  await button('Back to the question').click()
  assert.match(await page.getByTestId('coach-pin').innerText(), /Your clue:\s*He stirred so fast/)
  assert.ok(await choice(q1.choices[(q1.answer + 1) % 3]).isDisabled(), 'the wrong pick stays crossed out')
  await everySize('pinned')
  // 3. Leave now and come back: same question, the miss and the clue still there, no reading lock.
  await page.reload()
  await page.getByTestId('welcome-back').waitFor()
  assert.match(await page.getByTestId('welcome-back').innerText(), /question 1 of 6/)
  assert.equal(await button('I finished reading').count(), 0, 'he does not read it all again')
  assert.match(await page.getByTestId('coach-pin').innerText(), /He stirred so fast/)
  await button('Look back').click()
  await page.getByRole('dialog', { name: 'The text' }).getByText('Saturday was').waitFor()
  await button('Back to the question').click()
  await everySize('welcome-back')
  // 4. Right this time: the clue, then what it tells.
  await answer(q1)
  const step = await page.getByTestId('thinking-step').innerText()
  assert.match(step, /The story says:.*puff of flour/s)
  assert.match(step, /So you can tell:.*He was covered in flour/s)
  await everySize('thinking-step', button('Next'))
  await next()

  // 5. Tapping the proof: right the first time gets one line.
  await answer(q2)
  assert.equal(await page.getByTestId('proof-beat').innerText(), 'You found the proof.')
  await next()

  // 6. "It does not say": a miss explains, and sends him looking for nothing.
  await page.locator('main button', { hasText: 'The text says this.' }).click()
  await button('Check').click()
  assert.equal(await hunt.count(), 0)
  assert.match(await page.getByTestId('reveal').innerText(), /There is none\. So the answer is: it does not say\./)
  assert.ok(!/yellow/.test(await page.locator('body').innerText()))
  await button('Look back').click()
  assert.equal(await page.locator('[role="dialog"] p.bg-yellow-200').count(), 0, 'no yellow part')
  await button('Back to the question').click()
  await everySize('not-said', button('Next'))
  await next()

  // 7. An order: wrong sentence twice narrows it to the paragraph, a third shows it.
  for (const item of [...q4.items].reverse()) await choice(item).click()
  await button('Check').click()
  await hunt.getByText('Tap the sentence that tells what comes FIRST.').waitFor()
  await sentence('p5.s1').click()
  assert.equal(await stage(), 'hunt')
  await hunt.getByText('Not that one.').waitFor()
  // Reload in the middle of the hunt: still in it, with that try remembered.
  await page.reload()
  await hunt.waitFor()
  assert.match(await sentence('p5.s1').getAttribute('class'), /line-through/)
  await sentence('p5.s2').click()
  assert.equal(await stage(), 'narrow')
  assert.equal(await hunt.locator('p.bg-yellow-200').getAttribute('data-paragraph'), 'p2')
  await everySize('narrow', button('I need help'))
  await sentence('p2.s1').click()
  assert.equal(await stage(), 'shown')
  assert.match(await sentence('p2.s2').getAttribute('class'), /green/)
  await button('Back to the question').click()
  await page.getByTestId('coach-pin').getByText('This comes first:').waitFor()
  await answer(q4); await next()

  // 8. A word: its meaning is not on the hunt screen.
  await answer(q5, false)
  assert.equal(await hunt.locator('[data-hear-word="tiptoed"]').count(), 0)
  await button('I need help').click(); await button('I need help').click()
  await button('Back to the question').click()
  await answer(q5, false).catch(() => {}) // the wrong pick is locked
  await answer(q5); await next()

  // 9. A typed answer is kept too, and the first tries are honest at the end.
  await page.locator('#short-response').fill('Happy because')
  await page.reload()
  assert.equal(await page.locator('#short-response').inputValue(), 'Happy because')
  await button('Save').click()
  await page.getByTestId('stars').waitFor()
  assert.match(await page.locator('body').innerText(), /1 of 5 right the first time/)
  await page.waitForFunction(() => !Object.keys(localStorage).some(k => k.startsWith('lesson-memory:')))
  await page.reload()
  await button('I finished reading').waitFor() // a finished attempt starts fresh
  assert.equal(await page.getByTestId('welcome-back').count(), 0)

  // ---- Chapter 2 ----
  await page.goto(`${base}/course/reading-stories/lesson/2?from=path`)
  await page.getByTestId('before-you-read').waitFor()
  const [b1, b2] = chapter2.recap.questions
  assert.equal(await page.getByTestId('recap-text').count(), 0, 'from memory first')
  assert.equal(await button('Look back').count(), 0)
  await everySize('before-you-read', button('Check'))
  await answer(b1); await page.getByText('You remembered!').waitFor(); await next()
  await answer(b2, false)
  await page.getByTestId('recap-dialog').waitFor()
  await everySize('recap-dialog', button('Back to the question'))
  await button('Back to the question').click()
  await answer(b2); await page.getByText('Now you remember.').waitFor(); await next()
  await page.getByTestId('story-so-far').waitFor()
  assert.match(await page.getByTestId('recap-prediction').innerText(), /digging a hole\. Is that right\?/)
  await everySize('story-so-far')
  await page.reload()
  await page.getByTestId('story-so-far').waitFor()
  await button('Read Chapter 2').click()
  await page.getByText('Chapter 2 of 5').waitFor()
  await everySize('chapter')
  await finishReading()
  assert.match(await page.getByTestId('prediction-check').innerText(), /That was right!.*a hole under the fence/s)
  await everySize('prediction-check')
  for (const q of chapter2.questions) {
    if (q === chapter2.questions[0]) await everySize('chapter-question')
    await answer(q)
    if (q === chapter2.questions[3]) assert.match(await page.getByTestId('proof-beat').innerText(), /3 proofs in a row/)
    if (q === chapter2.questions[3]) await everySize('three-proofs', button('Next'))
    if (q.predict) await page.getByText('Read the next chapter to see if you are right.').waitFor()
    await next()
  }
  await page.getByTestId('stars').waitFor()
  assert.match(await page.locator('body').innerText(), /7 of 8 right the first time/)
  await page.getByText('Chapter 3 is waiting for you.').waitFor()
  await everySize('chapter-end')
  assert.deepEqual(errors, [])
  console.log('PASS: the coach opens the text without the answer, pins his sentence, narrows then shows it; "It does not say" explains; a reload goes on from the same question; chapter 2 asks from memory, recaps and checks the prediction')
} finally { await browser.close() }
