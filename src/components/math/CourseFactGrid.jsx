import { useState } from 'react'
import { useFactStats } from '../../hooks/useFactStats'
import FactGrid from './FactGrid'

// Which fact grids a math course page offers, by course slug.
const COURSE_GRIDS = {
  'math-facts': ['addition', 'subtraction'],
  'math-strategies': ['addition'],
  'times-tables': ['multiplication', 'division'],
}
const LABELS = { addition: 'Adding', subtraction: 'Taking away', multiplication: 'Times', division: 'Dividing' }

// A quiet "Fact grid" button on a math course page; stats load only when opened.
export default function CourseFactGrid({ slug }) {
  const [open, setOpen] = useState(false)
  const kinds = COURSE_GRIDS[slug]
  if (!kinds) return null
  return <div className="my-4">
    <button type="button" className="quiet-button" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? 'Hide fact grid' : 'Show fact grid'}</button>
    {open && <OpenGrid kinds={kinds} />}
  </div>
}

function OpenGrid({ kinds }) {
  const stats = useFactStats()
  const [kind, setKind] = useState(kinds[0])
  if (!stats.ready) return <p className="mt-3 text-sm text-gray-500">Loading facts…</p>
  return <div className="mt-3 flex flex-col items-center gap-3">
    {kinds.length > 1 && <div className="flex gap-2" role="group" aria-label="Which grid">
      {kinds.map(k => <button key={k} type="button" aria-pressed={k === kind} onClick={() => setKind(k)}
        className={`rounded-full px-4 py-2 text-sm font-bold ${k === kind ? 'bg-teal-700 text-white' : 'bg-gray-100 text-gray-700'}`}>{LABELS[k]}</button>)}
    </div>}
    <FactGrid kind={kind} stats={stats.stats} tone="light" />
  </div>
}
