// Small pure helpers shared by the social studies widgets. No DOM.

// A fixed shuffle: the same list and seed always give the same order, so a
// lesson looks the same every time and tests can predict it. Never returns
// the list in its original order when it has two or more items (so the
// answer is not simply "top to bottom").
export function seededShuffle(list, seed = 1) {
  const out = list.slice()
  let s = (Math.abs(Math.round(seed)) % 2147483646) + 1
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  if (out.length > 1 && out.every((x, i) => x === list[i])) out.push(out.shift())
  return out
}

// A seed taken from some text, so each step shuffles in its own way.
export function seedFrom(text) {
  let h = 7
  for (const ch of String(text)) h = (h * 31 + ch.charCodeAt(0)) % 1000003
  return h
}

export const isNonEmptyString = v => typeof v === 'string' && v.trim().length > 0

// Ray casting point in polygon. pts is [[x, y], ...].
export function pointInPolygon([x, y], pts) {
  let inside = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j]
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}
