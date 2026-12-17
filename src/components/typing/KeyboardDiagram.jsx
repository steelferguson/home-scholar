import { FINGERS, ROWS, HOME_KEYS } from '../../lib/typing'

// The keyboard drawn on screen. Every key is tinted with its finger's color;
// the key to press next (and the Shift key for a capital) lights up.
//   target: { key, finger, shift } from keyFor(), or null
export function KeyboardDiagram({ target }) {
  const lit = k => target?.key === k
  const offsets = ['0', '4%', '9%']
  return <div className="w-full max-w-2xl mx-auto select-none" aria-hidden="true" data-testid="keyboard">
    {ROWS.map((row, r) => <div key={r} className="flex gap-1 sm:gap-1.5 mb-1 sm:mb-1.5" style={{ paddingLeft: offsets[r] }}>
      {r === 2 && <ShiftKey on={target?.shift === 'left'} />}
      {row.map(([k, f]) => <Key key={k} label={k} finger={f} on={lit(k)} bump={k === 'f' || k === 'j'} home={HOME_KEYS.has(k)} />)}
      {r === 2 && <ShiftKey on={target?.shift === 'right'} />}
    </div>)}
    <div className="flex justify-center">
      <div className={`h-9 sm:h-11 w-1/2 rounded-lg border-2 flex items-center justify-center text-xs sm:text-sm font-bold transition
        ${lit(' ') ? 'scale-105 border-white text-white shadow-[0_0_0_4px_rgba(255,255,255,0.6)]' : 'border-white/30 text-white/70'}`}
        style={{ background: lit(' ') ? FINGERS.th.color : 'rgba(148,163,184,0.35)' }} data-key=" " data-lit={lit(' ') || undefined}>space</div>
    </div>
  </div>
}

function Key({ label, finger, on, bump, home }) {
  const color = FINGERS[finger].color
  return <div data-key={label} data-lit={on || undefined}
    className={`relative flex-1 aspect-square max-h-14 rounded-lg border-2 flex items-center justify-center text-base sm:text-xl font-extrabold uppercase transition
      ${on ? 'scale-110 z-10 border-white text-white shadow-[0_0_0_4px_rgba(255,255,255,0.7)]' : `border-white/20 ${home ? 'text-white' : 'text-white/80'}`}`}
    style={{ background: on ? color : `${color}${home ? '66' : '40'}` }}>
    {label}
    {bump && <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-3 h-0.5 rounded bg-white/90" />}
  </div>
}

function ShiftKey({ on }) {
  return <div data-key="shift" data-lit={on || undefined}
    className={`flex-[1.4] rounded-lg border-2 flex items-center justify-center text-[10px] sm:text-sm font-bold transition
      ${on ? 'scale-105 z-10 border-white text-white shadow-[0_0_0_4px_rgba(255,255,255,0.7)]' : 'border-white/20 text-white/70'}`}
    style={{ background: on ? FINGERS.lp.color : `${FINGERS.lp.color}40` }}>shift</div>
}

// Two hands, each finger in its color; the finger to use glows. For a
// capital, the pinky on the other hand glows too (it holds Shift).
const FINGER_SHAPES = {
  lp: { x: 14, y: 34, h: 40 }, lr: { x: 38, y: 18, h: 56 }, lm: { x: 62, y: 10, h: 64 }, li: { x: 86, y: 20, h: 54 },
  ri: { x: 194, y: 20, h: 54 }, rm: { x: 218, y: 10, h: 64 }, rr: { x: 242, y: 18, h: 56 }, rp: { x: 266, y: 34, h: 40 },
}

export function Hands({ target }) {
  const glow = new Set()
  if (target) {
    if (target.finger === 'th') { glow.add('lt'); glow.add('rt') } else glow.add(target.finger)
    if (target.shift === 'left') glow.add('lp')
    if (target.shift === 'right') glow.add('rp')
  }
  const finger = (id, { x, y, h }) => <rect key={id} x={x} y={y} width="20" height={h + 20} rx="10"
    fill={FINGERS[id].color} opacity={glow.has(id) ? 1 : 0.3} stroke={glow.has(id) ? 'white' : 'none'} strokeWidth="3" data-finger={id} data-lit={glow.has(id) || undefined} />
  const thumb = (id, x, rot) => <rect key={id} x={x} y="64" width="18" height="44" rx="9" transform={`rotate(${rot} ${x + 9} 86)`}
    fill={FINGERS.th.color} opacity={glow.has(id) ? 1 : 0.3} stroke={glow.has(id) ? 'white' : 'none'} strokeWidth="3" data-finger="th" />
  return <svg viewBox="0 0 300 130" className="w-full max-w-xs mx-auto" aria-hidden="true" data-testid="hands">
    <rect x="12" y="74" width="96" height="52" rx="18" fill="white" opacity="0.18" />
    <rect x="192" y="74" width="96" height="52" rx="18" fill="white" opacity="0.18" />
    {Object.entries(FINGER_SHAPES).map(([id, s]) => finger(id, s))}
    {thumb('lt', 112, 35)}
    {thumb('rt', 170, -35)}
  </svg>
}
