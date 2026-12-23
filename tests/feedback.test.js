import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers'
import { EVENTS, HAPTIC_KINDS, STREAK_TOP, soundLength, streakPitch } from '../src/lib/feedback/events.js'
import { createSoundEngine } from '../src/lib/feedback/engine.js'
import { createNativeVoice } from '../src/lib/feedback/shellVoice.js'

// A stand-in AudioContext that writes down every source it starts and stops.
function fakeAudio({ state = 'running', wakes = true } = {}) {
  const sources = []
  const param = () => ({ value: 0, setValueAtTime() { return this }, linearRampToValueAtTime() { return this }, exponentialRampToValueAtTime() { return this }, cancelScheduledValues() { return this } })
  const node = extra => ({ connect() {}, disconnect() {}, ...extra })
  const source = kind => {
    const s = node({ kind, starts: [], stops: [], freqs: [], start: t => s.starts.push(t), stop: t => s.stops.push(t) })
    s.frequency = { ...param(), setValueAtTime: f => s.freqs.push(f) }
    sources.push(s)
    return s
  }
  const ctx = {
    state, currentTime: 0, sampleRate: 100, destination: node(), sources, resumes: 0,
    createGain: () => node({ gain: param() }),
    createOscillator: () => source('osc'),
    createBufferSource: () => source('noise'),
    createBiquadFilter: () => node({ frequency: param() }),
    createBuffer: (_, n) => ({ getChannelData: () => new Float32Array(n) }),
    resume: async () => { ctx.resumes++; if (wakes) ctx.state = 'running' },
    suspend: async () => { ctx.state = 'suspended' },
  }
  return ctx
}
// Time that moves only when told to; timers run in order.
function rig(options = {}) {
  const ctx = fakeAudio(options)
  let ms = 0, timers = []
  const engine = createSoundEngine({ makeContext: () => ctx, now: () => ms, later: (fn, wait) => { timers.push({ at: ms + wait, fn }) }, ...options })
  const pass = wait => {
    const until = ms + wait
    for (;;) {
      const due = timers.filter(t => t.at <= until).sort((a, b) => a.at - b.at)[0]
      if (!due) break
      timers = timers.filter(t => t !== due)
      ms = Math.max(ms, due.at); ctx.currentTime = ms / 1000
      due.fn()
    }
    ms = until; ctx.currentTime = ms / 1000
  }
  return { ctx, engine, pass, count: () => ctx.sources.length }
}

test('the vocabulary is complete, short and quiet', () => {
  assert.deepEqual(Object.keys(EVENTS).sort(), ['coin', 'complete', 'correct', 'countdown', 'drag-drop', 'drag-pick', 'error', 'mastered', 'select', 'step', 'streak', 'tap', 'unlock', 'wrong'])
  for (const [name, e] of Object.entries(EVENTS)) {
    assert.ok([0, 1, 2].includes(e.rank), name)
    assert.ok(HAPTIC_KINDS.includes(e.haptic), name)
    assert.ok(e.notes.length > 0, name)
    for (const n of e.notes) {
      assert.ok(n.d > 0 && n.g > 0 && n.g <= 0.35, name)
      assert.ok(n.noise || (n.f >= 200 && n.f < 5000), `${name} is in range of an iPad speaker`)
    }
    assert.ok(soundLength(name) <= [0.12, 0.45, 1.8][e.rank], `${name} is short`)
  }
  assert.ok(soundLength('complete') <= 1.2)
  assert.ok(Object.keys(EVENTS).every(n => n === 'mastered' || soundLength(n) < soundLength('mastered')), 'mastered is the biggest')
})

test('every event starts its notes and stops each of them', () => {
  for (const name of Object.keys(EVENTS)) {
    const { ctx, engine } = rig()
    assert.equal(engine.play(name), true, name)
    assert.equal(ctx.sources.length, EVENTS[name].notes.length, name)
    for (const s of ctx.sources) { assert.equal(s.starts.length, 1); assert.equal(s.stops.length, 1); assert.ok(s.stops[0] > s.starts[0]) }
  }
  assert.equal(rig().engine.play('no-such-thing'), false)
})

