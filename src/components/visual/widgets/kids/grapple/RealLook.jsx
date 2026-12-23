import { useState } from 'react'
import { WidgetBox } from '../ui'
import { photoOk, videoOk } from './logic'

// "See it for real": real photos of the position and a real coach teaching
// the move. The video is a still picture until it is tapped, so nothing from
// YouTube loads unless the reader asks for it.
export default function RealLook({ photos, video }) {
  const [playing, setPlaying] = useState(false)
  const shots = (Array.isArray(photos) ? photos : []).filter(photoOk)
  const clip = videoOk(video) ? video : null
  if (!shots.length && !clip) return <p className="rounded-2xl border-2 border-dashed border-slate-300 p-6 text-center text-lg text-slate-500">This page needs a newer version of the app. Tap Next to keep going.</p>
  return <WidgetBox>
    {shots.map((photo, i) => <figure key={i} className="w-full" data-testid="real-photo">
      <img src={photo.src} alt={photo.caption} loading="lazy" className="w-full rounded-3xl border-2 border-slate-200 bg-slate-100" />
      <figcaption className="mt-2">
        <span className="block text-xl font-bold leading-snug text-slate-800">{photo.caption}</span>
        <span className="block text-sm text-slate-500">Photo: {photo.credit}</span>
      </figcaption>
    </figure>)}
    {clip && <figure className="w-full" data-testid="real-video">
      <div className="relative w-full overflow-hidden rounded-3xl border-2 border-slate-200 bg-slate-900" style={{ aspectRatio: '16 / 9' }}>
        {playing
          ? <iframe title={clip.title} className="absolute inset-0 h-full w-full" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
            allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
            src={`https://www.youtube-nocookie.com/embed/${clip.id}?autoplay=1&rel=0&playsinline=1&modestbranding=1${clip.start ? `&start=${Math.floor(clip.start)}` : ''}`} />
          : <button type="button" onClick={() => setPlaying(true)} aria-label={`Play video: ${clip.title}`} style={{ touchAction: 'manipulation' }}
            className="absolute inset-0 h-full w-full" data-testid="real-video-play">
            <img src={`https://i.ytimg.com/vi/${clip.id}/hqdefault.jpg`} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-80" />
            <span className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-4xl text-slate-900 shadow-lg">▶</span>
          </button>}
      </div>
      <figcaption className="mt-2">
        <span className="block text-xl font-bold leading-snug text-slate-800">Watch a coach: {clip.title}</span>
        <span className="block text-sm text-slate-500">Video by {clip.by} on YouTube. Your own coach's way comes first.</span>
      </figcaption>
    </figure>}
  </WidgetBox>
}
