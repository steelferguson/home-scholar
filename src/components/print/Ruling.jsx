import { useMemo } from 'react'
import { RULE } from '../../lib/printables/literacy.js'

const TRACE_FONT = 'Helvetica, Arial, "Liberation Sans", sans-serif'
const UNIT = 100 // svg units per inch

// Capital and x-height of the font the browser will really use, so the
// dotted midline sits where the traced lowercase letters reach. Falls back to
// Helvetica's proportions when there is no canvas.
function useFontMetrics() {
  return useMemo(() => {
    const fallback = { cap: 0.716, x: 0.519, measure: null }
    try {
      const ctx = document.createElement('canvas').getContext('2d')
      if (!ctx) return fallback
      ctx.font = `1000px ${TRACE_FONT}`
      const cap = ctx.measureText('H').actualBoundingBoxAscent / 1000
      const x = ctx.measureText('x').actualBoundingBoxAscent / 1000
      if (!(cap > 0.5 && cap < 0.9 && x > 0.3 && x < cap)) return fallback
      return { cap, x, measure: (text, size) => { ctx.font = `${size}px ${TRACE_FONT}`; return ctx.measureText(text).width } }
    } catch { return fallback }
  }, [])
}

// One row of three line primary paper, 7.5 inches wide: solid top line,
// dotted midline, dark baseline, room for tails. `trace` is grey text to
// write over (it prints as mid grey on any printer). Capitals fill the space
// from the top line to the baseline. The dotted midline sits at the font's
// x-height, so traced small letters touch it: a system font's small letters
// are taller than half, so it is above the middle. `half` puts it in the
// middle instead (plain paper, cursive copied from a chart).
export default function Ruling({ trace = null, width = 7.5, rule = RULE, half = false }) {
  const m = useFontMetrics()
  const W = width * UNIT
  const top = (rule.gap / 2) * UNIT
  const base = top + rule.body * UNIT
  const H = (rule.body + rule.descender + rule.gap) * UNIT
  const size = (rule.body * UNIT) / m.cap
  const mid = half ? base - (rule.body * UNIT) / 2 : base - size * m.x
  const fits = !trace || !m.measure || m.measure(trace, size) <= W - 16
  return <svg className="ps-rule" viewBox={`0 0 ${W} ${H}`} style={{ height: `${H / UNIT}in` }} aria-hidden={trace ? undefined : 'true'} role={trace ? 'img' : undefined} aria-label={trace ? `Trace: ${trace}` : undefined}>
    <line x1="0" x2={W} y1={top} y2={top} stroke="#000" strokeWidth="1.2" />
    <line x1="0" x2={W} y1={mid} y2={mid} stroke="#000" strokeWidth="1.2" strokeDasharray="6 5" />
    <line x1="0" x2={W} y1={base} y2={base} stroke="#000" strokeWidth="2.4" />
    {trace && <text x="8" y={base} fontFamily={TRACE_FONT} fontSize={size} fill="#a6a6a6" letterSpacing="1"
      {...(fits ? {} : { textLength: W - 16, lengthAdjust: 'spacingAndGlyphs' })}>{trace}</text>}
  </svg>
}
