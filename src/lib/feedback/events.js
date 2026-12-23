// The app's feedback vocabulary: one named event, one designed sound, one
// touch pattern. docs/FEEL.md says when to use which.
//
// rank decides what happens when sounds meet (see engine.js):
//   0 tiny ticks, dropped while anything bigger plays
//   1 answers and steps, replace each other
//   2 big moments, wait their turn and are never cut off
//
// Notes: { f: Hz, to: Hz it slides to, at: start (s), d: length (s), g: loudness
// 0 to 1, w: wave } or { noise: Hz, at, d, g } for a soft puff around that pitch.
// iPad speakers lose anything much under 200 Hz, so nothing lives down there.

const C4 = 261.63
const G4 = 392, C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, E6 = 1318.5, G6 = 1567.98
const soft = 'triangle'

export const EVENTS = {
  tap: { rank: 0, haptic: 'light', notes: [{ f: 1100, to: 720, d: 0.035, g: 0.16, w: soft }] },
  select: { rank: 0, haptic: 'selection', notes: [{ f: 620, to: 780, d: 0.06, g: 0.18, w: 'sine' }] },
  countdown: { rank: 0, haptic: 'light', notes: [{ f: 880, d: 0.05, g: 0.16, w: 'sine' }] },
  'drag-pick': { rank: 0, haptic: 'light', notes: [{ f: 400, to: 560, d: 0.07, g: 0.2, w: 'sine' }] },
  'drag-drop': { rank: 0, haptic: 'medium', notes: [{ f: 420, to: 260, d: 0.09, g: 0.26, w: soft }, { noise: 700, d: 0.05, g: 0.1 }] },

  correct: { rank: 1, haptic: 'success', notes: [{ f: C5, d: 0.12, g: 0.26, w: soft }, { f: G5, at: 0.085, d: 0.24, g: 0.28, w: soft }, { f: G6, at: 0.085, d: 0.16, g: 0.05, w: 'sine' }] },
  streak: { rank: 1, haptic: 'success', notes: [{ f: C5, d: 0.1, g: 0.26, w: soft }, { f: G5, at: 0.07, d: 0.26, g: 0.28, w: soft }, { f: G6, at: 0.07, d: 0.2, g: 0.07, w: 'sine' }] },
  wrong: { rank: 1, haptic: 'light', notes: [{ f: 294, to: 233, d: 0.2, g: 0.3, w: 'sine', a: 0.02 }] },
  step: { rank: 1, haptic: 'light', notes: [{ f: G4, d: 0.09, g: 0.2, w: soft }, { f: E5, at: 0.06, d: 0.16, g: 0.2, w: 'sine' }] },
  error: { rank: 1, haptic: 'warning', notes: [{ f: 440, d: 0.11, g: 0.2, w: 'sine', a: 0.015 }, { f: 370, at: 0.14, d: 0.16, g: 0.2, w: 'sine', a: 0.015 }] },

  complete: {
    rank: 2, haptic: 'success', notes: [
      { f: C5, d: 0.16, g: 0.26, w: soft }, { f: E5, at: 0.11, d: 0.16, g: 0.26, w: soft }, { f: G5, at: 0.22, d: 0.18, g: 0.26, w: soft },
      { f: C6, at: 0.35, d: 0.7, g: 0.26, w: soft }, { f: E5, at: 0.35, d: 0.6, g: 0.12, w: 'sine' }, { f: G5, at: 0.35, d: 0.6, g: 0.12, w: 'sine' },
    ],
  },
  coin: {
    rank: 2, haptic: 'medium', notes: [
      { f: 1864, d: 0.07, g: 0.14, w: 'sine' }, { f: 2349, at: 0.06, d: 0.09, g: 0.15, w: 'sine' }, { f: 2794, at: 0.13, d: 0.42, g: 0.16, w: 'sine' },
      { f: 4190, at: 0.13, d: 0.2, g: 0.04, w: 'sine' }, { noise: 5200, d: 0.04, g: 0.06 },
    ],
  },
  unlock: {
    rank: 2, haptic: 'medium', notes: [
      { f: G4, to: G5, d: 0.2, g: 0.18, w: soft }, { f: C6, at: 0.19, d: 0.34, g: 0.22, w: soft }, { f: E6, at: 0.25, d: 0.36, g: 0.14, w: 'sine' },
    ],
  },
  mastered: {
    rank: 2, haptic: 'heavy', notes: [
      { f: G4, d: 0.14, g: 0.24, w: soft }, { f: C5, at: 0.1, d: 0.14, g: 0.24, w: soft }, { f: E5, at: 0.2, d: 0.14, g: 0.25, w: soft }, { f: G5, at: 0.3, d: 0.16, g: 0.26, w: soft },
      { f: C6, at: 0.44, d: 1.2, g: 0.25, w: soft }, { f: E6, at: 0.58, d: 1.05, g: 0.13, w: 'sine' }, { f: G6, at: 0.72, d: 0.9, g: 0.08, w: 'sine' },
      { f: C5, at: 0.44, d: 1, g: 0.13, w: 'sine' }, { f: G5, at: 0.44, d: 1, g: 0.1, w: 'sine' }, { f: C4, at: 0.44, d: 0.8, g: 0.12, w: soft },
      { noise: 6000, at: 0.44, d: 0.5, g: 0.04 },
    ],
  },
}

export const HAPTIC_KINDS = ['light', 'medium', 'heavy', 'success', 'warning', 'error', 'selection']

// Right answers in a row climb a five-note scale, then stay at the top.
const LADDER = [0, 2, 4, 7, 9, 12]
export const STREAK_TOP = LADDER.length - 1
export const streakPitch = step => 2 ** (LADDER[Math.max(0, Math.min(STREAK_TOP, Math.trunc(step) || 0))] / 12)

export const soundLength = name => Math.max(...EVENTS[name].notes.map(n => (n.at || 0) + n.d))
