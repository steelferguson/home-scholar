import { isNativeShell, postToNative, shellSupports } from '../nativeBridge.js'
import { getSettings } from './settings.js'

// Touch feedback. iPhones and iPads have no navigator.vibrate, so there it
// needs the native shell (and a build of it that says it can). iPads have no
// vibration motor at all: the shell call is harmless there and works on an
// iPhone. Android browsers use short vibrate patterns (milliseconds).
const PATTERNS = {
  light: 8, selection: 6, medium: 16, heavy: 28, success: [10, 45, 16], warning: [14, 60, 14], error: [18, 45, 18, 45, 18],
}

// Returns the way it went: 'native', 'vibrate' or null.
export function haptic(kind) {
  if (!PATTERNS[kind] || !getSettings().vibration) return null
  try {
    if (isNativeShell && shellSupports('haptics')) { postToNative({ type: 'haptic', kind }); return 'native' }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') { navigator.vibrate(PATTERNS[kind]); return 'vibrate' }
  } catch { /* feedback is never worth an error */ }
  return null
}
