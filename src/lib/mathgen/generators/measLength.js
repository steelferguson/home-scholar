// meas.length: read a ruler to a whole unit; compare lengths.
// Level ladder:
//   from 1: an object starting at 0 on an inch ruler (1 to 7 inches)
//   from 2: a centimeter ruler (2 to 14 cm)
//   from 3: the object does not start at 0 (it starts at 2 and ends at 7)
//   from 4: two objects on one ruler: how much longer is one than the other?
const OBJECTS = [
  { name: 'pencil', shape: 'pencil', color: '#f59e0b' },
  { name: 'crayon', shape: 'crayon', color: '#ef4444' },
  { name: 'ribbon', shape: 'bar', color: '#ec4899' },
  { name: 'stick', shape: 'bar', color: '#a16207' },
  { name: 'worm', shape: 'worm', color: '#f472b6' },
  { name: 'straw', shape: 'bar', color: '#22c55e' },
  { name: 'key', shape: 'bar', color: '#9ca3af' },
  { name: 'eraser', shape: 'bar', color: '#60a5fa' },
]

export function generateMeasLength({ level, rng }) {
  const unit = level === 1 ? 'in' : level === 2 ? 'cm' : rng.pick(['in', 'cm'])
  const max = unit === 'in' ? 8 : 15
  const unitWord = unit === 'in' ? 'inches' : 'centimeters'
  if (level === 4) {
    const [o1, o2] = rng.sample(OBJECTS, 2)
    const a = rng.int(3, max - 1), b = rng.int(1, max - 1)
    if (a <= b) return null
    return {
      prompt: `How many ${unitWord} longer is the ${o1.name} than the ${o2.name}?`,
      display: { kind: 'ruler', unit, max, objects: [{ ...o1, start: 0, length: a }, { ...o2, start: 0, length: b }] },
      answerType: 'number', answer: a - b,
      explanation: `The ${o1.name} is ${a} ${unitWord} and the ${o2.name} is ${b}. ${a} - ${b} = ${a - b}.`,
      unit: unitWord,
      tags: { ask: 'difference' },
    }
  }
  const o = rng.pick(OBJECTS)
  const start = level >= 3 ? rng.int(1, 4) : 0
  const length = rng.int(unit === 'in' ? 1 : 2, max - start - (unit === 'in' ? 1 : 1))
  if (length < 1) return null
  const end = start + length
  return {
    prompt: `How long is the ${o.name}?`,
    display: { kind: 'ruler', unit, max, objects: [{ ...o, start, length }] },
    answerType: 'number', answer: length,
    unit: unitWord,
    explanation: start === 0 ? `It starts at 0 and ends at ${end}, so it is ${length} ${unitWord} long.`
      : `It starts at ${start} and ends at ${end}. ${end} - ${start} = ${length} ${unitWord}.`,
    tags: { ask: 'length' },
  }
}
