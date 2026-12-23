import { onNativeEvent, postToNative, shellSupports } from '../nativeBridge.js'
import { setNativeSpeaker } from '../speech.js'

// Words spoken by the native shell (expo-speech), for speech.js. A shell that
// does not say it can speak is left alone, and words use the web view's voice.
const START_MS = 1500 // no sound by then: let the web view try
const LONGEST_MS = 20000 // in case the shell never says it finished

export function createNativeVoice({ post, listen, later = setTimeout, cancel = clearTimeout, now = Date.now }) {
  let next = 0
  let word = null // { id, started, since, resolve, reject, timer }
  listen(message => {
    if (!word || message.id !== word.id) return
    if (message.type === 'speak-start') { cancel(word.timer); word.started = true; word.resolve() }
    else if (message.type === 'speak-end' || message.type === 'speak-error') {
      const was = word
      cancel(was.timer); word = null
      if (message.type === 'speak-end') was.resolve(); else was.reject(new Error('The shell could not speak'))
    }
  })
  const speak = (text, { rate = 1, language = 'en-US' } = {}) => new Promise((resolve, reject) => {
    if (word) { cancel(word.timer); word.reject(new Error('replaced')) }
    const mine = { id: `w${++next}`, started: false, since: now(), resolve, reject }
    word = mine
    mine.timer = later(() => {
      if (word !== mine) return
      word = null
      post({ type: 'speak-stop' })
      reject(new Error('The shell did not start'))
    }, START_MS)
    post({ type: 'speak', id: mine.id, text, language, rate })
  })
  speak.isSpeaking = () => Boolean(word) && now() - word.since < LONGEST_MS
  return speak
}

export function registerShellVoice() {
  if (shellSupports('speak')) setNativeSpeaker(createNativeVoice({ post: postToNative, listen: onNativeEvent }))
}
