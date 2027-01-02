import { READING_PASSAGES } from './literacy.js'

// A fixed, child-readable reference travels with the existing offline card.
// The step UUID alone identifies the work. Never interpret a title as a URL.
export const sheets = [
  { title: 'Math worksheet', label: 'Addition with regrouping', max: 999999,
    url: n => 'math&skills=add2.regroup&level=2&n=12&seed=' + n },
  { title: 'Reading passage', label: 'Reading comprehension', max: READING_PASSAGES,
    url: n => 'passage&passage=' + n },
]

export function worksheetUrl(title) {
  const [name, number] = String(title).split(' #')
  const sheet = sheets.find(s => s.title === name)
  if (!sheet || !/^[1-9]\d*$/.test(number) || Number(number) > sheet.max || title !== name + ' #' + number) return null
  return '/parent/print?sheet=' + sheet.url(number)
}
