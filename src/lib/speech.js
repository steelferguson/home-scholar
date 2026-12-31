// Spoken words. Two paths:
// - speakSpanish: the quiz game's prompts. Prefers a pre-generated MP3 (from
//   the same TTS pipeline that builds the audio lessons) when the question
//   provides one; falls back to the browser's built-in speech synthesis.
// - speakWord (and speakEnglish): English. A child hears this on an iPad inside a
//   web view, where synthesis is easy to lose: the voice list is empty until
//   "voiceschanged", the first sound must start inside a tap, a queued
//   utterance can silently never play, and the default voice can be a joke
//   voice. speakWord handles each of those and always answers, so the caller
//   can show the word in syllables when no sound came out.
let currentAudio = null

export function canSpeak() {
  return typeof window !== 'undefined' && !!window.speechSynthesis
}

export function speakSpanish(text, audioUrl, lang = 'es') {
  settle({ ok: false, reason: 'replaced' })
  if (currentAudio) {
    currentAudio.pause()
    currentAudio = null
  }
  if (audioUrl) {
    const audio = new Audio(audioUrl)
    currentAudio = audio
    // Only fall back if this audio is still the active one — pausing it from
    // a newer speak call rejects play(), and that must not resurrect old text
    audio.play().catch(() => {
      if (currentAudio === audio) speakWithSynthesis(text, lang)
    })
    return
  }
  speakWithSynthesis(text, lang)
}

function speakWithSynthesis(text, lang) {
  if (lang === 'en') { void say(text, ENGLISH_RATE); return }
  if (!window.speechSynthesis) return
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = 'es-ES'
  utterance.rate = 0.8
  const voice = window.speechSynthesis.getVoices().find(v => v.lang.startsWith(lang))
  if (voice) utterance.voice = voice
  window.speechSynthesis.cancel()
  synthAt = Date.now()
  window.speechSynthesis.speak(utterance)
}

// English lines outside the tappable words (word work, sight words, the
// speaker button on instructions). Same signature as before.
export const speakEnglish = (text, audioUrl) => speakSpanish(text, audioUrl, 'en')

// ---- The English voice ----

const ENGLISH_RATE = 0.8
export const WORD_RATE = 0.75
export const SLOW_RATE = 0.4
const SLOW_FILE_RATE = 0.65
export const VOICE_WAIT_MS = 700 // how long to wait for an empty voice list
export const START_WAIT_MS = 1500 // no sound by then: the queue is stuck

// Clear, natural US voices, best first. Matched at the start of the name, so
// "Samantha (Enhanced)" counts as Samantha.
const GOOD_VOICES = ['Ava', 'Zoe', 'Allison', 'Samantha', 'Joelle', 'Noelle', 'Susan', 'Nicky', 'Evan', 'Nathan', 'Tom', 'Aaron', 'Alex',
  'Microsoft Ava', 'Microsoft Jenny', 'Microsoft Aria', 'Google US English', 'Microsoft Zira']
// Apple's joke and robot voices, which list themselves as plain en-US.
const POOR_VOICES = ['Albert', 'Bad News', 'Bahh', 'Bells', 'Boing', 'Bubbles', 'Cellos', 'Deranged', 'Fred', 'Good News', 'Hysterical', 'Jester',
  'Junior', 'Kathy', 'Organ', 'Pipe Organ', 'Princess', 'Ralph', 'Superstar', 'Trinoids', 'Whisper', 'Wobble', 'Zarvox',
  'Eddy', 'Flo', 'Grandma', 'Grandpa', 'Reed', 'Rocko', 'Sandy', 'Shelley']

const startsWithName = (voice, name) => voice.name === name || String(voice.name || '').startsWith(`${name} `)