test('a streak climbs and then stays at the top', () => {
  const pitches = Array.from({ length: STREAK_TOP + 4 }, (_, i) => streakPitch(i))
  for (let i = 1; i <= STREAK_TOP; i++) assert.ok(pitches[i] > pitches[i - 1])
  assert.equal(pitches[STREAK_TOP], 2)
  assert.equal(pitches.at(-1), 2)
  const first = step => { const r = rig(); r.engine.play('streak', { step }); return r.ctx.sources[0].freqs[0] }
  assert.ok(first(2) > first(1))
  assert.equal(first(STREAK_TOP), first(50))
})

test('ticks give way, answers replace answers, big moments line up', () => {
  const r = rig()
  r.engine.play('correct')
  const answer = r.ctx.sources[0]
  assert.equal(r.engine.play('tap'), false, 'no tick over an answer')
  assert.equal(r.engine.play('wrong'), true)
  assert.equal(answer.stops.length, 2, 'the older answer is cut short')
  const before = r.count()
  assert.equal(r.engine.play('complete'), false, 'waits for the answer to end')
  assert.equal(r.engine.play('coin'), false)
  r.pass(300)
  assert.equal(r.count(), before + EVENTS.complete.notes.length, 'then plays')
  assert.equal(r.engine.play('correct'), false, 'nothing talks over a big moment')
  r.pass(1300)
  assert.equal(r.count(), before + EVENTS.complete.notes.length + EVENTS.coin.notes.length)
  r.pass(1000)
  assert.equal(r.engine.play('tap'), true, 'and it is quiet again')
})

test('nothing plays while a word is being spoken', () => {
  let talking = true
  const r = rig({ speaking: () => talking })
  for (const name of ['tap', 'correct', 'wrong', 'complete']) assert.equal(r.engine.play(name), false)
  r.pass(1000)
  assert.equal(r.count(), 0)
  talking = false
  r.pass(200)
  assert.equal(r.count(), EVENTS.complete.notes.length, 'only the big moment waited')
  const long = rig({ speaking: () => true })
  long.engine.play('coin'); long.pass(10000)
  assert.equal(long.count(), 0, 'and it gives up in the end')
})

test('silence stops the sound and forgets the line', () => {
  const r = rig()
  r.engine.play('complete'); r.engine.play('coin')
  r.engine.silence(); r.pass(3000)
  assert.equal(r.count(), EVENTS.complete.notes.length)
  assert.ok(r.ctx.sources.every(s => s.stops.length === 2))
})

test('a sleeping context is woken; a sound that would be late is dropped', async () => {
  const r = rig({ state: 'suspended' })
  assert.equal(r.engine.play('tap'), false)
  await new Promise(setImmediate)
  assert.equal(r.count(), 1)
  const stuck = rig({ state: 'suspended', wakes: false })
  stuck.engine.play('tap'); await new Promise(setImmediate)
  assert.equal(stuck.count(), 0)
  r.engine.sleep(); await new Promise(setImmediate)
  assert.equal(r.ctx.state, 'suspended')
  r.engine.wake(); await new Promise(setImmediate)
  assert.equal(r.ctx.state, 'running')
})

test('no Web Audio, or a broken one, is silence and never an error', () => {
  for (const makeContext of [() => null, () => { throw new Error('no audio') }, () => ({ state: 'running', createGain() { throw new Error('nope') } })]) {
    const engine = createSoundEngine({ makeContext })
    for (const name of Object.keys(EVENTS)) assert.equal(engine.play(name), false)
    engine.unlock(); engine.sleep(); engine.wake(); engine.silence()
  }
})

