import Clock from '../skill/displays/Clock'
import Coins from '../skill/displays/Coins'
import BaseTen from '../skill/displays/BaseTen'
import NumberLine from '../skill/displays/NumberLine'
import Ruler from '../skill/displays/Ruler'
import { BarGraph, Pictograph } from '../skill/displays/Graphs'
import Fraction from '../skill/displays/Fraction'
import { Polygon, Solid } from '../skill/displays/Shapes'
import Area from '../skill/displays/Area'
import Compose from '../skill/displays/Compose'
import Estimate from '../skill/displays/Estimate'
import { ChoicePicture } from '../skill/SkillDisplay'
import { fmt } from '../../lib/mathgen/item.js'
import { mathSheet, paperPrompt, stackedChoices, pairedChoices, LETTERS } from '../../lib/printables/math.js'
import { factSheet, factGrid, factText } from '../../lib/printables/facts.js'
import { signOf } from '../../lib/mathFacts.js'
import { Pages } from './Page'

const sign = s => (s === '-' ? '\u2212' : s)
const Line = ({ short }) => <span className={`ps-line${short ? ' ps-short' : ''}`} />

// The picture part of a problem, drawn for paper.
function Picture({ item }) {
  const d = item.display
  if (!d) return null
  switch (d.kind) {
    case 'vertical': {
      const width = Math.max(...d.rows.map(r => String(r).length)) + 1
      return <div className="ps-vert" style={{ minWidth: `${width * 0.62}em` }}>
        {d.rows.map((r, i) => <div key={i}>{i === d.rows.length - 1 ? `${sign(d.op)} ` : ''}{r}</div>)}
        <div className="ps-vline" />
      </div>
    }
    case 'equation': return <div className="ps-big">{d.parts.map((p, i) => p === null ? <span key={i} className="ps-box" style={{ margin: '0 0.08in' }} /> : <span key={i}>{typeof p === 'number' ? fmt(p) : sign(p)} </span>)}</div>
    case 'sequence': return <div className="ps-seq">{d.terms.map((t, i) => t === null ? <Line key={i} short /> : <span key={i}>{fmt(t)}</span>)}</div>
    case 'compare': return <div className="ps-big" style={{ display: 'flex', alignItems: 'center', gap: '0.15in' }}><span>{d.left.text}</span><span className="ps-box" /><span>{d.right.text}</span></div>
    case 'text': return <div className="ps-big" style={{ fontSize: d.words || d.text.length > 14 ? '17pt' : '24pt', textAlign: 'center' }}>{d.text}</div>
    case 'order': return null
    case 'story': return <p className="ps-story">{d.text} <b>{d.question}</b></p>
    case 'groups': return <div style={{ display: 'flex', flexDirection: 'column', gap: '0.08in', alignItems: 'center' }}>
      <p className="ps-story" style={{ alignSelf: 'stretch' }}>{d.story} <b>{d.question}</b></p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.12in', justifyContent: 'center' }}>
        {d.share ? <>
          <span style={{ fontSize: '16pt', maxWidth: '3in' }}>{Array.from({ length: d.each }, () => d.emoji).join(' ')}</span>
          {Array.from({ length: d.share }, (_, i) => <span key={i} style={{ width: '0.8in', height: '0.8in', border: '2px dashed #000', borderRadius: '50%' }} />)}
        </> : Array.from({ length: d.groups }, (_, g) => <span key={g} style={{ border: '2px solid #000', borderRadius: '0.25in', padding: '0.06in 0.1in', fontSize: '15pt', maxWidth: '1.1in', lineHeight: 1.2 }}>
          {Array.from({ length: d.each }, () => d.emoji).join(' ')}
        </span>)}
      </div>
    </div>
    case 'scene': return <div className="ps-big" style={{ textAlign: 'center', fontSize: '18pt' }}>{d.text}</div>
    case 'pairs': return <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.1in', maxWidth: '3.3in', justifyContent: 'center' }}>
      {Array.from({ length: d.count }, (_, i) => <span key={i} style={{ width: '0.26in', height: '0.26in', border: '2px solid #000', borderRadius: '50%' }} />)}
    </div>
    case 'clock': return <Clock hour={d.hour} minute={d.minute} size="ps-clock" />
    case 'coins': return <Coins coins={d.coins} />
    case 'base_ten': return <BaseTen {...d} />
    case 'number_line': return <NumberLine {...d} />
    case 'ruler': return <Ruler {...d} />
    case 'bar_graph': return <BarGraph {...d} />
    case 'pictograph': return <Pictograph {...d} />
    case 'fraction': return <div className={d.also ? 'ps-also' : ''}><Fraction {...d} /></div>
    case 'polygon': return <Polygon {...d} />
    case 'solid': return <Solid solid={d.solid} />
    case 'area': return <Area shapes={d.shapes} />
    case 'compose': return <Compose {...d} />
    case 'estimate': return <Estimate {...d} />
    default: return null
  }
}

