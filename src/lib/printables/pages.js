// Printable sheets: shared page geometry and chunking. Everything here is
// pure, so a sheet is a function of its settings and seed and the same
// settings always print the same pages.
//
// A US Letter page with 0.5 inch margins leaves 7.5 by 10 inches. Every page
// repeats the title and the name and date line (a page that gets separated
// still says whose it is), which leaves CONTENT_HEIGHT inches for problems.
export const PAGE_WIDTH = 7.5
export const PAGE_HEIGHT = 10
export const HEADER_HEIGHT = 1.25
export const FOOTER_HEIGHT = 0.3
export const CONTENT_HEIGHT = PAGE_HEIGHT - HEADER_HEIGHT - FOOTER_HEIGHT

// Split a list into pages of at most `size` entries (at least one page).
export function chunk(list, size) {
  const n = Math.max(1, Math.floor(size))
  const pages = []
  for (let i = 0; i < list.length; i += n) pages.push(list.slice(i, i + n))
  return pages.length ? pages : [[]]
}

// Rows of a two column layout. An entry is { span: 1 | 2, height } in inches.
// Half-width entries pair up with the next half-width entry; a full-width
// entry takes a row of its own. Order is kept, so problem numbers read down
// the page in order.
export function rowsOf(entries) {
  const rows = []
  for (let i = 0; i < entries.length; i++) {
    const a = entries[i]
    const b = entries[i + 1]
    if (a.span === 1 && b && b.span === 1) { rows.push({ cells: [i, i + 1], height: Math.max(a.height, b.height) }); i++ }
    else rows.push({ cells: [i], height: a.height })
  }
  return rows
}

// Whole rows go onto pages until the next row would not fit, so a problem is
// never split across two pages. A row taller than a page gets a page alone.
export function paginateRows(rows, capacity = CONTENT_HEIGHT) {
  const pages = []
  let page = [], used = 0
  for (const row of rows) {
    if (page.length && used + row.height > capacity + 1e-9) { pages.push(page); page = []; used = 0 }
    page.push(row)
    used += row.height
  }
  if (page.length) pages.push(page)
  return pages
}

// A small seeded number for a new sheet (printed in the footer, so the same
// sheet can be printed again). Takes the random source so tests can pin it.
export const newSeed = (random = Math.random) => 1000 + Math.floor(random() * 9000)

// Seeds from a URL or a text box: a whole number from 1 to 999999, or null.
export function parseSeed(value) {
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= 999999 ? n : null
}
