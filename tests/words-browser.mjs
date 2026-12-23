// Offline browser check for tappable words: a reading passage and a science
// lesson, the card (sound asked for, meaning, slow, syllables when silent),
// hearing a word while picking a sentence, the tap saved for the parent, and
// the parent's "Words he asked to hear" with its printed practice list.
// Screenshots at iPad and phone sizes go to SCREENSHOT_DIR.
// Usage: PORT=5204 node tests/profiles-serve.mjs & BASE_URL=http://127.0.0.1:5204 node tests/words-browser.mjs [/abs/path/package.json with playwright]
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const shots = process.env.SCREENSHOT_DIR || tmpdir()
const base = process.env.BASE_URL || 'http://127.0.0.1:5191'
const SIZES = { wide: { width: 1024, height: 768 }, tall: { width: 768, height: 1024 }, phone: { width: 390, height: 844 } }
const browser = await chromium.launch()
const errors = []
try {
  const context = await browser.newContext({ viewport: SIZES.wide, hasTouch: true })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  // A voice that records what it was asked to say. window.__mute: no sound.
  await context.addInitScript(() => {
    window.__spoken = []
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
    const synth = { speaking: false, pending: false, getVoices: () => [{ name: 'Samantha', lang: 'en-US', localService: true }], addEventListener() {}, removeEventListener() {}, cancel() {}, resume() {},
      speak(u) { window.__spoken.push([u.text, u.rate]); setTimeout(() => (window.__mute ? u.onerror?.({ error: 'synthesis-failed' }) : u.onstart?.()), 5) } }
    Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true })
  })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  const spoken = () => page.evaluate(() => window.__spoken)
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('fixture:word_taps') || '[]').map(r => [r.profile_id, r.word, r.lesson_id, r.taps]))
  const card = page.getByTestId('word-card')
  const word = w => page.locator(`[data-hear-word="${w}"]`).first()
  // The card is on the screen and never on the line of the tapped word.
  const checkPlace = async (w, size) => {
    await card.waitFor()
    await page.waitForTimeout(500) // the pop-in animation
    const [box, line] = [await card.boundingBox(), await word(w).evaluate(el => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return { top: b.top, bottom: b.bottom } })]
    const { width, height } = page.viewportSize()
    assert.ok(box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= height, `${w} at ${size}: the card fits the screen ${JSON.stringify(box)}`)
    assert.ok(box.y >= line.bottom || box.y + box.height <= line.top, `${w} at ${size}: the card is off the line ${JSON.stringify({ box, line })}`)
  }
  const everySize = async (w, name) => {
    for (const [size, viewport] of Object.entries(SIZES)) {
      await page.setViewportSize(viewport); await page.waitForTimeout(150)
      await word(w).scrollIntoViewIfNeeded()
      await word(w).click()
      await checkPlace(w, size)
      await page.screenshot({ path: `${shots}/${name}-${size}.png` })
      await page.keyboard.press('Escape')
      await card.waitFor({ state: 'detached' })
    }
    await page.setViewportSize(SIZES.wide)
  }

  await page.goto(`${base}/parent/family`)
  await page.evaluate(() => {
    localStorage.clear()
    localStorage.setItem('fixture:grade2', '1')
    localStorage.setItem('fixture:course_assignments', JSON.stringify(['reading-2', 'science-2', 'reading-skills'].map(course_id => ({ profile_id: 'rush', course_id }))))
  })
  await page.reload()
  await page.getByRole('button', { name: /^Rush/ }).click()
  await page.waitForURL(`${base}/`)

  // 1. A reading passage: tap, hear, meaning, again, slow, close.
  await page.goto(`${base}/course/reading-2/lesson/1?from=path`)
  await word('tiptoed').click()
  await card.getByText('walked very quietly on the tips of your toes').waitFor()
  assert.deepEqual((await spoken()).map(s => s[0]), ['tiptoed'], 'one word, nothing else')
  await card.getByRole('button', { name: 'Hear it again' }).click()
  await card.getByRole('button', { name: 'Slow' }).click()
  let said = await spoken()
  assert.equal(said.length, 3)
  assert.ok(said[2][1] < said[1][1], 'slow is slower')
  const line = await word('tiptoed').boundingBox()
  await page.mouse.click(line.x + line.width / 2, line.y + line.height / 2)
  said = await spoken()
  assert.deepEqual([said.length, said[3][1]], [4, said[2][1]], 'a second tap on the word says it slowly')
  await page.mouse.click(5, 5)
  await card.waitFor({ state: 'detached' })
  assert.deepEqual(await saved(), [['rush', 'tiptoed', 'reading-2-1', 1]])
  // By keyboard: Enter opens it, Tab stays inside, Escape goes back to the word.
  await word('golden').focus()
  await page.keyboard.press('Enter')
  await card.waitFor()
  for (let i = 0; i < 4; i++) await page.keyboard.press('Tab')
  assert.ok(await card.evaluate(el => el.contains(document.activeElement)))
  await page.keyboard.press('Escape')
  assert.equal(await page.evaluate(() => document.activeElement.dataset.hearWord), 'golden')
  await everySize('tiptoed', 'words-passage')

  // 2. No sound: the word in parts.
  await page.evaluate(() => { window.__mute = true })
  await word('tiptoed').click()
  await page.getByTestId('word-parts').getByText('tip · toed').waitFor()
  await checkPlace('tiptoed', 'silent')
  await page.screenshot({ path: `${shots}/words-silent.png` })
  await page.keyboard.press('Escape')
  await page.evaluate(() => { window.__mute = false })

  // 3. The questions: look back, then picking a sentence.
  const finished = page.getByRole('button', { name: 'I finished reading' })
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some(b => /I finished reading/.test(b.textContent) && !b.disabled), null, { timeout: 30000 })
  await finished.click()
  await page.getByRole('button', { name: /Look back/ }).click()
  await page.getByRole('dialog', { name: 'The text' }).locator('[data-hear-word="giggle"]').click()
  await card.getByText('to laugh in a small, silly way').waitFor()
  await page.screenshot({ path: `${shots}/words-lookback.png` })
  await card.getByRole('button', { name: 'Close' }).click()
  await page.getByRole('button', { name: 'Back to the question' }).click()
  await page.getByRole('button', { name: 'He was covered in flour.' }).click()
  await page.getByRole('button', { name: 'Check' }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByText('Tap a sentence to choose it.').waitFor()
  await page.getByTestId('word-row').getByRole('button', { name: /^golden/ }).click()
  await card.waitFor()
  await page.screenshot({ path: `${shots}/words-evidence.png` })
  await card.getByRole('button', { name: 'Close' }).click()
  assert.equal(await page.locator('[data-sentence][aria-pressed="true"]').count(), 0, 'hearing a word picks no sentence')
  await page.locator('[data-sentence="p2.s1"]').click()
  assert.equal(await page.locator('[data-sentence="p2.s1"]').getAttribute('aria-pressed'), 'true', 'a sentence with a hard word is still one tap')

  // 4. A science lesson.
  await page.goto(`${base}/course/science-2/lesson/1?from=path`)
  await word('matter').click()
  await card.getByText('anything that takes up space').waitFor()
  assert.deepEqual((await spoken()).map(s => s[0]), ['matter'])
  await page.keyboard.press('Escape')
  assert.equal(await page.getByTestId('kid-next').getAttribute('data-locked'), 'no')
  await everySize('matter', 'words-science')
  assert.ok((await saved()).some(r => r[1] === 'matter' && r[2] === 'science-2-1' && r[3] === 4), JSON.stringify(await saved()))
  // In a question the word is sound only: the meaning could be the answer.
  await page.goto(`${base}/course/science-2/lesson/12?from=path`)
  await page.getByTestId('kid-next').click()
  await page.getByTestId('kid-next').click()
  await page.getByText('Where does').waitFor()
  await word('moonlight').click()
  await card.waitFor()
  assert.equal(await card.getByText('the light we see').count(), 0)
  await page.screenshot({ path: `${shots}/words-question.png` })
  await page.keyboard.press('Escape')

  // Reading Detective: tapping a sentence answers, so the word is a button of
  // its own beside the text and hearing it answers nothing. (user_progress
  // resumes the lesson on the proof finder, step 4.)
  await page.evaluate(() => localStorage.setItem('fixture:user_progress', JSON.stringify([{ profile_id: 'rush', user_id: 'family', lesson_id: 'reading-skills-2', status: 'in_progress', last_position_seconds: 3 }])))
  await page.goto(`${base}/course/reading-skills/lesson/2?from=path`)
  await page.getByTestId('short-text').waitFor()
  await page.getByTestId('word-row').getByRole('button', { name: /^tossed/ }).click()
  await card.getByText('threw something with an easy throw').waitFor()
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${shots}/words-detective.png` })
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('[data-sentence][aria-pressed="true"]').count(), 0)
  assert.equal(await page.getByText('Read it again, then try another one').count(), 0, 'no answer was given')

  // 5. The tap works the same when the database script has not been run.
  await page.evaluate(() => localStorage.setItem('fixture:word-taps', 'missing'))
  const before = await saved()
  await page.goto(`${base}/course/science-2/lesson/6?from=path`)
  await word('force').click()
  await card.waitFor()
  assert.equal((await spoken()).length, 1)
  assert.deepEqual(await saved(), before)

  // 6. The parent's list.
  await page.goto(`${base}/tests/words-heard.html`)
  await page.getByTestId('words-missing').waitFor()
  await page.evaluate(() => {
    localStorage.removeItem('fixture:word-taps')
    const rows = JSON.parse(localStorage.getItem('fixture:word_taps'))
    const old = (w, taps, lesson, meaning) => ({ profile_id: 'rush', word: w, lesson_id: lesson, school_day: '2026-01-05', taps, meaning })
    localStorage.setItem('fixture:word_taps', JSON.stringify([...rows, old('evaporation', 9, 'reading-2-5', 'when warm water turns into a gas and floats up'), ...Array.from({ length: 12 }, (_, i) => old(`practice ${i + 1}`, 1, 'science-2-3', 'a word for the second page'))]))
  })
  await page.reload()
  const week = page.getByTestId('words-week'), all = page.getByTestId('words-all')
  await week.getByText('matter').first().waitFor()
  assert.match(await week.innerText(), /anything that takes up space[\s\S]*What Is It Like\?/)
  assert.equal(await week.getByText('evaporation').count(), 0, 'an old tap is not in this week')
  assert.match(await all.locator('li').first().innerText(), /evaporation[\s\S]*9 times/)
  assert.equal(await all.locator('li').count(), 8)
  await all.getByRole('button', { name: /Show all/ }).click()
  assert.ok(await all.locator('li').count() > 12)
  for (const [size, viewport] of Object.entries(SIZES)) {
    await page.setViewportSize(viewport)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${size}`)
    await page.screenshot({ path: `${shots}/words-parent-${size}.png` })
  }
  await page.getByRole('button', { name: 'Print a practice list' }).click()
  const sheet = page.getByTestId('practice-sheet')
  await sheet.waitFor()
  assert.equal(await sheet.locator('.print-page').count(), 2)
  assert.ok(await sheet.locator('tbody tr').count() > 10)
  assert.match(await sheet.locator('tbody tr').first().innerText(), /matter|tiptoed|golden|giggle|moonlight/, 'this week first')
  assert.deepEqual(await sheet.locator('.ps-body').evaluateAll(els => els.map(el => el.scrollHeight <= el.clientHeight + 2)), [true, true], 'the words fit their pages')
  await page.screenshot({ path: `${shots}/words-practice-phone.png` })
  await page.setViewportSize(SIZES.wide)
  await page.screenshot({ path: `${shots}/words-practice-wide.png` })
  const pdf = await page.pdf({ preferCSSPageSize: true, path: `${shots}/words-practice.pdf` })
  assert.equal(pdf.toString('latin1').match(/\/Type \/Page\b/g).length, 2, 'two sheets of paper, and only those')
  await sheet.getByRole('button', { name: 'Close' }).click()
  await page.getByLabel('Child').selectOption('zinc')
  await page.getByText(/No words yet/).waitFor()

  assert.deepEqual(errors, [])
  console.log('PASS: glossary words speak one word and show the meaning in passages, look-back, sentence picking and science; slow and keyboard; syllables when silent; sound only in questions; taps saved, and harmless without the SQL; parent list and a two page practice sheet; card fits at 1024x768, 768x1024 and 390x844; no page errors')
} catch (error) {
  const page = browser.contexts()[0]?.pages()[0]
  if (page) { console.log('AT FAILURE:', page.url(), '| page errors:', errors.join(' || ')); await page.screenshot({ path: `${shots}/words-failure.png` }).catch(() => {}) }
  throw error
} finally { await browser.close() }
