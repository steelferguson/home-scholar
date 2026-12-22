import { useMemo, useState } from 'react'
import { useLoad } from '../report/reportApi'
import { lessonKey, hasSamples } from '../../../lib/lessonKey'
import HoleGrid from '../../cog/HoleGrid'
import { loadLesson } from './progressApi'
import { Skeleton, Problem } from './parts'

// The parent view of one lesson: the content and its answers, drawn from the
// blocks in lib/lessonKey.js.
export default function LessonKeyView({ lesson, name, onPreview }) {
  const load = useLoad(() => loadLesson(lesson.url), lesson.url || lesson.id)
  const [seed, setSeed] = useState(1)
  const key = useMemo(() => (load.data ? lessonKey(load.data, { seed }) : null), [load.data, seed])
  if (load.status === 'loading') return <div className="pg-detail"><Skeleton label="Loading the lesson…" /></div>
  if (load.status === 'error') return <div className="pg-detail"><Problem message={load.error} onRetry={load.reload} /></div>
  return <div className="pg-detail" data-testid="lesson-key" data-type={key.type}>
    <p>{key.about} <span className="pg-muted">About {key.minutes} minutes.</span></p>
    <div className="pg-actions">
      <button type="button" className="pg-btn is-primary" onClick={onPreview}>Try it like {name} sees it</button>
      {hasSamples(key.type) && <button type="button" className="pg-btn" onClick={() => setSeed(s => s + 1)}>Show other samples</button>}
    </div>
    {key.blocks.map((block, i) => <Block key={i} block={block} />)}
  </div>
}

function Block({ block }) {
  return <section className="pg-block" data-block={block.type}>
    <h5>{block.heading}</h5>
    {block.note && <p className="pg-muted">{block.note}</p>}
    {block.type === 'text' && (block.numbered
      ? <ol className="pg-passage">{block.text.map((p, i) => <li key={i}>{p}</li>)}</ol>
      : block.text.map((p, i) => <p key={i} className="pg-lines">{p}</p>))}
    {block.type === 'list' && (block.inline ? <p className="pg-words">{block.items.map(w => <span key={w}>{w}</span>)}</p>
      : block.ordered ? <ol className="pg-bullets">{block.items.map((x, i) => <li key={i}>{x}</li>)}</ol>
        : <ul className="pg-bullets">{block.items.map((x, i) => <li key={i}>{x}</li>)}</ul>)}
    {block.type === 'defs' && <dl className="pg-defs">{block.items.map((d, i) => <div key={i}><dt>{d.term}</dt><dd>{d.text}</dd></div>)}</dl>}
    {block.type === 'qa' && <ol className="pg-qa">{block.items.map((item, i) => <li key={i}><p className="pg-q">{item.q}</p><Answer item={item} /></li>)}</ol>}
    {block.type === 'outline' && <ol className="pg-qa">{block.items.map((item, i) => <li key={i} data-kind={item.kind}>
      <p className="pg-q"><span className="pg-kind">{item.kind}</span> {item.title}</p>
      {item.text && <p className="pg-lines">{item.text}</p>}
      <Answer item={item} />
    </li>)}</ol>}
  </section>
}

function Answer({ item }) {
  return <>
    {item.context && <p className="pg-context pg-lines">{item.context}</p>}
    {item.choices?.length > 0 && <p className="pg-muted">Choices: {item.choices.join(' / ')}</p>}
    {item.paper && <div className="pg-paper">
      <figure><HoleGrid grid={item.paper.grid} folds={item.paper.folds} holes={item.paper.punches} /><figcaption>Folded and punched</figcaption></figure>
      <figure><HoleGrid grid={item.paper.grid} holes={item.paper.holes} /><figcaption>Opened: the answer</figcaption></figure>
    </div>}
    {item.a && <p className="pg-a pg-lines">{item.a}</p>}
    {item.proof && <p className="pg-proof pg-lines"><b>Proof:</b> {item.proof}</p>}
    {item.why && <p className="pg-muted pg-lines">{item.why}</p>}
    {item.hint && <p className="pg-muted">Hint in the lesson: {item.hint}</p>}
  </>
}
