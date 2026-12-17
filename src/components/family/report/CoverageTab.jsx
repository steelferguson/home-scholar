import { coverage, coverageSummary, sourceAvailability, COVERAGE_STATES, COVERAGE_LABELS } from '../../../lib/report'
import { loadCoverage, useLoad } from './reportApi'
import { LoadState, MissingNote } from './Common'

// "Are we covering second grade": the skill map as a checklist by subject and
// strand, with each skill's state and TEKS code.
export default function CoverageTab({ client, child }) {
  const load = useLoad(async () => {
    const { map, progress, missing, courses, lessons } = await loadCoverage(client, child.id)
    return { data: { subjects: coverage(map, progress, sourceAvailability(courses, lessons)), missing } }
  }, child.id)
  return <div data-testid="report-coverage">
    <h3 className="rp-weektitle"><span className="rp-printonly">{child.name}: </span>Second grade coverage</h3>
    <p className="rp-muted">Every second grade skill in the plan, grouped by subject. TEKS codes are the Texas standards. “Coming soon” means no lesson for it yet.</p>
    <LoadState load={load}>{({ subjects, missing }) => <>
      {missing && <MissingNote script="scripts/setup_skills.sql" what="Skill progress" />}
      <ul className="rp-legendchips" aria-label="Key">{COVERAGE_STATES.map(s => <li key={s} className={`rp-chip is-${s}`}>{COVERAGE_LABELS[s]}</li>)}</ul>
      <table className="rp-table rp-cov-summary" data-testid="coverage-summary">
        <thead><tr><th scope="col">Subject</th><th scope="col">Mastered</th><th scope="col">Working on</th><th scope="col">Skills</th></tr></thead>
        <tbody>{subjects.map(s => <tr key={s.subject}><th scope="row">{s.name}</th><td>{s.counts.mastered}</td><td>{s.counts.practicing + s.counts.learning}</td><td>{s.total}</td></tr>)}</tbody>
      </table>
      {subjects.map((s, i) => <details key={s.subject} className="rp-subject" open={i === 0} data-testid={`coverage-${s.subject}`}>
        <summary>
          <b>{s.name}</b><span className="rp-muted">{coverageSummary(s.counts)}</span>
          <Bar counts={s.counts} total={s.total} />
        </summary>
        {s.strands.map(strand => <div key={strand.strand} className="rp-strand">
          <h5>{strand.strand[0].toUpperCase() + strand.strand.slice(1)}</h5>
          <ul>{strand.skills.map(skill => <li key={skill.id} className="rp-skill" data-state={skill.state}>
            <span className={`rp-chip is-${skill.state}`}>{COVERAGE_LABELS[skill.state]}</span>
            <span className="rp-skill-name" title={skill.description}>{skill.name}</span>
            {skill.teks && <span className="rp-teks">{skill.teks}</span>}
          </li>)}</ul>
        </div>)}
      </details>)}
    </>}</LoadState>
  </div>
}

function Bar({ counts, total }) {
  return <span className="rp-bar" aria-hidden="true">
    {['mastered', 'practicing', 'learning'].map(s => counts[s] ? <span key={s} className={`is-${s}`} style={{ width: `${(counts[s] * 100) / total}%` }} /> : null)}
  </span>
}
