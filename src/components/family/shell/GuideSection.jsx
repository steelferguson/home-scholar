import { useEffect } from 'react'
import ReactMarkdown from 'react-markdown'
import { Link } from 'react-router-dom'
import source from '../../../../docs/PARENT_GUIDE.md?raw'
import { parseGuide } from './guide'
import HelpLinks from './HelpLinks'
import { sectionPath } from './sections'

const guide = parseGuide(source)

const FIRST_WEEK = [
  ['Do the Getting Started Check-up together.', 'It is on the first plan until it is done, and nothing else waits for it. Sit close, but let your child answer alone. You can stop after any part and come back, the same day or the next.'],
  ['Apply the starting points.', 'When the check-up is finished, open its results and apply them, so lessons start in the right place.', 'checkups', 'Open Check-ups'],
  ['Sit with your child on day one.', 'Show how a step opens, how it gets ticked, and where the off-screen cards are.'],
  ['Review the writing.', 'Tuesday and Thursday are writing days. Read each piece, leave a sticker or a note, and rate it if you like.', 'review', 'Open Review'],
  ['Read the summary on Friday.', 'See how the week went and pick one thing to help with next week.', 'week', 'Open This week'],
]

const inline = { p: ({ children }) => <>{children}</> }
function Blocks({ blocks }) {
  return blocks.map((block, i) => block.kind === 'markdown' ? <ReactMarkdown key={i}>{block.markdown}</ReactMarkdown>
    : <div key={i} className="pd-tablewrap"><table>
      <thead><tr>{block.head.map((cell, c) => <th key={c} scope="col"><ReactMarkdown components={inline}>{cell}</ReactMarkdown></th>)}</tr></thead>
      <tbody>{block.rows.map((row, r) => <tr key={r}>{row.map((cell, c) => <td key={c}><ReactMarkdown components={inline}>{cell}</ReactMarkdown></td>)}</tr>)}</tbody>
    </table></div>)
}

export default function GuideSection() {
  // A deep link (/parent/guide#the-reports) opens before this section loads.
  useEffect(() => { const id = window.location.hash.slice(1); if (id) document.getElementById(id)?.scrollIntoView() }, [])
  return <div className="pd-guide">
    <section className="pd-card pd-firstweek" aria-labelledby="first-week">
      <h2 id="first-week">First week</h2>
      <ol>{FIRST_WEEK.map(([title, text, section, label]) => <li key={title}><strong>{title}</strong> {text}{section && <> <Link className="pd-link" to={sectionPath(section)}>{label}</Link></>}</li>)}</ol>
    </section>
    <nav className="pd-card pd-toc" aria-labelledby="guide-toc">
      <h2 id="guide-toc">In this guide</h2>
      <ul>{guide.sections.map(section => <li key={section.id}><a href={`#${section.id}`}>{section.title}</a></li>)}</ul>
    </nav>
    <div className="pd-prose"><Blocks blocks={guide.intro} /></div>
    {guide.sections.map(section => <section key={section.id} className="pd-prose" aria-labelledby={section.id}>
      <h2 id={section.id}>{section.title}</h2><Blocks blocks={section.blocks} />
    </section>)}
    <HelpLinks />
  </div>
}
