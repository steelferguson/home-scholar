import { generateItem } from './index.js'
import { checkAnswer } from './item.js'
import { lessonEntries, questionCount } from './lesson.js'

// What makes two items look the same to a child. Two different seeds can
// land on the same problem; a set should never show it twice.
const looksLike = (item) => JSON.stringify([item.prompt, item.display, item.choices?.map((c) => c.text ?? c.display)])

// Build a practice set from lesson content. Mixed sets deal the skills out in
// turn, so a review set of 12 over 4 skills is 3 of each, interleaved.
// `seedBase` picks the round; the same seedBase always builds the same set.
export function buildSkillSet(content, seedBase = 0) {
  const { ready } = lessonEntries(content)
  if (!ready.length) return []
  const count = questionCount(content)
  const items = []
  const seen = new Set()
  let seed = seedBase * 1000
  for (let i = 0; i < count; i++) {
    const { skill, level } = ready[i % ready.length]
    let item = null
    for (let tries = 0; tries < 50; tries++) {
      const candidate = generateItem(skill, level, seed++)
      if (!seen.has(looksLike(candidate))) { item = candidate; break }
    }
    if (!item) continue // a tiny item space ran dry; a shorter set beats a repeat
    seen.add(looksLike(item))
    items.push(item)
  }
  return items
}

// A session walks the set. A wrong answer shows the right one and sends the
// item to the end of the queue ONCE. Missed again on its return, the answer is
// shown and the set moves on: no loops, no punishment.
// Same shape as mathFacts createSession: current, total, answered, done, answer(), summary().
export function createSkillSession(items) {
  const queue = items.map((item) => ({ item, returning: false }))
  const results = new Map(items.map((item) => [item.id, { id: item.id, skill: item.skill, level: item.level, firstTry: false, correct: false, misses: 0, done: false }]))
  let answered = 0
  return {
    get current() { return queue[0]?.item || null },
    get returning() { return queue[0]?.returning || false },
    get total() { return items.length },
    get answered() { return answered },
    get done() { return queue.length === 0 },
    // Returns { item, correct, willReturn } or null when the set is done.
    answer(response) {
      const entry = queue.shift()
      if (!entry) return null
      const result = results.get(entry.item.id)
      const correct = checkAnswer(entry.item, response)
      if (correct) {
        result.correct = true
        result.firstTry = result.misses === 0
        result.done = true
        answered++
        return { item: entry.item, correct: true, willReturn: false }
      }
      result.misses++
      if (!entry.returning) {
        queue.push({ item: entry.item, returning: true })
        return { item: entry.item, correct: false, willReturn: true }
      }
      result.done = true
      answered++
      return { item: entry.item, correct: false, willReturn: false }
    },
    summary() {
      const list = [...results.values()]
      const bySkill = {}
      for (const r of list) {
        const s = bySkill[r.skill] ||= { total: 0, firstTry: 0, misses: 0 }
        s.total++
        if (r.firstTry) s.firstTry++
        s.misses += r.misses
      }
      return { total: list.length, firstTry: list.filter((r) => r.firstTry).length, results: list, bySkill }
    },
  }
}
