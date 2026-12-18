// Shared helpers for the kid reading widgets: the short text a widget shows
// (a list of sentences the child taps) and the checks every widget runs on it.

export const MAX_SENTENCES = 8

// A proof or clue may be one sentence index or a list of them.
export const indexes = value => [].concat(value ?? []).filter(Number.isInteger)

export function checkSentences(errors, sentences) {
  if (!Array.isArray(sentences) || sentences.length < 2 || sentences.length > MAX_SENTENCES) {
    errors.push(`sentences must be 2 to ${MAX_SENTENCES} sentences`)
    return 0
  }
  sentences.forEach((s, i) => { if (typeof s !== 'string' || !s.trim()) errors.push(`sentence ${i + 1} is empty`) })
  return sentences.length
}

export function checkIndexes(errors, value, count, where) {
  const list = indexes(value)
  if (!list.length || list.length !== [].concat(value ?? []).length) errors.push(`${where} must be a sentence number (0 to ${count - 1}) or a list of them`)
  for (const i of list) if (i < 0 || i >= count) errors.push(`${where} ${i} is not a sentence (0 to ${count - 1})`)
}

export function checkChoices(errors, choices, answer, where) {
  if (!Array.isArray(choices) || choices.length < 2 || choices.length > 4) errors.push(`${where} needs 2 to 4 choices`)
  else {
    if (choices.some(c => typeof c !== 'string' || !c.trim())) errors.push(`${where} has an empty choice`)
    if (new Set(choices).size !== choices.length) errors.push(`${where} repeats a choice`)
    if (!Number.isInteger(answer) || answer < 0 || answer >= choices.length) errors.push(`${where} answer ${answer} is out of range`)
  }
}
