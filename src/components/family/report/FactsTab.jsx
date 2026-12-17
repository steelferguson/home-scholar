import { useState } from 'react'
import FactGrid from '../../math/FactGrid'
import { loadFactStats, useLoad } from './reportApi'
import { LoadState } from './Common'

const KINDS = [['addition', 'Adding'], ['subtraction', 'Taking away'], ['multiplication', 'Times'], ['division', 'Dividing']]

// The Math Facts grids for one child, the same grids the child sees.
export default function FactsTab({ client, child }) {
  const [kind, setKind] = useState('addition')
  const load = useLoad(async () => ({ data: await loadFactStats(client, child.id) }), child.id)
  return <div data-testid="report-facts">
    <h3 className="rp-weektitle"><span className="rp-printonly">{child.name}: </span>Math facts</h3>
    <p className="rp-muted">Each square is one fact. Know it means right at least twice and twice as often as missed; fast means right on the first try in under 4 seconds on 3 days.</p>
    <div className="rp-children rp-noprint" role="group" aria-label="Which grid">
      {KINDS.map(([k, label]) => <button key={k} type="button" className="rp-pill" aria-pressed={k === kind} onClick={() => setKind(k)}>{label}</button>)}
    </div>
    <LoadState load={load}>{stats => <div className="rp-grid"><FactGrid kind={kind} stats={stats} tone="light" title={KINDS.find(([k]) => k === kind)[1]} /></div>}</LoadState>
  </div>
}
