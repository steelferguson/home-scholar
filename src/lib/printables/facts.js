// Fact sheets and fact grids from the Math Facts rules (lib/mathFacts.js).
import { allFacts, signOf, gridCells } from '../mathFacts.js'
import { makeRng, hashString } from '../cog/rng.js'
import { chunk } from './pages.js'

// The fact sets a parent can print. `facts` builds the pool from the same
// rules the app's Math Facts lessons use.
export const FACT_SETS = {
  add: { label: 'Adding (single digits)', facts: () => allFacts('addition') },
  add20: { label: 'Adding to 20', facts: () => allFacts('addition', undefined, { maxSum: 20, minSum: 10 }) },
  sub: { label: 'Taking away (from 18)', facts: () => allFacts('subtraction') },
  sub20: { label: 'Taking away from 20', facts: () => allFacts('subtraction', undefined, { maxSum: 20, minSum: 10 }) },
  mixed: { label: 'Adding and taking away', facts: () => allFacts('mixed') },
  times: { label: 'Times tables', facts: tables => allFacts('multiplication', undefined, { tables }) },
  divide: { label: 'Dividing', facts: tables => allFacts('division', undefined, { tables }) },
}
export const TABLES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
export const usesTables = set => set === 'times' || set === 'divide'
export const MAD_MINUTE = 60 // the classic: sixty facts in three columns on one page

// Facts per page: 5 across by 6 down written up and down, or 3 columns of
// 20 for a mad minute.
export const PER_PAGE = { vertical: 30, mad: MAD_MINUTE }

export function factPool(set, tables) {
  const def = FACT_SETS[set] || FACT_SETS.add
  const list = usesTables(set) ? (tables?.length ? tables.filter(t => TABLES.includes(t)) : [2, 5, 10]) : undefined
  return def.facts(list)
}

// `count` facts from the pool, in a seeded order. A pool smaller than the
// sheet is dealt again (reshuffled), never with the same fact twice in a row.
export function pickFacts(pool, count, seed) {
  if (!pool.length) return []
  const rng = makeRng(hashString(`facts:${seed}`))
  const out = []
  while (out.length < count) {
    let deck = rng.shuffle(pool)
    if (out.length && deck.length > 1 && deck[0].key === out[out.length - 1].key) deck = [...deck.slice(1), deck[0]]
    out.push(...deck.slice(0, count - out.length))
  }
  return out
}

export const factText = fact => `${fact.a} ${signOf(fact.op)} ${fact.b} =`

// settings: { set, tables, count, layout: 'vertical' | 'mad', seed }
export function factSheet({ set = 'add', tables, count = 30, layout = 'vertical', seed = 1 } = {}) {
  const mad = layout === 'mad'
  const n = mad ? MAD_MINUTE : Math.min(90, Math.max(10, Math.round(Number(count) || 30)))
  const facts = pickFacts(factPool(set, tables), n, seed).map((fact, i) => ({ ...fact, number: i + 1 }))
  const per = PER_PAGE[mad ? 'mad' : 'vertical']
  const pages = chunk(facts, per)
  const label = FACT_SETS[set]?.label || FACT_SETS.add.label
  const tableNote = usesTables(set) ? ` (${(tables?.length ? tables : [2, 5, 10]).join(', ')})` : ''
  return { title: mad ? `Mad minute: ${label}${tableNote}` : `${label}${tableNote}`, facts, pages, keyPages: chunk(facts, mad ? MAD_MINUTE : 90), mad }
}

// The 0 to 10 grid, blank, partly filled (a seeded share of the squares
// given as hints) or full (a reference chart). The answer key is the full
// grid. kind: 'addition' | 'multiplication'.
export function factGrid({ kind = 'addition', fill = 'blank', seed = 1, share = 0.35 } = {}) {
  const rows = gridCells(kind === 'multiplication' ? 'multiplication' : 'addition')
  const rng = makeRng(hashString(`grid:${kind}:${seed}`))
  const shown = rows.map(row => row.map(() => fill === 'full' || (fill === 'some' && rng.next() < share)))
  return { kind, sign: kind === 'multiplication' ? '×' : '+', rows, shown, title: kind === 'multiplication' ? 'Times table grid' : 'Addition grid' }
}
