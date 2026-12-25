import { useEffect, useRef, useState } from 'react'

// One page of the guitar course (the static site in public/guitar), shown in a
// frame that grows to fit it, so the lesson scrolls as one page.
export default function GuitarPage({ page }) {
  const frame = useRef(null)
  const [doc, setDoc] = useState(null)
  const [height, setHeight] = useState(600)

  useEffect(() => {
    if (!doc) return
    const win = doc.defaultView
    const watch = new win.ResizeObserver(() => setHeight(doc.body.offsetHeight))
    watch.observe(doc.body)
    // A link inside (a song, the library) swaps the page: start it at its top.
    const toTop = () => frame.current?.scrollIntoView({ block: 'start' })
    win.addEventListener('hashchange', toTop)
    return () => {
      watch.disconnect()
      win.removeEventListener('hashchange', toTop)
    }
  }, [doc])

  return (
    <iframe
      ref={frame}
      title="Guitar course"
      src={`/guitar/index.html?embed=1#${page}`}
      onLoad={e => setDoc(e.target.contentDocument)}
      style={{ height }}
      className="w-full border-0"
    />
  )
}
