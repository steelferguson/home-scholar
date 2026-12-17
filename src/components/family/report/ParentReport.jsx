import { useState } from 'react'
import WeekTab from './WeekTab'
import CoverageTab from './CoverageTab'
import FactsTab from './FactsTab'
import RecordsTab from './RecordsTab'
import SettingsTab from './SettingsTab'
import './report.css'

const TABS = [
  ['week', 'This week'], ['coverage', 'Coverage'], ['facts', 'Facts'], ['records', 'Records'], ['settings', 'Settings'],
]

// Parent page section: what each child did this week, what they have
// mastered, where they are stuck, the records export and per-child settings.
// `client` is the Supabase client (passed in so fixtures can supply their own);
// `profiles` are the children on a daily plan. Mount only while parent
// controls are unlocked. Printing the page prints only the open tab.
export default function ParentReport({ client, profiles }) {
  const [childId, setChildId] = useState(null)
  const [tab, setTab] = useState('week')
  if (!profiles?.length) return null
  const child = profiles.find(p => p.id === childId) || profiles[0]
  return <section className="parent-report" aria-labelledby="report-heading" data-testid="parent-report">
    <div className="rp-head">
      <h2 id="report-heading">Reports</h2>
      <p className="rp-noprint">What {profiles.length > 1 ? 'each child' : child.name} did, what is mastered, and where to help.</p>
    </div>
    {profiles.length > 1 && <div className="rp-children rp-noprint" role="group" aria-label="Whose report">
      {profiles.map(p => <button key={p.id} type="button" className="rp-pill" aria-pressed={p.id === child.id} onClick={() => setChildId(p.id)}>{p.name}</button>)}
    </div>}
    <div className="rp-tabs rp-noprint" role="tablist" aria-label="Report sections">
      {TABS.map(([id, label]) => <button key={id} type="button" role="tab" id={`rp-tab-${id}`} aria-selected={tab === id} aria-controls="rp-panel"
        className="rp-tab" onClick={() => setTab(id)}>{label}</button>)}
    </div>
    <div id="rp-panel" role="tabpanel" aria-labelledby={`rp-tab-${tab}`} className="rp-panel">
      {tab === 'week' && <WeekTab key={child.id} client={client} child={child} />}
      {tab === 'coverage' && <CoverageTab key={child.id} client={client} child={child} />}
      {tab === 'facts' && <FactsTab key={child.id} client={client} child={child} />}
      {tab === 'records' && <RecordsTab key={child.id} client={client} child={child} />}
      {tab === 'settings' && <SettingsTab key={child.id} client={client} child={child} />}
    </div>
  </section>
}
