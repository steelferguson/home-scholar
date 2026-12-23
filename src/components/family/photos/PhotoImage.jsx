import { useEffect, useState } from 'react'
import { cachedLink, forgetLink, photoLink, thumbPath } from '../../../lib/paperPhotos'
import './photos.css'

// Width over height of each picture seen so far, as stored (a thumbnail has
// the same shape), so a turned picture has its place before it loads again.
const shapes = new Map()

// One stored picture, turned upright, through a short-lived link.
//   photo      { path, turn }
//   thumb      the small copy
//   maxHeight  a CSS length; the picture is otherwise as wide as its place
//   tight      always maxHeight tall, for a row of thumbnails
export default function PhotoImage({ client, photo, thumb = false, alt, maxHeight = '100vh', zoom = 1, tight = false }) {
  const path = thumb ? thumbPath(photo.path) : photo.path
  // On paper nothing can load any more: a small copy already here will do.
  const [link, setLink] = useState(() => ({ path, url: cachedLink(path) || cachedLink(thumbPath(photo.path)), tries: 0 }))
  const [shape, setShape] = useState(() => shapes.get(photo.path) || null)
  const current = link.path === path ? link : { path, url: cachedLink(path), tries: 0 }
  const { tries } = current
  useEffect(() => {
    let live = true
    photoLink(client, path).then(url => { if (live) setLink({ path, url, tries, failed: !url }) })
    return () => { live = false }
  }, [client, path, tries])

  // A link that ran out while the page stood open is signed again, once.
  const broken = () => { forgetLink(path); setLink(tries ? { path, url: null, tries, failed: true } : { path, url: null, tries: 1 }) }
  const loaded = event => {
    const value = event.target.naturalWidth / event.target.naturalHeight
    shapes.set(photo.path, value); setShape(value)
  }
  const sideways = photo.turn === 90 || photo.turn === 270
  const ratio = shape && (sideways ? 1 / shape : shape)
  const tall = `calc(${maxHeight} * ${(ratio || 0.75) * zoom})`
  if (current.failed) return <span className="ph-missing" role="img" aria-label={`${alt}: could not be loaded`}>This picture would not load. Check the connection and open the page again.</span>
  return <span className={`ph-frame${ratio ? '' : ' is-loading'}`} style={{ width: tight ? tall : ratio ? `min(${zoom * 100}%, ${tall})` : undefined, aspectRatio: ratio || 0.75 }}>
    {current.url && <img src={current.url} alt={alt} onLoad={loaded} onError={broken}
      style={{ width: sideways && ratio ? `${100 / ratio}%` : '100%', transform: `translate(-50%, -50%) rotate(${photo.turn}deg)` }} />}
  </span>
}
