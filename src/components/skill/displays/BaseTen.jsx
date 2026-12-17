// Base-ten blocks: hundreds flats, tens rods, ones cubes. A rod is ten cubes
// and a flat is ten rods, drawn at the same unit so the sizes tell the story.
const U = 10 // viewBox units per cube
const cells = (cols, rows, color) => {
  const out = []
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    out.push(<rect key={`${r}-${c}`} x={c * U} y={r * U} width={U} height={U} fill={color} stroke="#1e3a5f" strokeWidth="0.8" />)
  }
  return out
}
function Block({ cols, rows, color, label, className }) {
  return <svg viewBox={`-1 -1 ${cols * U + 2} ${rows * U + 2}`} className={className} role="img" aria-label={label}>
    {cells(cols, rows, color)}
  </svg>
}

export default function BaseTen({ hundreds = 0, tens = 0, ones = 0 }) {
  // With hundreds on screen a cube is about 6px on a phone; tens and ones alone get bigger blocks.
  const flat = 'w-[62px] h-[62px] sm:w-[82px] sm:h-[82px]'
  const rod = hundreds ? 'w-[8px] h-[62px] sm:w-[10px] sm:h-[82px]' : 'w-[13px] h-[120px] sm:w-[16px] sm:h-[150px]'
  const cube = hundreds ? 'w-[8px] h-[8px] sm:w-[10px] sm:h-[10px]' : 'w-[13px] h-[13px] sm:w-[16px] sm:h-[16px]'
  return <div className="flex flex-wrap items-end justify-center gap-x-4 gap-y-2 max-w-md" data-testid="base-ten">
    {hundreds > 0 && <div className="flex flex-wrap gap-1.5 justify-center">
      {Array.from({ length: hundreds }, (_, i) => <Block key={i} cols={10} rows={10} color="#93c5fd" label="hundred" className={flat} />)}
    </div>}
    {tens > 0 && <div className={`flex ${hundreds ? 'gap-1' : 'gap-1.5'}`}>
      {Array.from({ length: tens }, (_, i) => <Block key={i} cols={1} rows={10} color="#6ee7b7" label="ten" className={rod} />)}
    </div>}
    {ones > 0 && <div className="grid grid-cols-2 gap-1 content-end">
      {Array.from({ length: ones }, (_, i) => <Block key={i} cols={1} rows={1} color="#fcd34d" label="one" className={cube} />)}
    </div>}
  </div>
}
