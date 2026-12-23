// Sound and vibration choices. Kept on this device only (localStorage), since
// they are about the room the iPad is in, not about the child.
//   sound      parent setting "Sound effects"
//   vibration  parent setting "Vibration"
//   muted      the child's speaker button
const KEY = 'hs-feedback'
export const DEFAULTS = { sound: true, vibration: true, muted: false, volume: 0.5 }

function read() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY)) || {}
    const flag = name => (typeof saved[name] === 'boolean' ? saved[name] : DEFAULTS[name])
    const volume = Number.isFinite(saved.volume) && saved.volume >= 0 && saved.volume <= 1 ? saved.volume : DEFAULTS.volume
    return { sound: flag('sound'), vibration: flag('vibration'), muted: flag('muted'), volume }
  } catch { return { ...DEFAULTS } }
}

let state = null
const listeners = new Set()

export const getSettings = () => (state ||= read())
export const soundOn = () => getSettings().sound && !getSettings().muted
export function setSettings(changes) {
  state = { ...getSettings(), ...changes }
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* private mode: lasts until the app closes */ }
  listeners.forEach(fn => fn())
}
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) }