// The real module, in a made-up page.
let copies = 0
async function page({ shell, vibrate, saved, audio = fakeAudio(), path = '/' } = {}) {
  const store = new Map(saved ? [['hs-feedback', JSON.stringify(saved)]] : [])
  if (audio) Object.defineProperty(audio, 'currentTime', { get: () => performance.now() / 1000 })
  const sent = [], buzz = [], docs = {}, names = []
  globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: k => store.delete(k) }
  globalThis.document = { hidden: false, addEventListener: (type, fn) => { (docs[type] ||= []).push(fn) } }
  globalThis.window = {
    AudioContext: audio && function AudioContext() { return audio }, location: { pathname: path },
    dispatchEvent: e => names.push(e.detail.name),
    ...(shell ? { ReactNativeWebView: { postMessage: m => sent.push(JSON.parse(m)) }, __HS_SHELL__: shell } : {}),
  }
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: vibrate ? { vibrate: p => buzz.push(p) } : {} })
  const q = `?copy=${++copies}`
  // Fresh settings and bridge for each page: node caches modules by URL.
  const { registerHooks } = await import('node:module')
  const hook = registerHooks({ resolve: (spec, ctx, next) => { const r = next(spec, ctx); return r.url.includes('/src/lib/') ? { ...r, url: r.url.split('?')[0] + q } : r } })
  const api = await import(`../src/lib/feedback/index.js${q}`)
  const settings = await import('../src/lib/feedback/settings.js')
  hook.deregister()
  const fire = (type, event = {}) => { for (const fn of docs[type] || []) fn(event); return Promise.resolve() }
  return { api, settings, sent, buzz, names, store, audio, fire }
}
const target = (attributes = {}, disabled = false) => ({ target: { closest: () => ({ disabled, getAttribute: k => attributes[k] ?? null, hasAttribute: k => k in attributes }) } })
const tick = () => new Promise(setImmediate)

test('one moment is one sound and one buzz, the biggest', async () => {
  const p = await page({ vibrate: true })
  p.api.feel('tap'); p.api.feelAnswer(true); p.api.feel('complete')
  await tick()
  assert.equal(p.audio.sources.length, EVENTS.complete.notes.length)
  assert.equal(p.buzz.length, 1)
  assert.deepEqual(p.names, ['tap', 'correct', 'complete'])
})

test('right answers in a row step up; a miss or a finish starts over', async () => {
  const p = await page()
  for (const right of [true, true, true, false, true, true]) { p.api.feelAnswer(right); await tick() }
  assert.deepEqual(p.names, ['correct', 'streak', 'streak', 'wrong', 'correct', 'streak'])
  p.api.feel('complete'); p.api.feelAnswer(true)
  assert.equal(p.names.at(-1), 'correct')
})

test('mute and the parent setting silence every event, and are remembered', async () => {
  for (const saved of [{ muted: true }, { sound: false }]) {
    const p = await page({ saved, vibrate: true })
    for (const name of Object.keys(EVENTS)) { p.api.feel(name); await tick() }
    assert.equal(p.audio.sources.length, 0)
    assert.equal(p.buzz.length, Object.keys(EVENTS).length, 'vibration has its own setting')
  }
  const p = await page({ vibrate: true })
  p.settings.setSettings({ muted: true, vibration: false })
  assert.deepEqual(JSON.parse(p.store.get('hs-feedback')), { sound: true, vibration: false, muted: true, volume: 0.5 })
  p.api.feel('correct'); await tick()
  assert.deepEqual([p.audio.sources.length, p.buzz.length], [0, 0])
  assert.equal((await page({ saved: 'junk' })).settings.soundOn(), true)
})

test('haptics: a shell that can, then vibrate, then nothing', async () => {
  const modern = await page({ shell: { version: 3, capabilities: ['haptics'] }, vibrate: true })
  modern.api.feel('correct'); await tick()
  assert.deepEqual([modern.sent, modern.buzz], [[{ type: 'haptic', kind: 'success' }], []])
  const old = await page({ shell: { version: 2 } })
  old.api.feel('correct'); await tick()
  assert.deepEqual(old.sent, [], 'an older shell is never sent a message it does not know')
  const bare = await page({ audio: null })
  bare.api.feel('mastered'); await tick()
  assert.deepEqual(bare.names, ['mastered'])
})

