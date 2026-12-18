// One sheet of US Letter paper: title, a name and date line, the body and a
// footer with the sheet number (so the same sheet can be printed again).
export default function Page({ title, instructions, footer, number, total, noName = false, children }) {
  return <section className="print-page" aria-label={`${title}, page ${number} of ${total}`}>
    <header className="ps-head">
      <div className="ps-title">{title}</div>
      {!noName && <div className="ps-name">
        <span>Name <i style={{ width: '3.4in' }} /></span>
        <span>Date <i style={{ width: '1.8in' }} /></span>
      </div>}
      {instructions && <div className="ps-instr">{instructions}</div>}
    </header>
    <div className="ps-body">{children}</div>
    <footer className="ps-foot"><span>Home Scholar{footer ? ` · ${footer}` : ''}</span><span>Page {number} of {total}</span></footer>
  </section>
}

// Pages from a list of bodies: numbers them and repeats the title.
export function Pages({ title, footer, pages }) {
  const list = pages.filter(Boolean)
  return list.map((page, i) => <Page key={i} title={page.title || title} instructions={page.instructions} noName={page.noName}
    footer={footer} number={i + 1} total={list.length}>{page.body}</Page>)
}
