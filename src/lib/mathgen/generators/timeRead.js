import { clockText, pickChoices, fixedChoices } from '../item.js'

// time.read: read an analog clock.
// Level ladder:
//   from 1: hour and half hour, pick the digital time
//   from 2: quarter hours (:15, :30, :45), pick the digital time
//   from 3: five minutes, type the time
//   from 4: one minute, type the time; a.m. or p.m. questions
const SCENES = [
  { text: 'Eating breakfast', emoji: '🥣', hours: [6, 7, 8], ampm: 'a.m.' },
  { text: 'Waking up', emoji: '⏰', hours: [6, 7], ampm: 'a.m.' },
  { text: 'The sun comes up', emoji: '🌅', hours: [6, 7], ampm: 'a.m.' },
  { text: 'Starting school work', emoji: '📚', hours: [8, 9], ampm: 'a.m.' },
  { text: 'Eating dinner', emoji: '🍝', hours: [5, 6, 7], ampm: 'p.m.' },
  { text: 'Going to bed', emoji: '🛏️', hours: [8, 9], ampm: 'p.m.' },
  { text: 'Looking at the stars', emoji: '🌙', hours: [9, 10], ampm: 'p.m.' },
  { text: 'Playing outside after lunch', emoji: '⚽', hours: [2, 3, 4], ampm: 'p.m.' },
]

export function generateTimeRead({ level, rng }) {
  if (level === 4 && rng.next() < 0.3) {
    const scene = rng.pick(SCENES)
    const hour = rng.pick(scene.hours)
    const minute = rng.pick([0, 15, 30, 45])
    return {
      prompt: `${scene.text} at ${clockText(hour, minute)}. Is that a.m. or p.m.?`,
      display: { kind: 'scene', text: `${scene.text} at ${clockText(hour, minute)}`, emoji: scene.emoji },
      answerType: 'choice', ...fixedChoices(['a.m.', 'p.m.'], scene.ampm),
      explanation: scene.ampm === 'a.m.' ? 'a.m. is from midnight to noon: night and morning.' : 'p.m. is from noon to midnight: afternoon and evening.',
      tags: { ask: 'ampm' },
    }
  }
  const hour = rng.int(1, 12)
  const minute = level === 1 ? rng.pick([0, 30])
    : level === 2 ? rng.pick([0, 15, 30, 45])
      : level === 3 ? rng.int(0, 11) * 5
        : rng.int(0, 59)
  const display = { kind: 'clock', hour, minute }
  const how = minute === 0 ? `The long hand is on 12, so it is ${hour} o'clock.`
    : `The short hand is past ${hour} and the long hand shows ${minute} minutes. It is ${clockText(hour, minute)}.`
  if (level <= 2) {
    const next = (hour % 12) + 1
    const prev = ((hour + 10) % 12) + 1
    const handsSwapped = minute % 5 === 0 && minute > 0 ? [minute / 5, (hour % 12) * 5] : null
    const wrong = [
      [next, minute],                       // read the hour hand as the next hour
      [prev, minute],
      [hour, (minute + 30) % 60],
      handsSwapped,                         // long and short hands mixed up
      [hour, minute === 0 ? 15 : minute === 15 ? 45 : minute === 45 ? 15 : 0],
      [next, (minute + 30) % 60],
    ].filter((t) => t && t[0] >= 1 && t[0] <= 12 && !(t[0] === hour && t[1] === minute))
    const picked = pickChoices(rng, { text: clockText(hour, minute) }, rng.shuffle(wrong).map(([h, m]) => ({ text: clockText(h, m) })))
    if (!picked) return null
    return { prompt: 'What time is it?', display, answerType: 'choice', ...picked, explanation: how, tags: { hour, minute } }
  }
  return {
    prompt: 'What time is it? Type the time.',
    display, answerType: 'time', answer: { hour, minute }, explanation: how, tags: { hour, minute },
  }
}
