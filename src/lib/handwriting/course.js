import { glyphs } from './glyphs.js'

export function practiceSet(content) {
  if (content?.type !== 'handwriting') return null
  const { characters, rounds } = content
  if (typeof characters !== 'string' || !characters || ![1, 2].includes(rounds) || characters.length * rounds > 10) return null
  return [...characters].every(ch => Object.hasOwn(glyphs, ch)) ? characters.repeat(rounds) : null
}

// Keep only the set and position. An index equal to length means the last
// character was traced, but the finish still needs to be saved.
export function resumeIndex(saved, set) {
  const index = saved?.index
  return saved?.set === set && Number.isInteger(index) && index >= 0 && index <= set.length ? index : 0
}
