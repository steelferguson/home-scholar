// Generic coins: plain circles, sized and colored like the real ones (the dime
// is the smallest, the quarter the biggest, the penny copper), labeled with value.
const COIN_STYLE = {
  1: { r: 21.5, fill: '#d97745', ring: '#9a4a1f', text: '#fff', name: 'penny' },
  5: { r: 24, fill: '#d6dbe1', ring: '#7b8794', text: '#1f2937', name: 'nickel' },
  10: { r: 20, fill: '#e5e7eb', ring: '#7b8794', text: '#1f2937', name: 'dime' },
  25: { r: 28, fill: '#d1d5db', ring: '#6b7280', text: '#1f2937', name: 'quarter' },
}

export function Coin({ value }) {
  const s = COIN_STYLE[value]
  if (!s) return null
  const d = s.r * 2 + 4
  return <svg viewBox={`0 0 ${d} ${d}`} width={`${d * 0.078}em`} height={`${d * 0.078}em`} role="img" aria-label={`${value} cent ${s.name}`}>
    <circle cx={d / 2} cy={d / 2} r={s.r} fill={s.fill} stroke={s.ring} strokeWidth="2.5" />
    <circle cx={d / 2} cy={d / 2} r={s.r - 3} fill="none" stroke={s.ring} strokeWidth="1" strokeDasharray="2 2" opacity="0.7" />
    <text x={d / 2} y={d / 2} textAnchor="middle" dominantBaseline="central" fontSize={value >= 10 ? 13 : 15} fontWeight="900"
      fill={s.text} fontFamily="system-ui, sans-serif">{value}¢</text>
  </svg>
}

export default function Coins({ coins }) {
  return <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-3 max-w-md text-[16px] sm:text-[22px]" data-testid="coins">
    {coins.map((c, i) => <Coin key={i} value={c} />)}
  </div>
}
