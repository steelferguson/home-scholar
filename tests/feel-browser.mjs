// Offline browser check for sound and vibration: which events each moment asks
// for (a miss, right answers in a row, a paid Math Facts set, an unpaid
// lesson, a widget goal), mute and the parent switches, and the native shell's
// haptic and speak messages. Audio and the shell are stand-ins in the page.
// Usage: PORT=5222 node tests/profiles-serve.mjs & PORT=5222 node tests/feel-browser.mjs [/abs/path/package.json with playwright]
// Screenshots at iPad and phone sizes go to SCREENSHOT_DIR.
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
const require = createRequire(process.argv[2] || import.meta.url)
const { chromium } = require('playwright')
const base = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 5191}`
const shots = process.env.SCREENSHOT_DIR || tmpdir()
const SIZES = { wide: { width: 1024, height: 768 }, tall: { width: 768, height: 1024 }, phone: { width: 390, height: 844 } }
const browser = await chromium.launch()
const errors = []

// shell: undefined for a browser, or what window.__HS_SHELL__ should be.
// audio: false takes Web Audio away.
async function open({ shell, audio = true } = {}) {
  const context = await browser.newContext({ viewport: SIZES.wide, hasTouch: true })
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort())
  await context.addInitScript(({ shell, audio }) => {
    window.__events = []; window.__sent = []; window.__started = 0; window.__spoken = []
    window.addEventListener('hs-feedback', e => window.__events.push(e.detail))
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, pending: false, getVoices: () => [{ name: 'Samantha', lang: 'en-US' }, { name: 'Mónica', lang: 'es-ES' }], addEventListener() {}, removeEventListener() {}, cancel() {}, resume() {},
      speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onstart?.(), 5) } } })
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: undefined })
    if (shell) {
      window.__HS_SHELL__ = shell
      window.ReactNativeWebView = { postMessage: m => { const msg = JSON.parse(m); window.__sent.push(msg)
        if (msg.type === 'speak') setTimeout(() => { for (const type of ['speak-start', 'speak-end']) window.__hsNativeEvent(JSON.stringify({ type, id: msg.id })) }, 10) } }
    }
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} })
    const node = () => ({ connect() {}, disconnect() {}, gain: param(), frequency: param(), start() { window.__started++ }, stop() {} })
    window.webkitAudioContext = undefined
    window.AudioContext = audio ? class {
      state = 'suspended'; sampleRate = 8000; destination = {}
      get currentTime() { return performance.now() / 1000 }
      createGain = node; createOscillator = node; createBufferSource = node; createBiquadFilter = node
      createBuffer = (_, n) => ({ getChannelData: () => new Float32Array(n) })
      resume = async () => { this.state = 'running' }
      suspend = async () => { this.state = 'suspended' }
    } : undefined
  }, { shell, audio })
  const page = await context.newPage()
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(`${base}/parent/family`)
  await page.evaluate(() => { localStorage.clear() })
  await page.reload()
  await page.getByRole('button', { name: /^Rush/ }).click()
  await page.getByTestId('plan-progress').waitFor()
  return {
    page, context,
    // Everything asked for since the last call, ticks left out.
    events: () => page.evaluate(() => window.__events.splice(0).map(e => e.name)).then(list => list.filter(n => n !== 'tap' && n !== 'select')),
    all: () => page.evaluate(() => window.__events.splice(0)),
    started: () => page.evaluate(() => window.__started),
    sent: () => page.evaluate(() => window.__sent.splice(0)),
  }
}
const key = (page, name) => page.getByRole('button', { name, exact: true }).click()
const readFact = async page => {
  const [a, op, b] = await page.getByTestId('answer').locator('xpath=..').locator('span').allInnerTexts()
  return op === '+' ? Number(a) + Number(b) : Number(a) - Number(b)
}
const type = async (page, value) => { for (const ch of String(value)) await key(page, ch); await key(page, 'Check answer') }
const mathHref = page => page.locator('.plan-step', { has: page.locator('.plan-coin') }).getByRole('link', { name: 'Start' }).first()

// The full second grade course list, for the kid lesson and the passage.
const grade2 = page => page.evaluate(() => localStorage.setItem('fixture:grade2', '1'))

async function spanish(page) {
  await page.goto(`${base}/course/spanish-kids-1/lesson/1?from=path`)
  await page.getByRole('button', { name: /Let.s go/ }).click()
}
const pick = async (page, emoji) => { await page.getByRole('button', { name: emoji }).first().click(); await page.waitForTimeout(1250) }

try {
  // 1. A paid Math Facts set: one miss, then a run of right answers.
  const kid = await open()
  const { page } = kid
  for (const [size, viewport] of Object.entries(SIZES)) {
    await page.setViewportSize(viewport); await page.waitForTimeout(150)
    await page.screenshot({ path: `${shots}/feel-plan-${size}.png` })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), `the plan fits at ${size}`)
  }
  await page.setViewportSize(SIZES.wide)
  await kid.all()
  await mathHref(page).click()
  await page.getByRole('button', { name: 'Start' }).click()
  assert.ok((await kid.all()).every(e => e.name === 'tap'), 'plain buttons only tick')
  const first = await readFact(page)
  await type(page, first + 1)
  const keys = await kid.all()
  assert.equal(keys.filter(e => e.name === 'tap').length, String(first + 1).length + 1, 'one tick for each key, not two')
  assert.deepEqual(keys.filter(e => e.name !== 'tap').map(e => e.name), ['wrong'])
  assert.ok(await kid.started() > 0, 'sound was made')
  for (const [size, viewport] of Object.entries(SIZES)) { await page.setViewportSize(viewport); await page.waitForTimeout(100); await page.screenshot({ path: `${shots}/feel-math-${size}.png` }) }
  await page.setViewportSize(SIZES.wide)
  await page.getByRole('button', { name: 'Got it' }).click()
  for (let i = 0; i < 40 && !(await page.getByRole('heading', { name: 'Set complete!' }).count()); i++) await type(page, await readFact(page))
  await page.getByTestId('earned').waitFor()
  await page.waitForTimeout(200)
  const set = await kid.all()
  assert.deepEqual(set.filter(e => e.name !== 'tap').map(e => e.name), ['correct', ...Array(19).fill('streak'), 'complete', 'coin'], 'nineteen first tries, the one that came back, the finish, and the money')
  assert.deepEqual(set.filter(e => e.name === 'streak').map(e => e.step).slice(0, 7), [1, 2, 3, 4, 5, 5, 5], 'the pitch climbs, then holds')

  // 2. An unpaid lesson: no coin, and arcade points are gems.
  await page.goto(`${base}/course/spanish-kids-1/lesson/1?from=path`)
  await page.getByText('Earn 💎 for each answer').waitFor()
  await page.getByRole('button', { name: /Let.s go/ }).click()
  await kid.all()
  await pick(page, '🐶'); await pick(page, '🐱'); await pick(page, '🐶')
  await page.getByText('1 / 2 first try').waitFor()
  await page.getByTestId('earned').waitFor(); await page.waitForTimeout(200)
  assert.deepEqual(await kid.events(), ['wrong', 'correct', 'streak', 'complete'], 'no coin without cents')
  assert.ok(!(await page.locator('body').innerText()).includes('🪙'), 'the coin is real money only')
  await page.screenshot({ path: `${shots}/feel-gems.png` })

  // 3. A kid lesson: Next ticks, a widget that reaches its goal is a right answer.
  await grade2(page)
  await page.goto(`${base}/course/math-ideas/lesson/1?from=path`)
  await page.getByTestId('kid-next').waitFor()
  for (const [size, viewport] of Object.entries(SIZES)) { await page.setViewportSize(viewport); await page.waitForTimeout(100); await page.screenshot({ path: `${shots}/feel-kid-${size}.png` }) }
  await page.setViewportSize(SIZES.wide)
  await kid.all()
  await page.getByTestId('kid-next').click()
  assert.deepEqual((await kid.all()).map(e => e.name), ['tap'])

  // 4. The speaker button silences everything and is remembered.
  await page.getByRole('button', { name: 'Turn sounds off' }).click()
  await spanish(page)
  assert.equal(await page.getByTestId('sound-toggle').getAttribute('data-muted'), 'yes', 'still off after a reload')
  await kid.all()
  await pick(page, '🐶'); await pick(page, '🐱'); await pick(page, '🐶')
  await page.getByTestId('earned').waitFor(); await page.waitForTimeout(200)
  assert.equal((await kid.events()).at(-1), 'complete')
  assert.equal(await kid.started(), 0, 'and nothing was played')

  // 5. The parent sees it was muted, turns it back on, or turns it off for good.
  await page.goto(`${base}/parent/family`)
  const unlock = page.getByLabel(/password/i)
  if (await unlock.count()) { await unlock.first().fill('test-parent-password'); await page.keyboard.press('Enter') }
  const panel = page.getByTestId('sound-settings')
  await panel.getByRole('button', { name: 'Turn them back on' }).click()
  await panel.getByRole('button', { name: 'Play a sample' }).click()
  await page.waitForTimeout(100)
  assert.ok(await kid.started() > 0, 'the sample plays')
  for (const [size, viewport] of Object.entries(SIZES)) { await page.setViewportSize(viewport); await page.waitForTimeout(100); await panel.scrollIntoViewIfNeeded(); await page.screenshot({ path: `${shots}/feel-parent-${size}.png` }) }
  await panel.getByLabel('Sound effects').uncheck()
  await page.goto(`${base}/`)
  await page.getByTestId('plan-progress').waitFor()
  assert.equal(await page.getByTestId('sound-toggle').count(), 0, 'no speaker button when a parent turned sounds off')
  await kid.context.close()

  // 6. In a shell that says it can: haptic messages, and words said by the shell.
  const app = await open({ shell: { version: 3, capabilities: ['haptics', 'speak'] } })
  await spanish(app.page); await app.sent()
  await pick(app.page, '🐶'); await pick(app.page, '🐱')
  assert.deepEqual(await app.sent(), [{ type: 'haptic', kind: 'light' }, { type: 'haptic', kind: 'success' }])
  await grade2(app.page)
  await app.page.goto(`${base}/course/reading-2/lesson/1?from=path`)
  await app.page.locator('[data-hear-word="tiptoed"]').first().click()
  await app.page.getByTestId('word-card').waitFor()
  assert.deepEqual((await app.sent()).filter(m => m.type === 'speak').map(m => [m.text, m.language, m.rate]), [['tiptoed', 'en-US', 0.75]])
  assert.deepEqual(await app.page.evaluate(() => window.__spoken), [], 'not said twice')
  await app.context.close()

  // 7. The shell he has today, and a browser without Web Audio: exactly as before.
  for (const options of [{ shell: { version: 2 } }, { audio: false }]) {
    const old = await open(options)
    await spanish(old.page)
    await pick(old.page, '🐶'); await pick(old.page, '🐱')
    assert.deepEqual((await old.sent()).filter(m => ['haptic', 'speak'].includes(m.type)), [], 'nothing it would not understand')
    await old.context.close()
  }
  assert.deepEqual(errors, [])
  console.log('PASS: right, wrong, streak, finish and coin events; gems for arcade points; mute kept after a reload; parent switches; shell haptics and voice; older shell and no audio; no page errors')
} finally { await browser.close() }
