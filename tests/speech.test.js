import test from 'node:test'
import assert from 'node:assert/strict'

// A stand-in for the browser's speech synthesis. behave(utterance, n) decides
// what the nth spoken utterance does; by default it starts right away.
class FakeUtterance { constructor(text) { this.text = text; this.volume = 1 } }
function fakeSynth({ voices = [], behave } = {}) {
  const listeners = new Set()
  const synth = {
    voices, spoken: [], cancels: 0, resumes: 0, speaking: false, pending: false,
    getVoices: () => synth.voices,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
    voicesArrive: list => { synth.voices = list; [...listeners].forEach(fn => fn()) },
    cancel: () => { synth.cancels++; synth.pending = false; synth.speaking = false },
    resume: () => { synth.resumes++ },
    speak: u => {
      synth.spoken.push(u)
      const n = synth.spoken.filter(x => x.text.trim()).length
      if (behave) behave(u, n, synth)
      else queueMicrotask(() => u.onstart?.())
    },
  }
  return synth
}
const US = { name: 'Samantha', lang: 'en-US', localService: true }
let copies = 0
// Each test gets a fresh copy of the module (it caches the voice).
async function load(synth, extra = {}) {
  globalThis.SpeechSynthesisUtterance = FakeUtterance
  globalThis.window = synth ? { speechSynthesis: synth } : {}
  Object.assign(globalThis, extra)
  return import(`../src/lib/speech.js?copy=${++copies}`)
}
const words = synth => synth.spoken.filter(u => u.text.trim())

test('rankVoices puts clear US voices first and joke voices last', async () => {
  const { rankVoices } = await load(null)
  const v = (name, lang, more = {}) => ({ name, lang, localService: true, ...more })
  const list = [v('Albert', 'en-US'), v('Mónica', 'es-ES'), v('Eddy (English (US))', 'en-US', { voiceURI: 'com.apple.eloquence.en-US.Eddy' }), v('Daniel', 'en-GB'),
    v('Samantha', 'en-US'), v('Ava (Premium)', 'en-US'), v('Samantha (Enhanced)', 'en_US'), v('Unheard Of', 'en-US')]
  assert.deepEqual(rankVoices(list).map(x => x.name),
    ['Ava (Premium)', 'Samantha (Enhanced)', 'Samantha', 'Unheard Of', 'Daniel', 'Albert', 'Eddy (English (US))'])
  assert.deepEqual(rankVoices([]), [])
  assert.deepEqual(rankVoices(null), [])
})

test('speakWord speaks inside the tap, slower than talking, with the best voice', async () => {
  const synth = fakeSynth({ voices: [{ name: 'Albert', lang: 'en-US' }, US] })
  const { speakWord, WORD_RATE, SLOW_RATE } = await load(synth)
  const result = speakWord('rigid')
  assert.equal(synth.spoken.length, 1, 'spoken before anything is awaited')
  assert.equal(synth.spoken[0].voice, US)
  assert.equal(synth.spoken[0].rate, WORD_RATE)
  assert.equal(synth.resumes, 1, 'a paused synthesizer is resumed')
  assert.deepEqual(await result, { ok: true, via: 'voice' })
  await speakWord('rigid', { slow: true })
  assert.equal(synth.spoken[1].rate, SLOW_RATE)
  assert.ok(SLOW_RATE < WORD_RATE)
})

test('speakWord waits for the voice list, unlocking sound inside the tap', async () => {
  const synth = fakeSynth()
  const { speakWord } = await load(synth)
  const result = speakWord('canyon')
  assert.equal(synth.spoken.length, 1)
  assert.equal(synth.spoken[0].volume, 0, 'only the silent one so far')
  synth.voicesArrive([US])
  assert.deepEqual(await result, { ok: true, via: 'voice' })
  assert.deepEqual(words(synth).map(u => [u.text, u.voice]), [['canyon', US]])
})

test('with no voices after the wait it still tries, in US English', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const synth = fakeSynth()
  const { speakWord, VOICE_WAIT_MS } = await load(synth)
  const result = speakWord('canyon')
  t.mock.timers.tick(VOICE_WAIT_MS)
  assert.deepEqual(await result, { ok: true, via: 'voice' })
  assert.equal(words(synth)[0].lang, 'en-US')
  assert.equal(words(synth)[0].voice, undefined)
})

test('a stuck queue is cleared and the word tried once more', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const synth = fakeSynth({ voices: [US], behave: (u, n, s) => { s.pending = true; if (n === 2) queueMicrotask(() => u.onstart()) } })
  const { speakWord, START_WAIT_MS } = await load(synth)
  const result = speakWord('gravity')
  t.mock.timers.tick(START_WAIT_MS)
  assert.deepEqual(await result, { ok: true, via: 'voice' })
  assert.equal(words(synth).length, 2)
  assert.equal(synth.cancels, 1)
})

