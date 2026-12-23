// Small pieces shared by the Progress tabs.
export function Skeleton({ rows = 3, label = 'Loading…' }) {
  return <div className="pg-skeleton" role="status"><span className="pg-hidden">{label}</span>
    {Array.from({ length: rows }, (_, i) => <span key={i} className="pg-bone" aria-hidden="true" />)}
  </div>
}
export function Problem({ message, onRetry }) {
  return <div className="pg-note" role="alert"><p>{message}</p>{onRetry && <button type="button" className="pg-btn" onClick={onRetry}>Try again</button>}</div>
}
export function Chip({ tone, children }) { return <span className={`pg-chip is-${tone}`}>{children}</span> }
export function Bar({ value, total, label }) {
  return <span className="pg-bar" role="img" aria-label={label}><span style={{ width: `${total ? (value * 100) / total : 0}%` }} /></span>
}
