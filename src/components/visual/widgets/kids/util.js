// Small shared helpers for the kid math widgets' logic modules. Pure, no DOM.

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

// Whole number from content, or the fallback when it is missing or not a number.
export function int(value, fallback = 0) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(n) : fallback
}

export const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i)

// Validation helper: push a message when a prop is not a whole number in range.
export function checkInt(errors, props, key, lo, hi, { optional = false } = {}) {
  const v = props?.[key]
  if (v === undefined) {
    if (!optional) errors.push(`${key} is required`)
    return
  }
  if (!Number.isInteger(v) || v < lo || v > hi) errors.push(`${key} must be a whole number from ${lo} to ${hi}`)
}

export function checkOneOf(errors, props, key, allowed, { optional = true } = {}) {
  const v = props?.[key]
  if (v === undefined) {
    if (!optional) errors.push(`${key} is required`)
    return
  }
  if (!allowed.includes(v)) errors.push(`${key} must be one of ${allowed.join(', ')}`)
}
