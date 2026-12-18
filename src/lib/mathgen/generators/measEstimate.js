import { pickChoices, fixedChoices } from '../item.js'
import { twoNames } from '../words.js'

// meas.estimate: estimate length; bigger units mean fewer units (TEKS 2.9E, 2.9B).
// Level ladder:
//   from 1: a one-unit marker beside an object (no ruler): about how many units long?
//   from 2: about how long is a real thing? (one unit, sensible and silly numbers)
//   from 3: about how long is a real thing? (same number, pick the unit)
//   from 4: bigger unit, fewer units: who counts more, more or fewer than?
const MARKERS = [
  { name: 'paper clip', plural: 'paper clips', shape: 'clip' },
  { name: 'cube', plural: 'cubes', shape: 'cube' },
  { name: 'eraser', plural: 'erasers', shape: 'eraser' },
]
const OBJECTS = [
  { name: 'ribbon', color: '#ec4899' }, { name: 'stick', color: '#a16207' }, { name: 'straw', color: '#22c55e' },
  { name: 'snake', color: '#65a30d' }, { name: 'rope', color: '#d97706' }, { name: 'train', color: '#ef4444' },
]

// Real things and a usual length. `unit` is the unit a second grader would use.
export const REAL = [
  { name: 'a crayon', emoji: '🖍️', value: 4, unit: 'inches' },
  { name: 'a pencil', emoji: '✏️', value: 7, unit: 'inches' },
  { name: 'a spoon', emoji: '🥄', value: 6, unit: 'inches' },
  { name: 'a key', emoji: '🔑', value: 2, unit: 'inches' },
  { name: 'a banana', emoji: '🍌', value: 7, unit: 'inches' },
  { name: 'a toothbrush', emoji: '🪥', value: 7, unit: 'inches' },
  { name: 'a door (how tall)', emoji: '🚪', value: 7, unit: 'feet' },
  { name: 'a bed', emoji: '🛏️', value: 6, unit: 'feet' },
  { name: 'a car', emoji: '🚗', value: 15, unit: 'feet' },
  { name: 'a school bus', emoji: '🚌', value: 40, unit: 'feet' },
  { name: 'a giraffe (how tall)', emoji: '🦒', value: 18, unit: 'feet' },
  { name: 'a couch', emoji: '🛋️', value: 7, unit: 'feet' },
  { name: 'a paper clip', emoji: '📎', value: 3, unit: 'centimeters' },
  { name: 'a crayon', emoji: '🖍️', value: 9, unit: 'centimeters' },
  { name: 'a pencil', emoji: '✏️', value: 18, unit: 'centimeters' },
  { name: 'a book', emoji: '📘', value: 25, unit: 'centimeters' },
  { name: 'a door (how tall)', emoji: '🚪', value: 2, unit: 'meters' },
  { name: 'a school bus', emoji: '🚌', value: 12, unit: 'meters' },
  { name: 'a swimming pool', emoji: '🏊', value: 25, unit: 'meters' },
  { name: 'a giraffe (how tall)', emoji: '🦒', value: 5, unit: 'meters' },
]
// How many inches (or centimeters) in each unit, for the "pick the unit" check.
export const UNIT_SIZE = { inches: 1, feet: 12, yards: 36, centimeters: 1, meters: 100 }
const SYSTEM = { inches: ['inches', 'feet', 'yards'], feet: ['inches', 'feet', 'yards'], centimeters: ['centimeters', 'meters'], meters: ['centimeters', 'meters'] }
const NICE = [1, 2, 3, 5, 10, 20, 30, 50, 100, 200, 300, 500]
const one = { inches: 'inch', feet: 'foot', yards: 'yard', centimeters: 'centimeter', meters: 'meter' }
const amount = (n, unit) => `${n} ${n === 1 ? one[unit] : unit}`
const bare = (name) => name.replace(/ \(how tall\)$/, '')
const askOf = (r) => (r.name.endsWith('(how tall)') ? `About how tall is ${bare(r.name)}?` : `About how long is ${r.name}?`)

// Unit pairs for "bigger unit, fewer units": [smaller, bigger].
const PAIRS = [['paper clips', 'pencils'], ['inches', 'feet'], ['centimeters', 'meters'], ['cubes', 'rods'], ['feet', 'yards'], ['inches', 'yards']]
const MEASURED = ['the rug', 'the table', 'the hallway', 'the couch', 'the garden', 'the bed']
const SHORT = ['the ribbon', 'the book', 'the shoe', 'the toy boat', 'the leaf', 'the spoon']
const SMALL_UNITS = ['inches', 'centimeters', 'paper clips', 'cubes']

