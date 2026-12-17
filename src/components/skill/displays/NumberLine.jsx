import { fmt } from '../../../lib/mathgen/item.js'

// Open number line: ticks at every step, some labeled, an arrow over the mark.
export default function NumberLine({ start, end, step, labels, mark }) {
  const W = 360, L = 30, R = 330, Y = 58
  const ticks = Math.round((end - start) / step)
  const x = (v) => L + ((v - start) / (end - start)) * (R - L)
  const wide = Math.max(...labels.map((l) => fmt(l).length)) > 3
  return <svg viewBox={`0 0 ${W} 104`} className="w-full max-w-lg" role="img" aria-label={`Number line from ${start} to ${end}`} data-testid="number-line">
    <line x1={L - 16} y1={Y} x2={R + 16} y2={Y} stroke="#134e4a" strokeWidth="3" />
    <path d={`M${L - 20} ${Y} l10 -6 v12 z`} fill="#134e4a" />
    <path d={`M${R + 20} ${Y} l-10 -6 v12 z`} fill="#134e4a" />
    {Array.from({ length: ticks + 1 }, (_, i) => {
      const v = start + i * step
      const labeled = labels.includes(v)
      return <g key={i}>
        <line x1={x(v)} y1={Y - (labeled ? 12 : 9)} x2={x(v)} y2={Y + (labeled ? 12 : 9)} stroke="#134e4a" strokeWidth={labeled ? 3 : 2} />
        {labeled && <text x={x(v)} y={Y + 36} textAnchor="middle" fontSize={wide ? 19 : 22} fontWeight="800" fill="#134e4a" fontFamily="system-ui, sans-serif">{fmt(v)}</text>}
      </g>
    })}
    <g data-testid="mark">
      <text x={x(mark)} y="16" textAnchor="middle" fontSize="22" fontWeight="900" fill="#dc2626" fontFamily="system-ui, sans-serif">?</text>
      <path d={`M${x(mark)} ${Y - 14} l-8 -14 h16 z`} fill="#dc2626" />
      <circle cx={x(mark)} cy={Y} r="5" fill="#dc2626" />
    </g>
  </svg>
}
