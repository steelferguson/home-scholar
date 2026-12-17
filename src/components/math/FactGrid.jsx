import { factState, gridCells, signOf } from '../../lib/mathFacts'

// The addition table (or times table) as a grid a child fills in: each square
// is colored by how well that fact is going. 12 columns fit a 390px phone.
const TONES = {
  dark: {
    new: 'bg-white/10 text-white/60', learning: 'bg-orange-300 text-orange-950',
    known: 'bg-sky-200 text-sky-950', fast: 'bg-yellow-300 text-teal-950 font-extrabold',
    head: 'text-white/90', ring: 'ring-2 ring-white', legend: 'text-white',
  },
  light: {
    new: 'bg-gray-100 text-gray-400', learning: 'bg-orange-200 text-orange-950',
    known: 'bg-sky-200 text-sky-950', fast: 'bg-yellow-300 text-yellow-950 font-extrabold',
    head: 'text-gray-500', ring: 'ring-2 ring-teal-700', legend: 'text-gray-700',
  },
}
const LEGEND = [['new', 'Not yet'], ['learning', 'Learning'], ['known', 'Know it'], ['fast', 'Fast!']]
const CORNER = { addition: '+', subtraction: '+', multiplication: signOf('x'), division: signOf('x') }

export default function FactGrid({ kind = 'addition', stats = {}, highlight, tone = 'dark', title }) {
  const colors = TONES[tone] || TONES.dark
  const rows = gridCells(kind)
  const counts = { new: 0, learning: 0, known: 0, fast: 0 }
  const states = rows.map(row => row.map(cell => {
    if (!cell) return null
    const state = factState(stats[cell.key]); counts[state]++; return state
  }))
  const head = `flex items-center justify-center text-[11px] sm:text-sm font-bold ${colors.head}`
  return <figure className="w-full max-w-md" data-testid="fact-grid" data-kind={kind}>
    {title && <figcaption className={`text-center text-lg font-bold mb-2 ${colors.legend}`}>{title}</figcaption>}
    <div className="grid gap-[2px]" style={{ gridTemplateColumns: 'repeat(12, minmax(0, 1fr))' }} role="table" aria-label={`${kind} fact grid`}>
      <div className={`${head} aspect-square`} role="columnheader">{CORNER[kind] || '+'}</div>
      {rows[0].map((_, col) => <div key={col} className={`${head} aspect-square`} role="columnheader">{col}</div>)}
      {rows.map((row, r) => [
        <div key={`h${r}`} className={`${head} aspect-square`} role="rowheader">{r}</div>,
        ...row.map((cell, c) => cell
          ? <div key={c} role="cell" title={cell.title} aria-label={`${cell.title}, ${LEGEND.find(([s]) => s === states[r][c])[1]}`} data-state={states[r][c]}
              className={`aspect-square rounded flex items-center justify-center text-[11px] sm:text-sm tabular-nums ${colors[states[r][c]]} ${highlight?.has(cell.key) ? colors.ring : ''}`}>{cell.label}</div>
          : <div key={c} role="cell" aria-hidden="true" className="aspect-square" />),
      ])}
    </div>
    <div className={`flex flex-wrap justify-center gap-x-4 gap-y-1 mt-3 text-sm ${colors.legend}`}>
      {LEGEND.map(([state, label]) => <span key={state} className="flex items-center gap-1.5">
        <span className={`inline-block w-4 h-4 rounded ${colors[state]}`} aria-hidden="true" />{label} <span className="tabular-nums opacity-75">{counts[state]}</span>
      </span>)}
    </div>
  </figure>
}
