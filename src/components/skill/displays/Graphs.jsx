// Bar graph and pictograph, intervals of one, up to four categories.
export function BarGraph({ title, categories, max }) {
  const W = 360, H = 250, L = 34, R = 350, T = 34, B = 200
  const top = Math.max(max, ...categories.map((c) => c.value))
  const y = (v) => B - (v / top) * (B - T)
  const slot = (R - L) / categories.length
  const barW = Math.min(52, slot * 0.6)
  const every = top > 10 ? 2 : 1
  return <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-lg" role="img" aria-label={`Bar graph: ${title}`} data-testid="bar-graph">
    <text x={W / 2} y="18" textAnchor="middle" fontSize="17" fontWeight="900" fill="#134e4a" fontFamily="system-ui, sans-serif">{title}</text>
    {Array.from({ length: top + 1 }, (_, v) => <g key={v}>
      <line x1={L} y1={y(v)} x2={R} y2={y(v)} stroke={v === 0 ? '#134e4a' : '#cbd5e1'} strokeWidth={v === 0 ? 2.5 : 1} />
      {v % every === 0 && <text x={L - 7} y={y(v)} textAnchor="end" dominantBaseline="central" fontSize="13" fontWeight="700" fill="#334155" fontFamily="system-ui, sans-serif">{v}</text>}
    </g>)}
    <line x1={L} y1={T - 6} x2={L} y2={B} stroke="#134e4a" strokeWidth="2.5" />
    {categories.map((c, i) => {
      const cx = L + slot * (i + 0.5)
      return <g key={c.label}>
        <rect x={cx - barW / 2} y={y(c.value)} width={barW} height={B - y(c.value)} fill={['#38bdf8', '#f472b6', '#a3e635', '#fbbf24'][i]} stroke="#134e4a" strokeWidth="1.5" />
        <text x={cx} y={B + 22} textAnchor="middle" fontSize="18" fontFamily="system-ui, sans-serif">{c.emoji}</text>
        <text x={cx} y={B + 42} textAnchor="middle" fontSize="14" fontWeight="800" fill="#134e4a" fontFamily="system-ui, sans-serif">{c.label}</text>
      </g>
    })}
  </svg>
}

export function Pictograph({ title, categories }) {
  return <div className="w-full max-w-lg" data-testid="pictograph">
    <p className="text-center text-lg font-black text-teal-900 mb-2">{title}</p>
    <table className="w-full border-collapse">
      <tbody>
        {categories.map((c) => <tr key={c.label} className="border-t-2 border-teal-100 first:border-t-0">
          <th scope="row" className="text-left align-middle pr-2 py-1.5 w-16 sm:w-32 text-[15px] sm:text-lg font-extrabold text-teal-900 whitespace-nowrap">{c.label}</th>
          <td className="py-1.5 border-l-2 border-teal-200 pl-2">
            <span className="flex flex-wrap sm:gap-x-0.5 text-[16px] sm:text-[24px] leading-tight" aria-label={`${c.value} ${c.label}`}>
              {Array.from({ length: c.value }, (_, i) => <span key={i} aria-hidden="true">{c.emoji}</span>)}
            </span>
          </td>
        </tr>)}
      </tbody>
    </table>
    <p className="text-right text-sm font-bold text-teal-800 mt-1">Each picture = 1</p>
  </div>
}
