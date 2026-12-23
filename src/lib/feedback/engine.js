import { EVENTS, soundLength, streakPitch } from './events.js'

// Plays the sounds in events.js with Web Audio: no files, works offline. One
// shared AudioContext, made on the first use. One sound at a time: a bigger
// one fades out a smaller one, a smaller one never talks over a bigger one,
// and big moments line up. Nothing plays over speech. Never throws.
//
//   makeContext()  -> an AudioContext, or null where there is none
//   speaking()     -> true while a word or a hint is being said aloud
//   volume()       -> master volume, 0 to 1
const FADE = 0.025
const LATE_MS = 350 // a sound held up longer than this (audio waking up) is stale
const WAIT_MS = 5000 // how long a big moment waits its turn before it is let go
const POLL_MS = 150
const QUIET = 0.3

export function createSoundEngine({ makeContext, speaking = () => false, volume = () => 0.5, now = Date.now, later = (fn, ms) => setTimeout(fn, ms) }) {
  let ctx = null
  let master = null
  let noise = null
  let broken = false
  let live = null // { rank, end, bus, sources } the sound playing now
  let line = [] // big moments waiting: { name, options, since }
  let pumping = false

  function context() {
    if (ctx || broken) return ctx
    try {
      ctx = makeContext() || null
      if (!ctx) { broken = true; return null }
      master = ctx.createGain()
      master.connect(ctx.destination)
    } catch { broken = true; ctx = null }
    return ctx
  }

  // Call inside a tap: iOS only lets audio start from one.
  function unlock() {
    const c = context()
    if (c && c.state !== 'running' && c.state !== 'closed') { try { Promise.resolve(c.resume()).catch(() => {}) } catch { /* stays silent */ } }
  }

  function noiseBuffer(c) {
    if (noise) return noise
    noise = c.createBuffer(1, Math.ceil(c.sampleRate / 2), c.sampleRate)
    const data = noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return noise
  }

  function fadeOut(sound) {
    const t = ctx.currentTime
    sound.bus.gain.cancelScheduledValues(t)
    sound.bus.gain.setValueAtTime(sound.level, t)
    sound.bus.gain.linearRampToValueAtTime(0, t + FADE)
    for (const source of sound.sources) source.stop(t + FADE + 0.01)
  }

  function schedule(name, { step = 0, quiet = false }) {
    const t = ctx.currentTime
    const pitch = name === 'streak' ? streakPitch(step) : 1
    const level = quiet ? QUIET : 1
    const bus = ctx.createGain()
    bus.gain.setValueAtTime(level, t)
    bus.connect(master)
    master.gain.setValueAtTime(Math.max(0, Math.min(1, volume())), t)
    const sources = EVENTS[name].notes.map(note => {
      const start = t + (note.at || 0), stop = start + note.d
      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, start)
      env.gain.linearRampToValueAtTime(note.g, start + Math.min(note.a || 0.006, note.d / 3))
      env.gain.exponentialRampToValueAtTime(0.0001, stop)
      env.connect(bus)
      let source
      if (note.noise) {
        source = ctx.createBufferSource()
        source.buffer = noiseBuffer(ctx)
        const band = ctx.createBiquadFilter()
        band.type = 'bandpass'
        band.frequency.setValueAtTime(note.noise, start)
        source.connect(band); band.connect(env)
      } else {
        source = ctx.createOscillator()
        source.type = note.w
        source.frequency.setValueAtTime(note.f * pitch, start)
        if (note.to) source.frequency.exponentialRampToValueAtTime(note.to * pitch, stop)
        source.connect(env)
      }
      source.start(start)
      source.stop(stop + 0.02)
      return source
    })
    sources.at(-1).onended = () => { if (live?.bus !== bus) return; live = null }
    // Free the whole group once its longest note is over.
    later(() => { try { bus.disconnect() } catch { /* already gone */ } }, (soundLength(name) + 0.3) * 1000)
    live = { rank: EVENTS[name].rank, end: t + soundLength(name), bus, level, sources }
  }

  const current = () => (live && live.end > ctx.currentTime ? live : null)

  // Returns true when the sound was started.
  function begin(name, options) {
    const rank = EVENTS[name].rank
    if (rank === 2) { line.push({ name, options, since: now() }); return pump() }
    if (speaking() || line.length) return false
    const other = current()
    if (other && other.rank > rank) return false
    if (other) fadeOut(other)
    schedule(name, options)
    return true
  }

  // Start the next big moment, or look again when the way is clear.
  function pump() {
    let started = false
    try {
      while (line.length) {
        const { name, options, since } = line[0]
        const other = current()
        const talking = speaking()
        if (now() - since > WAIT_MS) { line.shift(); continue }
        if (talking || (other && other.rank > 0)) {
          if (!pumping) {
            pumping = true
            later(() => { pumping = false; pump() }, talking ? POLL_MS : Math.max(10, (other.end - ctx.currentTime) * 1000 + 30))
          }
          return started
        }
        line.shift()
        if (other) fadeOut(other)
        schedule(name, options)
        started = true
      }
    } catch { line = [] }
    return started
  }

  function play(name, options = {}) {
    if (!EVENTS[name]) return false
    try {
      const c = context()
      if (!c) return false
      if (c.state === 'running') return begin(name, options)
      // Asleep: wake it, and play only if that was quick. A tick that comes
      // half a second after the tap is worse than none.
      const asked = now()
      Promise.resolve(c.resume()).then(() => { if (c.state === 'running' && now() - asked < LATE_MS) begin(name, options) }).catch(() => {})
      return false
    } catch { return false }
  }

  // Muted, or a page change: stop now and forget what was waiting.
  function silence() {
    line = []
    try { if (ctx && current()) fadeOut(live) } catch { /* nothing to stop */ }
    live = null
  }

  function sleep() { silence(); try { if (ctx?.state === 'running') Promise.resolve(ctx.suspend()).catch(() => {}) } catch { /* fine */ } }
  function wake() { if (ctx) unlock() }

  return { play, unlock, silence, sleep, wake }
}
