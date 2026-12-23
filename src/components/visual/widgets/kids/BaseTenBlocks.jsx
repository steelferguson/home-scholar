import { useEffect, useRef, useState } from 'react'
import {
  initBaseTen, merge, canBundle, bundleIds, bundle, bundleTarget, breakBlock, toggleTake, addBlock, removeBlock,
  value, countOf, layout, matSize, rowOrigin, sentence, U, ONES_COLS, SIDE_GAP,
} from './baseTen'
import { tapProps, KID_COLORS, GROUP_COLORS } from './tap'
import { KidButton, Sentence, WidgetBox } from './ui'

const Y0 = 34
const STEP_MS = 480
const plural = (n, word) => (n === 1 ? word : `${word}s`)
const colorOf = b => (b.color === 'new' ? KID_COLORS.new : GROUP_COLORS[b.color] ?? KID_COLORS.b)

// Base-ten blocks on a place-value mat. Every block keeps its id and glides
// to its new spot, so trades can be watched: ten ones gather into a column,
// slide into the tens place and become a rod. A rod can also be broken into
// ten ones. Modes: show, build (+ten / +one), add (put together, trade),
// subtract (take away, break a ten).
export default function BaseTenBlocks({ mode = 'show', start, groups, hundreds = false, showValue = true, showSentence = true, onState }) {
  const [state, setState] = useState(() => initBaseTen({ start, groups }))
  const [size] = useState(() => {
    const s = initBaseTen({ start, groups })
    const total = value(s)
    const maxTens = mode === 'build' ? 9 : Math.max(Math.min(10, Math.floor(total / 10)), ...[0, 1].map(g => s.blocks.filter(b => b.group === g && b.kind === 'ten').length))
    return matSize({ maxTens: Math.max(4, maxTens), hundreds })
  })
  const [tool, setTool] = useState('take') // subtract mode: take | break
  const [anim, setAnim] = useState(null) // { override: {id: {x,y}}, glow: Set }
  // pending animation timers, cleared on unmount (a plain array: tap
  // handlers are built during render, so a ref would trip the hooks lint)
  const [timers] = useState(() => [])
  useEffect(() => () => timers.forEach(clearTimeout), [timers])
  const later = (ms, fn) => { timers.push(setTimeout(fn, ms)) }

  const commit = next => {
    setState(next)
    onState?.(next)
  }
  // Two addends sit side by side when there is room, else one above the other
  const boxRef = useRef(null)
  // 0 until measured: blocks mount only then, so they never glide in from a guessed layout
  const [boxW, setBoxW] = useState(() => (typeof ResizeObserver === 'undefined' ? 1 : 0))
  useEffect(() => {
    const el = boxRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([entry]) => setBoxW(entry.contentRect.width))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // Once put together there is one mat, drawn as big as it fits.
  const arrange = !state.merged && boxW >= 0.85 * (2 * size.width + SIDE_GAP) ? 'side' : 'stack'
  const origin = rowOrigin(state, size, 0, { y0: Y0, arrange })
  const busy = anim !== null
  const { pos, width: viewW, height } = layout(state, size, Y0, arrange)

  const doBundle = kind => {
    if (busy || !canBundle(state, kind, { allowHundreds: hundreds })) return
    const ids = bundleIds(state, kind)
    const glow = new Set(ids)
    if (kind === 'one') {
      const target = bundleTarget(state, size, Y0, arrange)
      // 1. gather the ten ones into a column at the left of the ones place
      const gather = {}
      ids.forEach((id, k) => { gather[id] = { x: origin.x + size.onesX - U - 8, y: target[k].y } })
      setAnim({ override: gather, glow })
      // 2. slide the column into the tens place
      later(STEP_MS, () => {
        const move = {}
        ids.forEach((id, k) => { move[id] = target[k] })
        setAnim({ override: move, glow })
      })
    } else {
      const move = {}
      ids.forEach(id => { move[id] = { x: origin.x + size.hundredsX, y: origin.y } })
      setAnim({ override: move, glow })
      later(STEP_MS, () => setAnim({ override: move, glow }))
    }
    // 3. swap the ten for one block of the next size
    later(STEP_MS * 2, () => { setAnim(null); commit(bundle(state, kind, { allowHundreds: hundreds })) })
  }

  const doBreak = id => {
    if (busy) return
    const rod = state.blocks.find(b => b.id === id)
    if (!rod || rod.kind === 'one') return
    // 1. the rod slides over to the ones place
    setAnim({ override: { [id]: { x: origin.x + size.onesX - U - 8, y: origin.y } }, glow: new Set([id]) })
    // 2. it becomes ten ones standing in a column, 3. they spread out
    later(STEP_MS, () => {
      const next = breakBlock(state, id)
      const fresh = next.blocks.slice(-10)
      const stack = {}
      fresh.forEach((b, k) => { stack[b.id] = rod.kind === 'ten' ? { x: origin.x + size.onesX - U - 8, y: origin.y + (9 - k) * U } : { x: origin.x + size.tensX, y: origin.y } })
      setAnim({ override: stack, glow: new Set(fresh.map(b => b.id)), instant: true })
      commit(next)
      later(40, () => setAnim({ override: {}, glow: new Set(fresh.map(b => b.id)) }))
      later(STEP_MS + 60, () => setAnim(null))
      if (mode === 'subtract') setTool('take')
    })
  }

  const onBlock = b => {
    if (busy) return
    if (mode === 'subtract') return tool === 'break' && b.kind !== 'one' && !b.taken ? doBreak(b.id) : commit(toggleTake(state, b.id))
    if (mode === 'build') return commit(removeBlock(state, b.id))
    if (mode === 'add' && b.kind === 'one' && canBundle(state, 'one')) return doBundle('one')
  }

  const tappable = mode === 'subtract' || mode === 'build' || (mode === 'add' && state.merged)
  const total = value(state)
  const rows = state.merged ? 1 : state.groups
  const places = [...(hundreds ? [['Hundreds', size.hundredsX, 10 * U + 20]] : []), ['Tens', size.tensX, size.onesX - size.tensX - 14], ['Ones', size.onesX, ONES_COLS * (U + 4)]]

  return <WidgetBox>
    <div ref={boxRef} className="w-full" />
    <svg viewBox={`0 0 ${viewW} ${height}`} className={`w-full wide:max-h-[38vh] ${!state.merged && arrange === 'stack' ? 'max-h-[62vh]' : ''}`} style={{ maxWidth: viewW * 1.8 }} data-testid="base-ten" data-value={total} data-arrange={arrange}>
      {Array.from({ length: rows }, (_, r) => {
        const { x: left, y: top } = rowOrigin(state, size, r, { y0: Y0, arrange })
        return <g key={r} transform={`translate(${left} 0)`}>
          {places.map(([name, x, w]) => <g key={name}>
            <rect x={x - 6} y={top - 8} width={w + 8} height={10 * U + 16} rx={10} fill={state.merged ? '#F1F5F9' : r === 0 ? '#F0F9FF' : '#FFF7ED'} stroke="#E2E8F0" strokeWidth={2} />
            {(r === 0 || arrange === 'side') && <text x={x + w / 2 - 2} y={top - 14} textAnchor="middle" fontSize={15} fontWeight={800} fill="#475569">{name}</text>}
          </g>)}
          {!state.merged && r > 0 && (arrange === 'side'
            ? <text x={-SIDE_GAP / 2} y={top + 5 * U + 10} textAnchor="middle" fontSize={30} fontWeight={900} fill="#475569">+</text>
            : <text x={size.width / 2} y={top - 14} textAnchor="middle" fontSize={22} fontWeight={900} fill="#475569">+</text>)}
        </g>
      })}
      {boxW > 0 && state.blocks.map(b => {
        const p = anim?.override[b.id] ?? pos[b.id]
        const glow = anim?.glow.has(b.id)
        const lockTap = !tappable || busy || (mode === 'add' && b.kind !== 'one')
        return <g key={b.id} data-block={b.kind} data-taken={b.taken ? 'yes' : 'no'}
          style={{ transform: `translate(${p.x}px, ${p.y}px)`, transition: anim?.instant ? 'none' : `transform ${STEP_MS - 40}ms cubic-bezier(.4,0,.2,1)` }}>
          <g {...tapProps(() => onBlock(b), { label: `${b.kind}${b.taken ? ', taken away' : ''}`, disabled: lockTap })}>
            <Block kind={b.kind} color={colorOf(b)} glow={glow} taken={b.taken} />
          </g>
        </g>
      })}
    </svg>

    {showValue && <p className="text-xl font-bold text-slate-600" data-testid="base-ten-readout">
      {countOf(state, 'hundred') > 0 && <><b className="text-3xl text-slate-800">{countOf(state, 'hundred')}</b> {plural(countOf(state, 'hundred'), 'hundred')}, </>}
      <b className="text-3xl text-slate-800">{countOf(state, 'ten')}</b> {plural(countOf(state, 'ten'), 'ten')} and <b className="text-3xl text-slate-800">{countOf(state, 'one')}</b> {plural(countOf(state, 'one'), 'one')}
      {state.merged && <> = <b className="text-3xl text-sky-700">{total}</b></>}
    </p>}

    <div className="flex flex-wrap justify-center gap-3">
      {mode === 'add' && !state.merged && <KidButton tone="go" disabled={busy} onClick={() => commit(merge(state))}>Put them together</KidButton>}
      {mode === 'add' && state.merged && <KidButton tone="green" disabled={busy || !canBundle(state, 'one')} onClick={() => doBundle('one')}>Trade 10 ones for 1 ten</KidButton>}
      {mode === 'add' && state.merged && hundreds && <KidButton tone="green" disabled={busy || !canBundle(state, 'ten', { allowHundreds: true })} onClick={() => doBundle('ten')}>Trade 10 tens for 1 hundred</KidButton>}
      {mode === 'subtract' && <div className="flex gap-3" role="radiogroup" aria-label="What a tap does">
        <KidButton role="radio" aria-checked={tool === 'take'} tone={tool === 'take' ? 'picked' : 'calm'} className="whitespace-nowrap px-4 text-lg" onClick={() => setTool('take')}>✖ Take away</KidButton>
        <KidButton role="radio" aria-checked={tool === 'break'} tone={tool === 'break' ? 'picked' : 'calm'} className="whitespace-nowrap px-4 text-lg" disabled={busy || countOf(state, 'ten') === 0} onClick={() => setTool('break')}>🔨 Break a ten</KidButton>
      </div>}
      {mode === 'build' && <>
        {hundreds && <KidButton tone="blue" onClick={() => commit(addBlock(state, 'hundred'))}>+ hundred</KidButton>}
        <KidButton tone="blue" disabled={countOf(state, 'ten') >= 9} onClick={() => commit(addBlock(state, 'ten'))}>+ ten</KidButton>
        <KidButton tone="blue" disabled={countOf(state, 'one') >= 9} onClick={() => commit(addBlock(state, 'one'))}>+ one</KidButton>
      </>}
    </div>
    {mode === 'subtract' && <p className="text-lg font-semibold text-slate-500">{tool === 'break' ? 'Tap a ten to break it into ones.' : 'Tap blocks to take them away.'}</p>}
    {showSentence && (mode === 'subtract' || mode === 'add') && <Sentence testId="base-ten-sentence">{sentence(state)}</Sentence>}
  </WidgetBox>
}

function Block({ kind, color, glow, taken }) {
  const stroke = glow ? '#F59E0B' : color.stroke
  const sw = glow ? 3.5 : 2
  const body = kind === 'one'
    ? <rect x={1} y={1} width={U - 2} height={U - 2} rx={3} fill={color.fill} stroke={stroke} strokeWidth={sw} />
    : kind === 'ten'
      ? <g>
        <rect x={1} y={1} width={U - 2} height={10 * U - 2} rx={3} fill={color.fill} stroke={stroke} strokeWidth={sw} />
        {Array.from({ length: 9 }, (_, i) => <line key={i} x1={1} x2={U - 1} y1={(i + 1) * U} y2={(i + 1) * U} stroke={color.stroke} strokeWidth={1.2} opacity={0.7} />)}
      </g>
      : <g>
        <rect x={1} y={1} width={10 * U - 2} height={10 * U - 2} rx={4} fill={color.fill} stroke={stroke} strokeWidth={sw} />
        {Array.from({ length: 9 }, (_, i) => <g key={i} stroke={color.stroke} strokeWidth={1} opacity={0.55}>
          <line x1={(i + 1) * U} x2={(i + 1) * U} y1={1} y2={10 * U - 1} />
          <line y1={(i + 1) * U} y2={(i + 1) * U} x1={1} x2={10 * U - 1} />
        </g>)}
      </g>
  const w = kind === 'hundred' ? 10 * U : U
  const h = kind === 'one' ? U : 10 * U
  return <g opacity={taken ? 0.35 : 1}>
    {/* a bigger invisible target so small cubes are easy to tap */}
    <rect x={-3} y={-3} width={w + 6} height={h + 6} fill="transparent" />
    {body}
    {taken && <g stroke="#DC2626" strokeWidth={4} strokeLinecap="round">
      <line x1={2} y1={Math.min(h, U) * 0.1 + (h > U ? h / 2 - U / 2 : 0)} x2={w - 2} y2={(h > U ? h / 2 + U / 2 : U * 0.9)} />
      <line x1={w - 2} y1={Math.min(h, U) * 0.1 + (h > U ? h / 2 - U / 2 : 0)} x2={2} y2={(h > U ? h / 2 + U / 2 : U * 0.9)} />
    </g>}
  </g>
}