// Higher is better; null for a voice that is not English.
export function voiceScore(voice) {
  const lang = String(voice?.lang || '').replace('_', '-').toLowerCase()
  if (lang !== 'en' && !lang.startsWith('en-')) return null
  const about = `${voice.name || ''} ${voice.voiceURI || ''}`
  let score = lang === 'en-us' ? 100 : 50
  if (/premium/i.test(about)) score += 40
  else if (/enhanced|natural/i.test(about)) score += 30
  const place = GOOD_VOICES.findIndex(name => startsWithName(voice, name))
  if (place >= 0) score += 25 - place
  if (/eloquence/i.test(about) || POOR_VOICES.some(name => startsWithName(voice, name))) score -= 90
  if (voice.localService) score += 1
  return score
}

// The usable English voices, best first (ties keep the device's order).
export function rankVoices(voices) {
  return [...(voices || [])].map(voice => ({ voice, score: voiceScore(voice) })).filter(v => v.score !== null)
    .sort((a, b) => b.score - a.score).map(v => v.voice)
}

let cachedVoice = null
let listening = null // the synthesizer whose voice list we already watch

function englishVoice(synth) {
  cachedVoice ||= rankVoices(synth.getVoices())[0] || null
  return cachedVoice
}

function watchVoices(synth) {
  if (listening === synth) return
  listening = synth
  cachedVoice = null
  // A voice was installed or removed: choose again next time.
  synth.addEventListener?.('voiceschanged', () => { cachedVoice = null })
}

function voicesReady(synth) {
  if (synth.getVoices().length) return Promise.resolve()
  return new Promise(resolve => {
    const done = () => { clearTimeout(timer); synth.removeEventListener?.('voiceschanged', done); resolve() }
    const timer = setTimeout(done, VOICE_WAIT_MS)
    synth.addEventListener?.('voiceschanged', done)
  })
}

// ---- Recorded words ----
// public/audio/words/manifest.json: { "words": ["evaporate", ...] }. Each word
// in the list has a recording at /audio/words/<slug>.mp3. Drop files in, add
// their slugs, and they are used; no code change.