export function generateMeasEstimate({ level, rng }) {
  if (level === 1) {
    const marker = rng.pick(MARKERS)
    const obj = rng.pick(OBJECTS)
    const n = rng.int(2, 9)
    const small = n >= 5 ? Math.max(1, Math.floor(n / 2) - 1) : 1
    const wrong = [2 * n, n === 2 ? null : small, 3 * n].filter((v) => v && Math.abs(v - n) >= 2)
    const picked = pickChoices(rng, { text: `about ${n}` }, rng.shuffle(wrong).map((v) => ({ text: `about ${v}` })), 3)
    if (!picked) return null
    return {
      prompt: `About how many ${marker.plural} long is the ${obj.name}?`,
      display: { kind: 'estimate', marker: marker.shape, markerName: marker.name, object: obj, length: n },
      answerType: 'choice', ...picked,
      explanation: `Picture the ${marker.name} laid down again and again along the ${obj.name}. It fits about ${n} times.`,
      tags: { ask: 'marker', length: n },
    }
  }
  if (level === 2) {
    const r = rng.pick(REAL)
    const wrong = NICE.filter((v) => v >= r.value * 4 || v * 4 <= r.value)
    const picked = pickChoices(rng, { text: amount(r.value, r.unit) }, rng.shuffle(wrong).map((v) => ({ text: amount(v, r.unit) })), 3)
    if (!picked) return null
    return {
      prompt: askOf(r),
      display: { kind: 'scene', emoji: r.emoji, text: bare(r.name) },
      answerType: 'choice', ...picked,
      explanation: `${bare(r.name).replace(/^a /, 'A ')} is about ${amount(r.value, r.unit)}. Think of things you know that size.`,
      tags: { ask: 'number', name: r.name, value: r.value, unit: r.unit },
    }
  }
  if (level === 3) {
    const r = rng.pick(REAL)
    const units = SYSTEM[r.unit]
    const picked = pickChoices(rng, { text: amount(r.value, r.unit) },
      units.filter((u) => u !== r.unit).map((u) => ({ text: amount(r.value, u) })), units.length)
    if (!picked) return null
    return {
      prompt: askOf(r),
      display: { kind: 'scene', emoji: r.emoji, text: bare(r.name) },
      answerType: 'choice', ...picked,
      explanation: `${bare(r.name).replace(/^a /, 'A ')} is about ${amount(r.value, r.unit)}. Any other unit would make it much too short or much too long.`,
      tags: { ask: 'unit', name: r.name, value: r.value, unit: r.unit },
    }
  }
  const [small, big] = rng.pick(PAIRS)
  if (rng.next() < 0.5) {
    const [p, q] = twoNames(rng)
    const wantMore = rng.next() < 0.5
    const thing = rng.pick(MEASURED)
    const winner = wantMore ? p : q // p uses the smaller unit, so p counts more
    return {
      prompt: `${p} measures ${thing} in ${small}. ${q} measures it in ${big}. Who gets the ${wantMore ? 'bigger' : 'smaller'} number?`,
      display: { kind: 'scene', emoji: '📏', text: `${p}: ${small}. ${q}: ${big}.` },
      answerType: 'choice', ...fixedChoices([p, q], winner),
      explanation: `${big[0].toUpperCase()}${big.slice(1)} are bigger than ${small}. Bigger units mean fewer of them, so ${p} counts more ${small} and ${q} counts fewer ${big}.`,
      tags: { ask: 'who', small, big, winner },
    }
  }
  const n = rng.int(2, 9)
  const fromBig = rng.next() < 0.5
  const [have, to] = fromBig ? [big, small] : [small, big]
  let thing
  const more = fromBig
  thing = rng.pick(SMALL_UNITS.includes(have) ? SHORT : MEASURED)
  return {
    prompt: `${thing[0].toUpperCase()}${thing.slice(1)} is ${n} ${have} long. In ${to}, is the number more or less than ${n}?`,
    display: { kind: 'scene', emoji: '📏', text: `${n} ${have}` },
    answerType: 'choice', ...fixedChoices([`More than ${n}`, `Less than ${n}`], more ? `More than ${n}` : `Less than ${n}`),
    explanation: more ? `${to[0].toUpperCase()}${to.slice(1)} are smaller than ${have}, so it takes more of them.`
      : `${to[0].toUpperCase()}${to.slice(1)} are bigger than ${have}, so it takes fewer of them.`,
    tags: { ask: 'more_less', have, to, n, more },
  }
}
