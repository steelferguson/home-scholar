// Touch-first tap handling for SVG shapes. A tap fires on pointer-up when
// the finger moved less than a few pixels, so a scroll that starts on a
// counter never toggles it. Enter or Space also tap (keyboard users).
const SLOP = 12

export function tapProps(onTap, { label, disabled = false } = {}) {
  if (disabled) return { 'aria-disabled': true, role: 'button', 'aria-label': label }
  return {
    role: 'button',
    tabIndex: 0,
    'aria-label': label,
    style: { cursor: 'pointer', touchAction: 'manipulation', outline: 'none' },
    onPointerDown: e => { e.currentTarget.__tap = { x: e.clientX, y: e.clientY, id: e.pointerId } },
    onPointerUp: e => {
      const start = e.currentTarget.__tap
      e.currentTarget.__tap = null
      if (start && start.id === e.pointerId && Math.hypot(e.clientX - start.x, e.clientY - start.y) < SLOP) onTap(e)
    },
    onPointerCancel: e => { e.currentTarget.__tap = null },
    onKeyDown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap(e) } },
  }
}

// Kid palette: two counter colors, a "made by a trade" green, and the dark
// strokes that keep shapes readable on a phone in sunlight.
export const KID_COLORS = {
  a: { fill: '#FB923C', stroke: '#C2410C', name: 'orange' },
  b: { fill: '#38BDF8', stroke: '#0369A1', name: 'blue' },
  new: { fill: '#4ADE80', stroke: '#15803D', name: 'green' },
  plum: { fill: '#C084FC', stroke: '#7E22CE', name: 'purple' },
}
export const GROUP_COLORS = [KID_COLORS.b, KID_COLORS.a]
