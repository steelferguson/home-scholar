// Splits docs/PARENT_GUIDE.md (the source of truth) for the in-app guide:
// "## " sections, each a list of markdown and table blocks. react-markdown
// renders the markdown (it never runs HTML); tables are ours, because it has
// no table support without a plugin. Tested in tests/parent-shell.test.js.
export const slugOf = title => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const isTableRow = line => /^\s*\|.*\|\s*$/.test(line)
const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim())

export function blocksOf(lines) {
  const blocks = []
  let text = []
  const flush = () => { const markdown = text.join('\n').trim(); if (markdown) blocks.push({ kind: 'markdown', markdown }); text = [] }
  for (let i = 0; i < lines.length; i++) {
    if (isTableRow(lines[i]) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      flush()
      const head = cells(lines[i])
      const rows = []
      for (i += 2; i < lines.length && isTableRow(lines[i]); i++) rows.push(cells(lines[i]))
      i--
      blocks.push({ kind: 'table', head, rows })
    } else text.push(lines[i])
  }
  flush()
  return blocks
}

// { intro: blocks, sections: [{ id, title, blocks }] }; the "# " title is dropped.
export function parseGuide(markdown) {
  const parts = [{ title: null, lines: [] }]
  for (const line of String(markdown).split(/\r?\n/)) {
    const heading = /^## +(.+?)\s*$/.exec(line)
    if (heading) parts.push({ title: heading[1], lines: [] })
    else if (!/^# /.test(line)) parts.at(-1).lines.push(line)
  }
  const [intro, ...sections] = parts
  return { intro: blocksOf(intro.lines), sections: sections.map(({ title, lines }) => ({ id: slugOf(title), title, blocks: blocksOf(lines) })) }
}