test('a coin only for real cents, once per award', async () => {
  const p = await page()
  const award = { cents: 10 }
  for (const a of [null, undefined, { cents: 0, kind: 'unpaid' }, { cents: 0, extra: true }, award, award]) { p.api.moneyEarned(a); await tick() }
  assert.deepEqual(p.names, ['coin'])
})

test('feelOnce is heard once', async () => {
  const p = await page()
  p.api.feelOnce('quest/rush/1', 'unlock'); await tick()
  p.api.feelOnce('quest/rush/1', 'unlock'); await tick()
  assert.deepEqual(p.names, ['unlock'])
})

test('plain buttons tick by themselves, once, on a child screen only', async () => {
  const p = await page()
  await p.fire('click', target())
  assert.deepEqual(p.names, [], 'off until a child is active')
  p.api.setTapTicks(true)
  await p.fire('pointerdown'); await p.fire('click', target())
  await p.fire('pointerdown'); await p.fire('click', target({ 'aria-pressed': 'false' }))
  await p.fire('click', target({ 'aria-disabled': 'true' })); await p.fire('click', target({}, true))
  assert.deepEqual(p.names, ['tap', 'select'])
  await p.fire('pointerdown'); p.api.feel('tap'); await p.fire('click', target())
  assert.equal(p.names.length, 3, 'a keypad key does not tick twice')
  const parent = await page({ path: '/parent/family' })
  parent.api.setTapTicks(true); await parent.fire('click', target())
  assert.deepEqual(parent.names, [])
})

test('widgetMissed reads every shape a kid widget uses', async () => {
  const { api } = await page()
  for (const s of [{ last: { ok: false } }, { last: { right: false } }, { last: { action: 'too-much' } }, { wrong: 0 }, { wrong: 'sun' }, { wrong: ['<'] }, { lastWrong: true }]) assert.equal(api.widgetMissed(s), true, JSON.stringify(s))
  for (const s of [null, {}, { last: null, wrong: null }, { last: { ok: true } }, { last: 3 }, { wrong: [] }, { wrong: ['<'], solved: true }, { lastWrong: false }]) assert.equal(api.widgetMissed(s), false, JSON.stringify(s))
})

test('the shell voice: start resolves, failure and silence reject, a new word replaces', async () => {
  const sent = []
  let hear, timers = [], ms = 0
  const speak = createNativeVoice({ post: m => sent.push(m), listen: fn => { hear = fn }, later: fn => { timers.push(fn); return timers.length - 1 }, cancel: i => { timers[i] = null }, now: () => ms })
  const first = speak('rigid', { rate: 0.75 })
  assert.deepEqual(sent[0], { type: 'speak', id: 'w1', text: 'rigid', language: 'en-US', rate: 0.75 })
  assert.equal(speak.isSpeaking(), true)
  hear({ type: 'status' }); hear({ type: 'speak-start', id: 'w1' }); await first
  assert.equal(speak.isSpeaking(), true)
  hear({ type: 'speak-end', id: 'w1' })
  assert.equal(speak.isSpeaking(), false)
  const failed = speak('a'); hear({ type: 'speak-error', id: 'w2' }); await assert.rejects(failed)
  const old = speak('b'), fresh = speak('c')
  await assert.rejects(old, /replaced/)
  hear({ type: 'speak-error', id: 'w3' }) // the old word's news is ignored
  hear({ type: 'speak-start', id: 'w4' }); await fresh
  ms = 60000
  assert.equal(speak.isSpeaking(), false, 'a lost end message does not mute the app for ever')
  const mute = speak('d'); timers.at(-1)(); await assert.rejects(mute)
  assert.equal(sent.at(-1).type, 'speak-stop')
})
