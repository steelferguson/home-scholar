// One unit marker (paper clip, cube, eraser) beside a longer object, with no
// ruler: estimate how many markers long it is (meas.estimate).
const LINE = '#134e4a'

function Marker({ kind, x, y, w }) {
  if (kind === 'clip') {
    const h = 18
    return <g fill="none" stroke="#475569" strokeWidth="2.5">
      <rect x={x} y={y} width={w} height={h} rx={h / 2} />
      <rect x={x + 4} y={y + 3.5} width={w - 10} height={h - 7} rx={(h - 7) / 2} />
    </g>
  }
  if (kind === 'cube') return <rect x={x} y={y} width={w} height={w} fill="#f87171" stroke="#7f1d1d" strokeWidth="2" />
  return <rect x={x} y={y} width={w} height={18} rx="4" fill="#f9a8d4" stroke="#831843" strokeWidth="2" />
}

export default function Estimate({ marker, markerName, object, length }) {
  const unit = Math.min(36, 300 / Math.max(length, 1))
  const W = 340, L = 20
  const objLen = unit * length
  const markY = 32, objY = markY + (marker === 'cube' ? unit : 18) + 40
  return <svg viewBox={`0 0 ${W} ${objY + 40}`} className="w-full max-w-md" role="img" aria-label={`One ${markerName} and a ${object?.name}`} data-testid="estimate">
    <text x={L} y={18} fontSize="19" fontWeight="800" fill={LINE} fontFamily="system-ui, sans-serif">1 {markerName}</text>
    <Marker kind={marker} x={L} y={markY} w={unit} />
    <text x={L} y={objY - 10} fontSize="19" fontWeight="800" fill={LINE} fontFamily="system-ui, sans-serif">{object?.name}</text>
    <rect x={L} y={objY} width={objLen} height="26" rx="9" fill={object?.color || '#60a5fa'} stroke="#374151" strokeWidth="1.5" />
    {object?.name === 'snake' && <circle cx={L + objLen - 9} cy={objY + 10} r="2.5" fill="#111827" />}
  </svg>
}
