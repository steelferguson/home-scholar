// Small shared pieces for the report tabs.

export function MissingNote({ script = 'scripts/setup_reports.sql', what = 'Reports' }) {
  return <p className="rp-note" data-testid="report-missing">{what} need the database update (<code>{script}</code>). Run it in the Supabase SQL editor, then reopen this page.</p>
}

// Loading, missing and error states for a useLoad() result; children render when ready.
export function LoadState({ load, missing, children }) {
  if (load.status === 'loading') return <p role="status" className="rp-muted">Loading…</p>
  if (load.status === 'missing') return missing || <MissingNote />
  if (load.status === 'error') return <p role="alert" className="rp-note">{load.error} <button type="button" className="rp-link" onClick={load.reload}>Try again</button></p>
  return children(load.data)
}

export function Tile({ label, value, sub, testid }) {
  return <div className="rp-tile" data-testid={testid}>
    <span className="rp-tile-label">{label}</span>
    <strong className="rp-tile-value">{value}</strong>
    {sub && <span className="rp-tile-sub">{sub}</span>}
  </div>
}
