import { useState } from 'react'
import { chicagoDate, addDays } from '../../../lib/skills'
import { buildCsv, recordsFileName, subjectName, shortDate, compactResult, shareOrDownload } from '../../../lib/report'
import { isNativeShell } from '../../../lib/nativeBridge'
import { useAction } from '../shell/useAction'
import { loadRecords, useLoad } from './reportApi'
import { LoadState } from './Common'

const PREVIEW = 40

// Records export: a date range, a preview table, a CSV download and print.
export default function RecordsTab({ client, child }) {
  const today = chicagoDate()
  const [range, setRange] = useState({ from: addDays(today, -13), to: today })
  const [draft, setDraft] = useState(range)
  const load = useLoad(() => loadRecords(client, child.id, range.from, range.to), `${child.id}:${range.from}:${range.to}`)
  const { busy, error, run } = useAction()
  const download = file => {
    const url = URL.createObjectURL(file)
    const a = Object.assign(document.createElement('a'), { href: url, download: file.name })
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const exportCsv = rows => run(() => shareOrDownload({
    text: buildCsv(rows), name: recordsFileName(child.name, range.from, range.to), title: `${child.name} records`,
    nav: navigator, touch: isNativeShell || window.matchMedia('(pointer: coarse)').matches, download,
  }))
  return <div data-testid="report-records">
    <h3 className="rp-weektitle"><span className="rp-printonly">{child.name}: </span>Records, {shortDate(range.from)} to {shortDate(range.to)}</h3>
    <p className="rp-muted rp-noprint">Dates, subjects, lessons and results, for your own files or if {child.name} goes back to school. Texas does not require these.</p>
    <form className="rp-range rp-noprint" onSubmit={event => { event.preventDefault(); if (draft.from && draft.to) setRange(draft) }}>
      <label>From <input type="date" value={draft.from} max={draft.to} onChange={event => setDraft({ ...draft, from: event.target.value })} required /></label>
      <label>To <input type="date" value={draft.to} min={draft.from} onChange={event => setDraft({ ...draft, to: event.target.value })} required /></label>
      <button className="rp-btn" type="submit">Show</button>
    </form>
    <LoadState load={load}>{rows => <>
      <div className="rp-actions rp-noprint">
        <button type="button" className="rp-btn is-primary" disabled={busy || !rows.length} onClick={() => exportCsv(rows)}>Download CSV</button>
        <button type="button" className="rp-btn" onClick={() => window.print()}>Print</button>
        <span className="rp-muted">{rows.length} {rows.length === 1 ? 'record' : 'records'}</span>
      </div>
      {error && <p role="alert" className="rp-note rp-noprint">{error}</p>}
      {rows.length === 0 ? <p className="rp-note">No records in these dates.</p>
        : <div className="rp-scroll"><table className="rp-table rp-records" data-testid="records-table">
          <thead><tr><th scope="col">Date</th><th scope="col">Subject</th><th scope="col">Lesson</th><th scope="col">Result</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className={i >= PREVIEW ? 'rp-printonly-row' : ''}>
            <td className="rp-nowrap">{shortDate(String(r.day).slice(0, 10))}</td>
            <td>{subjectName(r.subject)}</td>
            <td>{r.course && r.course !== r.lesson_title ? <><span className="rp-muted">{r.course}:</span> {r.lesson_title}</> : r.lesson_title}{r.kind === 'Extra practice' || r.kind === 'Writing' || r.kind === 'Reading log' || r.kind === 'Science log' ? <span className="rp-tag">{r.kind}</span> : null}</td>
            <td>{compactResult(r.result)}</td>
          </tr>)}</tbody>
        </table></div>}
      {rows.length > PREVIEW && <p className="rp-muted rp-noprint">Showing the first {PREVIEW}. The download and the printout have all {rows.length}.</p>}
    </>}</LoadState>
  </div>
}
