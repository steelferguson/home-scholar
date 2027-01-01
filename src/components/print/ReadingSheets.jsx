import { Pages } from './Page'
import { paperQuestions, questionPages, passagePages } from '../../lib/printables/literacy.js'
import { CONTENT_HEIGHT } from '../../lib/printables/pages.js'
import { SCHOOL_DAYS } from '../../lib/printables/plan.js'
import { weekDays, shortDate } from '../../lib/report.js'

const Lines = ({ n }) => <div className="ps-lines">{Array.from({ length: n }, (_, i) => <i key={i} />)}</div>

// A week of real-book reading, one row a day (Monday to Sunday).
export function ReadingLogSheet({ start }) {
  const days = weekDays(start)
  return <Pages title={`My reading log: week of ${shortDate(days[0])}`} pages={[{
    instructions: 'Each day you read, write the book, how long you read, and color the stars. A grown-up initials it.',
    body: <table className="ps-table ps-log">
      <colgroup><col style={{ width: '0.95in' }} /><col /><col style={{ width: '1in' }} /><col style={{ width: '1.35in' }} /><col style={{ width: '0.8in' }} /></colgroup>
      <thead><tr><th>Day</th><th>Book title</th><th>Minutes</th><th>How I liked it</th><th>Grown-up</th></tr></thead>
      <tbody>{days.map((day, i) => <tr key={day}>
        <td><b>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]}</b><br />{shortDate(day)}</td><td /><td />
        <td style={{ fontSize: '20pt', letterSpacing: '2px', verticalAlign: 'middle' }}>☆☆☆</td><td />
      </tr>)}</tbody>
    </table>,
  }]} />
}

export function BookReportSheet() {
  const field = (label, width) => <div className="ps-field"><span>{label}</span><i style={width ? { flex: 'none', width } : null} /></div>
  return <Pages title="My book report" pages={[{
    body: <div className="ps-report">
      {field('Title')}
      <div style={{ display: 'flex', gap: '0.3in' }}>{field('Author', '3.2in')}{field('Pages', '1in')}</div>
      <div className="ps-boxed"><b>Characters: who is in the story?</b><Lines n={2} /></div>
      <div className="ps-boxed"><b>Setting: where and when?</b><Lines n={1} /></div>
      <div className="ps-bme">
        {['Beginning', 'Middle', 'End'].map(part => <div key={part} className="ps-boxed"><b>{part}</b><Lines n={4} /></div>)}
      </div>
      <div className="ps-boxed ps-draw"><b>My favorite part (write or draw it)</b></div>
      <div className="ps-field"><span>I give this book</span><span style={{ fontSize: '22pt', letterSpacing: '3px', fontWeight: 400 }}>☆☆☆☆☆</span></div>
    </div>,
  }]} />
}

// A reading-2 passage for an off-screen day: the passage, its glossary, the
// questions with room to answer, then the key.
export function PassageSheet({ content, number }) {
  const questions = paperQuestions(content)
  const poem = content.genre === 'poem'
  const glossary = Object.entries(content.glossary || {})
  const questionBlock = q => <div key={q.n} className="ps-question">
    <p>{q.n}. {q.prompt}</p>
    {q.kind === 'choice' && <div className={q.inline ? 'ps-choices' : 'ps-qchoices'} style={q.inline ? { paddingLeft: '0.25in', gap: '0.5in' } : null}>{q.choices.map((c, i) => <span key={i}><b>{'abcdef'[i]})</b> {c}</span>)}</div>}
    {q.kind === 'sequence' && q.items.map((item, i) => <div key={i} className="ps-seqitem"><span className="ps-box" />{item}</div>)}
    {q.kind === 'write' && <Lines n={3} />}
  </div>
  // The passage (one page, or two for a long one), then the questions on their own page(s).
  const glossaryText = glossary.map(([w, d]) => `${w}: ${d}`).join('. ')
  const parts = passagePages(content.passage || [], CONTENT_HEIGHT, glossaryText)
  const pages = [
    ...parts.map((list, i) => ({ title: i ? `${content.title} (continued)` : content.title, body: <div className={`ps-passage${poem ? ' ps-poem' : ''}`}>
      {list.map(p => <p key={p.id}>{p.text}</p>)}
      {i === parts.length - 1 && glossary.length > 0 && <div className="ps-glossary"><b>Words to know: </b>{glossaryText}.</div>}
    </div> })),
    ...questionPages(questions, CONTENT_HEIGHT).map(list => ({ title: `${content.title}: questions`, body: list.map(questionBlock) })),
  ]
  pages.push({ title: `Answer key: ${content.title}`, noName: true, body: <div className="ps-dictation">{questions.map(q => <div key={q.n}><b>{q.n}.</b> {q.answer}</div>)}</div> })
  return <Pages title={content.title} footer={`Reading passage ${number}`} pages={pages} />
}

export function PlanSheet({ name, rows, sample = false }) {
  const title = sample ? 'Sample week · Second grade' : `${name}'s school week`
  return <Pages title={title} pages={[{
    noName: sample,
    instructions: sample ? 'Example activities for planning a school week.' : 'Tick each box when it is done.',
    body: <table className="ps-table ps-plan">
      <thead><tr><th>Step</th>{SCHOOL_DAYS.map(d => <th key={d}>{d}</th>)}</tr></thead>
      <tbody>{rows.map((row, r) => <tr key={r}><th>{row.label}{row.offline ? ' (off screen)' : ''}</th>
        {row.cells.map((cell, c) => <td key={c}>{cell ? <><span className="ps-ck" />{cell}</> : ''}</td>)}
      </tr>)}</tbody>
    </table>,
  }]} />
}