test('silence and errors are reported, so the syllables can be shown', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const silent = fakeSynth({ voices: [US], behave: () => {} })
  const a = await load(silent)
  const result = a.speakWord('gravity')
  t.mock.timers.tick(a.START_WAIT_MS); t.mock.timers.tick(a.START_WAIT_MS)
  assert.deepEqual(await result, { ok: false, reason: 'failed' })

  const broken = fakeSynth({ voices: [US], behave: u => queueMicrotask(() => u.onerror({ error: 'synthesis-failed' })) })
  assert.deepEqual(await (await load(broken)).speakWord('gravity'), { ok: false, reason: 'failed' })
  assert.equal(broken.spoken.length, 2)

  const throws = fakeSynth({ voices: [US], behave: () => { throw new TypeError('no') } })
  assert.deepEqual(await (await load(throws)).speakWord('gravity'), { ok: false, reason: 'failed' }, 'a throwing browser is silence')

  assert.deepEqual(await (await load(null)).speakWord('gravity'), { ok: false, reason: 'unavailable' })
})

test('a new word replaces the one before it', async () => {
  const synth = fakeSynth({ voices: [US], behave: (u, n, s) => { s.pending = true; if (n === 2) queueMicrotask(() => u.onstart()) } })
  const { speakWord } = await load(synth)
  const first = speakWord('solid'), second = speakWord('liquid')
  assert.deepEqual(await first, { ok: false, reason: 'replaced' })
  assert.deepEqual(await second, { ok: true, via: 'voice' })
  assert.equal(synth.cancels, 1)
})

function fakeAudio(play) {
  const made = []
  return { made, Audio: class { constructor(url) { this.url = url; made.push(this) } play() { return play() } pause() { this.paused = true } } }
}

test('a recording in the manifest is played instead of the voice', async () => {
  const synth = fakeSynth({ voices: [US] })
  const { made, Audio } = fakeAudio(async () => {})
  const { speakWord, loadWordManifest, recordingFor, wordSlug } = await load(synth, { Audio })
  assert.equal(recordingFor('compass rose'), null, 'not before the manifest is read')
  let asked = 0
  const fetchJson = async url => { asked++; assert.equal(url, '/audio/words/manifest.json'); return { words: ['compass-rose'] } }
  await loadWordManifest(fetchJson); await loadWordManifest(fetchJson)
  assert.equal(asked, 1, 'read once')
  assert.equal(wordSlug("Compass Rose's"), 'compass-roses')
  assert.deepEqual(await speakWord('compass rose'), { ok: true, via: 'file' })
  assert.equal(made[0].url, '/audio/words/compass-rose.mp3')
  assert.equal(synth.spoken.length, 0)
  await speakWord('compass rose', { slow: true })
  assert.ok(made[1].playbackRate < 1)
  assert.deepEqual(await speakWord('legend'), { ok: true, via: 'voice' }, 'no recording: the voice')
})

test('a recording that will not play falls back to the voice; a missing manifest means none', async () => {
  const synth = fakeSynth({ voices: [US] })
  const { Audio } = fakeAudio(async () => { throw new Error('404') })
  const a = await load(synth, { Audio })
  await a.loadWordManifest(async () => ({ words: ['legend'] }))
  assert.deepEqual(await a.speakWord('legend'), { ok: true, via: 'voice' })
  const b = await load(synth)
  await b.loadWordManifest(async () => { throw new Error('offline') })
  assert.equal(b.recordingFor('legend'), null)
  await b.loadWordManifest(async () => ({ words: ['legend'] }))
  assert.equal(b.recordingFor('legend'), '/audio/words/legend.mp3', 'asked again after a failure')
})

test('a registered native speaker is used, with the voice behind it', async () => {
  const synth = fakeSynth({ voices: [US] })
  const { speakWord, setNativeSpeaker } = await load(synth)
  const said = []
  setNativeSpeaker(async (word, { rate }) => { said.push([word, rate < 1]) })
  assert.deepEqual(await speakWord('legend'), { ok: true, via: 'native' })
  assert.deepEqual(said, [['legend', true]])
  setNativeSpeaker(async () => { throw new Error('no') })
  assert.deepEqual(await speakWord('legend'), { ok: true, via: 'voice' })
})

test('speakSpanish is unchanged: first Spanish voice, cancel then speak', async () => {
  const es = { name: 'Mónica', lang: 'es-ES' }
  const synth = fakeSynth({ voices: [US, es, { name: 'Paulina', lang: 'es-MX' }] })
  const { speakSpanish, speakEnglish } = await load(synth)
  speakSpanish('gato')
  assert.equal(synth.cancels, 1)
  assert.deepEqual([synth.spoken[0].text, synth.spoken[0].lang, synth.spoken[0].rate, synth.spoken[0].voice], ['gato', 'es-ES', 0.8, es])
  speakEnglish('cat')
  assert.deepEqual([synth.spoken[1].text, synth.spoken[1].voice, synth.spoken[1].rate], ['cat', US, 0.8])
})
