import { generateItem } from './index.js'
import { checkAnswer } from './item.js'
import { lessonEntries, questionCount } from './lesson.js'
import { fingerprint, isCount } from '../lessonMemory.js'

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
// snapshot() and restoreSkillSession() carry a set over a closed app;
// restart() asks the same problems again from the top. The first answer to a
// problem is the one that counts, so neither can wipe a miss.
export function createSkillSession(items) {
  let queue = items.map((item) => ({ item, returning: false }))
  const results = new Map(items.map((item) => [item.id, { id: item.id, skill: item.skill, level: item.level, firstTry: false, correct: false, misses: 0, done: false }]))
  const seen = new Set() // ids answered at least once: their first try is settled
  let answered = 0
  return {
    get started() { return seen.size > 0 },
    restart() { queue = items.map((item) => ({ item, returning: false })); answered = 0 },
    // Problems are generated from the seed, so only what he did is kept.
    snapshot() {
      return {
        items: fingerprint(items), answered,
        queue: queue.map((q) => [items.indexOf(q.item), q.returning ? 1 : 0]),
        results: items.map((item) => { const r = results.get(item.id); return seen.has(item.id) ? [r.firstTry ? 1 : 0, r.correct ? 1 : 0, r.misses, r.done ? 1 : 0] : 0 }),
      }
    },
    load(saved) {
      queue = saved.queue.map(([i, returning]) => ({ item: items[i], returning: Boolean(returning) }))
      answered = saved.answered
      saved.results.forEach((r, i) => {
        if (!r) return
        seen.add(items[i].id)
        Object.assign(results.get(items[i].id), { firstTry: Boolean(r[0]), correct: Boolean(r[1]), misses: r[2], done: Boolean(r[3]) })
      })
      return this
    },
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
      if (!seen.has(entry.item.id)) { seen.add(entry.item.id); result.firstTry = correct }
      if (correct) {
        result.correct = true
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

// The session a snapshot came from, over the same `items` (rebuilt from the
// saved seed), or null when they are not the same problems any more.
export function restoreSkillSession(items, saved) {
  try {
    const fits = items.length && saved.items === fingerprint(items) && saved.results.length === items.length
      && saved.queue.every(([i, back]) => isCount(i, items.length - 1) && (back === 0 || back === 1))
      && new Set(saved.queue.map(([i]) => i)).size === saved.queue.length
      && saved.answered === items.length - saved.queue.length
      && saved.results.every((r) => r === 0 || (r.length === 4 && r.every((n) => isCount(n))))
    return fits ? createSkillSession(items).load(saved) : null
  } catch { return null }
}
