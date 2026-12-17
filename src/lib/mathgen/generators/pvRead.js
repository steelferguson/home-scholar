import { fmt, expanded, numberWords, placeDigits, pickChoices, count } from '../item.js'

// pv.read: hundreds, tens and ones to a number, expanded form, word form, up to 1,200.
// Level ladder (`from` = first level the form appears):
//   from 1: base-ten picture of tens and ones (10 to 99) -> type the number
//   from 2: base-ten picture with hundreds (100 to 999); expanded form "300 + 40 + 5" -> number
//   from 3: word form -> number; a number -> pick its expanded form or its word form (to 999)
//   from 4: numbers to 1,200; regrouped place names ("4 hundreds, 13 tens, 2 ones")
const FORMS = [
  { name: 'blocks_tens', from: 1, until: 1 },
  { name: 'blocks_hundreds', from: 2 },
  { name: 'expanded_to_number', from: 2 },
  { name: 'words_to_number', from: 3 },
  { name: 'pick_expanded', from: 3 },
  { name: 'pick_words', from: 3 },
  { name: 'regrouped', from: 4 },
]

const top = (level) => (level >= 4 ? 1200 : 999)

export function generatePvRead({ level, rng }) {
  const forms = FORMS.filter((f) => level >= f.from && level <= (f.until ?? 9))
  const form = rng.pick(forms)
  switch (form.name) {
    case 'blocks_tens': {
      const n = rng.int(11, 99)
      const d = placeDigits(n)
      return {
        prompt: 'What number do the blocks show?',
        display: { kind: 'base_ten', hundreds: 0, tens: d.tens, ones: d.ones },
        answerType: 'number', answer: n,
        explanation: `${count(d.tens, 'ten')} and ${count(d.ones, 'one')} make ${n}.`,
        tags: { form: form.name },
      }
    }
    case 'blocks_hundreds': {
      const n = rng.int(101, 999)
      const d = placeDigits(n)
      return {
        prompt: 'What number do the blocks show?',
        display: { kind: 'base_ten', hundreds: d.hundreds, tens: d.tens, ones: d.ones },
        answerType: 'number', answer: n,
        explanation: `${count(d.hundreds, 'hundred')}, ${count(d.tens, 'ten')} and ${count(d.ones, 'one')} make ${n}.`,
        tags: { form: form.name },
      }
    }
    case 'expanded_to_number': {
      const n = rng.int(100, top(level))
      return {
        prompt: 'What number is this?',
        display: { kind: 'text', text: expanded(n) },
        answerType: 'number', answer: n,
        explanation: `${expanded(n)} = ${fmt(n)}.`,
        tags: { form: form.name },
      }
    }
    case 'words_to_number': {
      const n = rng.int(100, top(level))
      return {
        prompt: 'Type this number.',
        display: { kind: 'text', text: numberWords(n), words: true },
        answerType: 'number', answer: n,
        explanation: `${numberWords(n)} is ${fmt(n)}.`,
        tags: { form: form.name },
      }
    }
    case 'pick_expanded': {
      const n = rng.int(101, top(level))
      const d = placeDigits(n)
      if (d.tens === d.ones || d.tens === 0 || d.ones === 0) return null
      const h = d.thousands * 10 + d.hundreds
      const lead = h * 100
      const wrong = [
        `${fmt(lead)} + ${d.ones * 10} + ${d.tens}`,      // tens and ones swapped
        `${fmt(h * 10)} + ${d.tens * 10} + ${d.ones}`,    // hundreds read as tens
        `${fmt(lead)} + ${d.tens} + ${d.ones}`,           // tens read as ones
        `${h} + ${d.tens} + ${d.ones}`,                   // digits only
      ]
      const picked = pickChoices(rng, { text: expanded(n) }, rng.shuffle(wrong).map((text) => ({ text })))
      if (!picked) return null
      return {
        prompt: `Which is ${fmt(n)} in expanded form?`,
        display: { kind: 'text', text: fmt(n) },
        answerType: 'choice', ...picked,
        explanation: `${fmt(n)} is ${expanded(n)}.`,
        tags: { form: form.name, number: n },
      }
    }
    case 'pick_words': {
      const n = rng.int(101, top(level))
      const d = placeDigits(n)
      const swapped = n - d.tens * 10 - d.ones + d.ones * 10 + d.tens
      const wrong = [swapped, n - d.tens * 10 + 10 * ((d.tens + 1) % 10), n - d.ones + ((d.ones + 3) % 10),
        Math.floor(n / 100) * 10 + d.ones, n + 100, n - 100]
        .filter((v) => v !== n && v > 0 && v <= 1200)
      const picked = pickChoices(rng, { text: numberWords(n) }, rng.shuffle(wrong).map((v) => ({ text: numberWords(v) })))
      if (!picked) return null
      return {
        prompt: `Which words name ${fmt(n)}?`,
        display: { kind: 'text', text: fmt(n) },
        answerType: 'choice', ...picked,
        explanation: `${fmt(n)} is ${numberWords(n)}.`,
        tags: { form: form.name, number: n },
      }
    }
    case 'regrouped': {
      // One place holds 10 or more, so he has to trade: 4 hundreds, 13 tens is 5 hundreds, 3 tens.
      const hundreds = rng.int(1, 9)
      const tens = rng.int(10, 19)
      const ones = rng.int(0, 9)
      const n = hundreds * 100 + tens * 10 + ones
      if (n > 1200) return null
      return {
        prompt: 'What number is this?',
        display: { kind: 'text', text: `${count(hundreds, 'hundred')}, ${tens} tens, ${count(ones, 'one')}` },
        answerType: 'number', answer: n,
        explanation: `${tens} tens is 1 hundred and ${count(tens - 10, 'ten')}, so the number is ${fmt(n)}.`,
        tags: { form: form.name },
      }
    }
  }
  return null
}