// Where the answer goes, by answer type.
function Answer({ item }) {
  const d = item.display
  if (item.answerType === 'choice') {
    const pics = item.choices.some(c => c.display)
    const long = item.choices.some(c => (c.text || '').length > 16)
    const layout = stackedChoices(item) ? (pairedChoices(item) ? ' ps-grid' : ' ps-stack') : long && item.choices.length > 2 ? ' ps-grid' : ''
    return <div className={`ps-choices${layout}`}>
      {item.choices.map((c, i) => <span key={i} className={pics ? 'ps-choice-pic' : ''}><b>{LETTERS[i]})</b>{c.display ? <ChoicePicture display={c.display} /> : null}{c.text}</span>)}
    </div>
  }
  if (item.answerType === 'order') return <div style={{ display: 'flex', flexDirection: 'column', gap: '0.1in' }}>
    <div className="ps-big" style={{ fontSize: '20pt', display: 'flex', gap: '0.3in', flexWrap: 'wrap' }}>{item.choices.map((c, i) => <span key={i}>{c.text}</span>)}</div>
    <div className="ps-ans" style={{ justifyContent: 'flex-start' }}>{item.choices.map((_, i) => <Line key={i} short />)}</div>
  </div>
  if (['vertical', 'equation', 'sequence', 'compare'].includes(d?.kind)) return null // the answer goes in the problem
  if (item.answerType === 'time') return <div className="ps-ans"><Line short /><span className="ps-big">:</span><Line short /></div>
  if (item.answerType === 'money') return <div className="ps-ans"><Line /><span>¢</span></div>
  return <div className="ps-ans"><Line />{item.unit ? <span>{item.unit}</span> : null}</div>
}

function Problem({ number, item, size }) {
  const story = ['story', 'groups'].includes(item.display?.kind)
  return <div className={`ps-cell${size.span === 2 ? ' ps-wide' : ''}`} data-testid="print-problem">
    <div className="ps-q"><span className="ps-num">{number}.</span><span>{story ? '' : paperPrompt(item)}</span></div>
    <div className="ps-pic" style={story ? { flex: 'none', justifyContent: 'flex-start' } : null}><Picture item={item} /></div>
    {story && <div className="ps-work" />}
    <Answer item={item} />
  </div>
}

export function KeyPage({ entries }) {
  return <div className="ps-key">{entries.map(e => <div key={e.number}><b>{e.number}.</b> {e.answer}</div>)}</div>
}

export function MathSheet({ entries, count, seed, title }) {
  const sheet = mathSheet(entries, count, seed)
  if (!sheet.items.length) return <p className="pc-note">Pick at least one skill.</p>
  const pages = [
    ...sheet.pages.map(rows => ({ instructions: 'Show your work. Write each answer on the line or in the box.', body: rows.map((row, r) => <div key={r} className="ps-row" style={{ height: `${row.height}in` }}>
      {row.cells.map(cell => <Problem key={cell.number} {...cell} />)}
    </div>) })),
    ...sheet.keyPages.map(key => ({ title: `Answer key: ${title || sheet.title}`, noName: true, instructions: 'For the grown-up. Fold this page back or keep it.', body: <KeyPage entries={key} /> })),
  ]
  return <Pages title={title || sheet.title} footer={`Sheet ${seed}`} pages={pages} />
}

export function FactSheet({ set, tables, count, layout, seed }) {
  const sheet = factSheet({ set, tables, count, layout, seed })
  const body = (facts, key) => sheet.mad
    ? <div className="ps-mad">{facts.map(f => <div key={f.number}><small>{f.number}.</small><b>{factText(f)}</b>{key ? <b>{f.answer}</b> : <span className="ps-line" />}</div>)}</div>
    : <div className="ps-facts">{facts.map(f => <div key={f.number} className="ps-fact"><small>{f.number}.</small>
      <div className="ps-vert" style={{ fontSize: '24pt' }}><div>{f.a}</div><div>{signOf(f.op).replace('-', '\u2212')} {f.b}</div><div className="ps-vline" style={{ height: '0.45in', textAlign: 'right' }}>{key ? f.answer : ''}</div></div>
    </div>)}</div>
  const pages = [
    ...sheet.pages.map(facts => ({ instructions: sheet.mad ? 'Start the timer. How many can you do in one minute? Then keep going.' : 'Write each answer under the line.', body: body(facts, false) })),
    ...sheet.keyPages.map(facts => ({ title: `Answer key: ${sheet.title}`, noName: true, body: sheet.mad ? body(facts, true) : <KeyPage entries={facts.map(f => ({ number: f.number, answer: `${factText(f)} ${f.answer}` }))} /> })),
  ]
  return <Pages title={sheet.title} footer={`Sheet ${seed}`} pages={pages} />
}

export function FactGridSheet({ kind, fill, seed }) {
  const grid = factGrid({ kind, fill, seed })
  const table = all => <table className="ps-grid-table">
    <thead><tr><th>{grid.sign}</th>{grid.rows[0].map((_, c) => <th key={c}>{c}</th>)}</tr></thead>
    <tbody>{grid.rows.map((row, r) => <tr key={r}><th>{r}</th>{row.map((cell, c) => <td key={c}>{all || grid.shown[r][c] ? cell.label : ''}</td>)}</tr>)}</tbody>
  </table>
  const pages = [{ instructions: fill === 'full' ? 'A chart to keep. Find the row, then the column.' : `Fill in each square: the row number ${grid.sign} the column number.`, body: table(false) }]
  if (fill !== 'full') pages.push({ title: `Answer key: ${grid.title}`, noName: true, body: table(true) })
  return <Pages title={grid.title} footer={fill === 'some' ? `Sheet ${seed}` : ''} pages={pages} />
}