export const wordSlug = word => String(word || '').toLowerCase().replace(/['\u2019]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

let recorded = null // Set of slugs once the manifest is read
let manifestLoad = null

export function loadWordManifest(fetchJson = url => fetch(url).then(r => (r.ok ? r.json() : null))) {
  manifestLoad ||= Promise.resolve().then(() => fetchJson('/audio/words/manifest.json'))
    .then(data => { recorded = new Set(Array.isArray(data?.words) ? data.words : []) })
    .catch(() => { manifestLoad = null }) // offline: ask again on the next screen
  return manifestLoad
}

export const recordingFor = word => (recorded?.has(wordSlug(word)) ? `/audio/words/${wordSlug(word)}.mp3` : null)

// Call when tappable words appear on screen, so that a tap finds the voices
// and the recordings list already there and can speak at once.
export function prepareWords() {
  void loadWordManifest()
  if (!canSpeak()) return
  watchVoices(window.speechSynthesis)
  window.speechSynthesis.getVoices() // asking is what makes Safari load them
}

// ---- The native shell hook ----
// lib/feedback/shellVoice.js registers a function (word, { rate }) => Promise
// here when the TestFlight shell says it can speak (expo-speech). It resolves
// once the shell reports the sound started and rejects if it could not. It is
// tried after recordings and before the web view's voice; without it (an older
// shell, a browser) words use the paths below.
let nativeSpeaker = null
export function setNativeSpeaker(fn) { nativeSpeaker = fn }

// Is something being said (or about to be)? Sound effects stay quiet then. A
// synthesizer can get stuck saying it speaks, so its word is good for a while only.
const SPEECH_MAX_MS = 30000
let synthAt = 0
export function isSpeaking() {
  if (active || nativeSpeaker?.isSpeaking?.() || (currentAudio && !currentAudio.paused && !currentAudio.ended)) return true
  return canSpeak() && Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending) && Date.now() - synthAt < SPEECH_MAX_MS
}

// ---- Speaking one word ----

let active = null // { finish } for the word being started
let keep = null // the live utterance: Safari drops the events of a collected one

function settle(result) {
  const was = active
  active = null
  was?.finish(result)
}

// Says one English word. Call it straight from the tap handler. Always
// resolves: { ok: true, via: 'file' | 'native' | 'voice' }, or
// { ok: false, reason } with reason 'replaced' (a newer word took over: do
// nothing), 'unavailable' or 'failed' (show the syllables).
export function speakWord(word, { slow = false } = {}) {
  settle({ ok: false, reason: 'replaced' })
  if (currentAudio) { currentAudio.pause(); currentAudio = null }
  const rate = slow ? SLOW_RATE : WORD_RATE
  const url = recordingFor(word)
  if (!url) return sayAloud(word, rate)
  if (canSpeak()) window.speechSynthesis.cancel()
  return new Promise(resolve => {
    const mine = { finish: resolve }
    active = mine
    const audio = new Audio(url)
    currentAudio = audio
    if (slow) audio.playbackRate = SLOW_FILE_RATE
    Promise.resolve().then(() => audio.play()).then(
      () => { if (active === mine) settle({ ok: true, via: 'file' }) },
      () => { if (active === mine) { active = null; sayAloud(word, rate).then(resolve) } })
  })
}

function sayAloud(word, rate) {
  if (!nativeSpeaker) return say(word, rate)
  return new Promise(resolve => {
    const mine = { finish: resolve }
    active = mine
    Promise.resolve().then(() => nativeSpeaker(word, { rate })).then(
      () => { if (active === mine) settle({ ok: true, via: 'native' }) },
      () => { if (active === mine) { active = null; say(word, rate).then(resolve) } })
  })
}

// Speech synthesis with a check that sound really started.
function say(text, rate) {
  settle({ ok: false, reason: 'replaced' })
  if (!canSpeak()) return Promise.resolve({ ok: false, reason: 'unavailable' })
  const synth = window.speechSynthesis
  watchVoices(synth)
  return new Promise(resolve => {
    let timer
    const mine = { finish: result => { clearTimeout(timer); resolve(result) } }
    active = mine
    // A browser that throws counts as silence: a tap must never break.
    const attempt = tries => {
      try { start(tries) } catch { if (active === mine) settle({ ok: false, reason: 'failed' }) }
    }
    const start = tries => {
      clearTimeout(timer)
      const utterance = new SpeechSynthesisUtterance(text)
      keep = utterance
      const voice = englishVoice(synth)
      utterance.lang = voice?.lang?.replace('_', '-') || 'en-US'
      if (voice) utterance.voice = voice
      utterance.rate = rate
      const current = () => active === mine && keep === utterance
      const heard = () => { if (current()) settle({ ok: true, via: 'voice' }) }
      const missed = () => {
        if (!current()) return
        if (tries > 1) attempt(tries - 1)
        else { keep = null; synth.cancel(); settle({ ok: false, reason: 'failed' }) }
      }
      utterance.onstart = heard
      utterance.onboundary = heard
      utterance.onend = heard
      utterance.onerror = missed
      // Safari can drop a word spoken right after a cancel, so cancel only
      // when something is in the way.
      if (synth.speaking || synth.pending) synth.cancel()
      synthAt = Date.now()
      synth.speak(utterance)
      // A paused synthesizer keeps every new word waiting for ever.
      synth.resume?.()
      timer = setTimeout(missed, START_WAIT_MS)
    }
    if (synth.getVoices().length) { attempt(2); return }
    // No voices yet. A silent utterance inside the tap unlocks sound on iOS;
    // the word itself follows as soon as there is a voice to say it with.
    try {
      const unlock = new SpeechSynthesisUtterance(' ')
      unlock.volume = 0
      synth.speak(unlock)
    } catch { /* the real attempt below reports it */ }
    voicesReady(synth).then(() => { if (active === mine) attempt(2) })
  })
}
