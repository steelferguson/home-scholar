// The portfolio: a child's work across the semester, from the same rows as the
// review queue (src/lib/workItems.js). Pure, tested in tests/paper-photos.test.js.
import { chicagoDate } from './wallet.js'

export const KINDS = [
  { id: 'writing', name: 'Writing', one: 'Writing' },
  { id: 'paper', name: 'Paper work', one: 'Paper work' },
  { id: 'investigation', name: 'Science logs', one: 'Science log' },
  { id: 'short_response', name: 'Reading answers', one: 'Reading answer' },
  { id: 'reading_log', name: 'Books', one: 'Book log' },
]
export const kindName = kind => KINDS.find(k => k.id === kind)?.one || 'Work'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
export const dayOf = item => (item.createdAt ? chicagoDate(new Date(item.createdAt)) : '')
export const monthOf = item => dayOf(item).slice(0, 7)
export const monthName = month => { const [y, m] = month.split('-').map(Number); return `${MONTHS[m - 1]} ${y}` }
export const dayName = day => { const [y, m, d] = day.split('-').map(Number); return `${MONTHS[m - 1]} ${d}, ${y}` }

// Kinds and months that have work, with counts; months newest first.
export function choices(items) {
  const kinds = KINDS.map(k => ({ ...k, count: items.filter(i => i.kind === k.id).length })).filter(k => k.count)
  const months = [...new Set(items.map(monthOf).filter(Boolean))].sort().reverse().map(id => ({ id, name: monthName(id), count: items.filter(i => monthOf(i) === id).length }))
  return { kinds, months }
}
// 'all' or null leaves a filter out. Keeps the order (newest first).
export const pick = (items, { kind = 'all', month = 'all' } = {}) =>
  items.filter(i => (!kind || kind === 'all' || i.kind === kind) && (!month || month === 'all' || monthOf(i) === month))
