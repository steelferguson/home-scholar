import Ruling from './Ruling'
import { Pages } from './Page'
import { handwritingRows, handwritingPages, RULE, rowPitch } from '../../lib/printables/literacy.js'
import { CONTENT_HEIGHT, chunk } from '../../lib/printables/pages.js'

// list: the words to study. lcwc: look, say, cover, write, check. test: numbered
// lines for the words read aloud, then the grown-up's page with each word in
// a sentence.
export function SpellingSheet({ list, layout }) {
  const title = `Spelling, week ${list.week}: ${list.pattern}`
  let pages
  if (layout === 'lcwc') {
    pages = [{ instructions: 'Look at the word and say it. Cover it. Write it. Check it and tick the box. Write it once more.', body: <table className="ps-lcwc">
      <colgroup><col style={{ width: '1.55in' }} /><col /><col style={{ width: '0.55in' }} /><col /></colgroup>
      <thead><tr><th>Look and say</th><th>Cover and write</th><th>Check</th><th>Write again</th></tr></thead>
      <tbody>{list.words.map(w => <tr key={w.word}>
        <td className="ps-word">{w.word}</td>
        <td><Ruling half width={2.6} rule={{ ...RULE, body: 0.36, descender: 0.14, gap: 0.08 }} /></td>
        <td className="ps-check"><span className="ps-ck" /></td>
        <td><Ruling half width={2.6} rule={{ ...RULE, body: 0.36, descender: 0.14, gap: 0.08 }} /></td>
      </tr>)}</tbody>
    </table> }]
  } else if (layout === 'test') {
    pages = [
      { title: `Spelling test, week ${list.week}`, instructions: 'Listen to each word. Write it on the line.', body: <div className="ps-test">
        {list.words.map((w, i) => <div key={w.word}><span style={{ width: '0.45in' }}>{i + 1}.</span><div style={{ flex: 1 }}><Ruling half width={6.4} rule={{ ...RULE, body: 0.42, descender: 0.16, gap: 0.1 }} /></div></div>)}
      </div> },
      { title: `Spelling test, week ${list.week}: for the grown-up`, noName: true, instructions: 'Say the word, read the sentence, say the word again.', body: <ol className="ps-dictation">
        {list.words.map((w, i) => <li key={w.word}><b>{i + 1}. {w.word}</b>{w.sentence ? `: ${w.sentence}` : ''}</li>)}
      </ol> },
    ]
  } else {
    pages = [{ instructions: `This week's words follow the pattern: ${list.pattern}. Read each word out loud.`, body: <div className="ps-wordlist">
      {list.words.map((w, i) => <div key={w.word}><small>{i + 1}.</small>{w.word}</div>)}
    </div> }]
  }
  return <Pages title={title} footer={`Word Work week ${list.week}`} pages={pages} />
}

// Primary ruled paper with grey text to trace, each traced row followed by
// an empty row to copy it on. `blank` prints plain ruled paper (also for
// cursive practice copied from a chart).
export function HandwritingSheet({ source, text, words, blankPages = 1, title }) {
  const rows = source === 'blank' ? [] : handwritingRows({ source, text, words })
  const per = Math.floor((CONTENT_HEIGHT + RULE.gap) / rowPitch())
  const pages = source === 'blank'
    ? chunk(Array.from({ length: per * Math.max(1, blankPages) }, () => ({ trace: null })), per)
    : handwritingPages(rows, CONTENT_HEIGHT)
  // Fill the last page with empty rows: more room to practice.
  const last = pages[pages.length - 1]
  while (last.length < per) last.push({ trace: null })
  const instructions = source === 'blank' ? 'Tall letters touch the top line. Small letters reach the dotted line. Tails hang below the baseline.'
    : 'Trace the grey letters with your pencil, then write them again on the empty line below.'
  return <Pages title={title || 'Handwriting practice'} pages={pages.map(page => ({ instructions, body: page.map((row, i) => <Ruling key={i} trace={row.trace} half={source === 'blank'} />) }))} />
}
