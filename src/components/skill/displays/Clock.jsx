// Analog clock face. The short hour hand moves between numbers as the minutes
// pass (at 3:45 it is most of the way to 4), the way a real clock does.
export default function Clock({ hour, minute, size = 'w-52 h-52 sm:w-64 sm:h-64' }) {
  const hourAngle = ((hour % 12) + minute / 60) * 30
  const minuteAngle = minute * 6
  const hand = (angle, length) => {
    const r = (angle - 90) * Math.PI / 180
    return { x2: 100 + length * Math.cos(r), y2: 100 + length * Math.sin(r) }
  }
  return <svg viewBox="0 0 200 200" className={size} role="img" aria-label="A clock">
    <circle cx="100" cy="100" r="96" fill="#fff" stroke="#134e4a" strokeWidth="6" />
    {Array.from({ length: 60 }, (_, i) => {
      const r = (i * 6 - 90) * Math.PI / 180
      const big = i % 5 === 0
      const inner = big ? 80 : 86
      return <line key={i} x1={100 + inner * Math.cos(r)} y1={100 + inner * Math.sin(r)} x2={100 + 91 * Math.cos(r)} y2={100 + 91 * Math.sin(r)}
        stroke="#134e4a" strokeWidth={big ? 3 : 1.2} />
    })}
    <line x1="100" y1="100" {...hand(minuteAngle, 82)} stroke="#2563eb" strokeWidth="5" strokeLinecap="round" data-testid="minute-hand" />
    <line x1="100" y1="100" {...hand(hourAngle, 48)} stroke="#dc2626" strokeWidth="9" strokeLinecap="round" data-testid="hour-hand" />
    {/* Numbers sit over the hands with a white halo, so a hand never hides one. */}
    {Array.from({ length: 12 }, (_, i) => {
      const n = i + 1
      const r = (n * 30 - 90) * Math.PI / 180
      return <text key={n} x={100 + 66 * Math.cos(r)} y={100 + 66 * Math.sin(r)} textAnchor="middle" dominantBaseline="central"
        fontSize="19" fontWeight="800" fill="#134e4a" stroke="#fff" strokeWidth="5" paintOrder="stroke" fontFamily="system-ui, sans-serif">{n}</text>
    })}
    <circle cx="100" cy="100" r="7" fill="#134e4a" />
  </svg>
}
