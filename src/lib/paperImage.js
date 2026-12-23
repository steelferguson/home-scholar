// A photo from the camera or the photo library -> a small upright JPEG and a
// thumbnail, ready for src/lib/photoOutbox.js. In a worker where the browser
// can, else on the page.
import { fileProblem, NOT_A_PICTURE, TOO_BIG, MAX_BYTES } from './paperPhotos.js'
import { drawJpegs } from './paperJpegs.js'

const WORKER_WAIT = 20000

function inWorker(file) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./paperImage.worker.js', import.meta.url), { type: 'module' })
    const done = (settle, value) => { clearTimeout(timer); worker.terminate(); settle(value) }
    const timer = setTimeout(() => done(reject, new Error('slow')), WORKER_WAIT)
    worker.onmessage = ({ data }) => (data.photo ? done(resolve, data.photo) : done(reject, new Error(data.error)))
    worker.onerror = () => done(reject, new Error('no worker'))
    worker.postMessage(file)
  })
}

// An <img> stands a sideways photo upright by itself, and opens kinds that
// createImageBitmap may not (HEIC on an older iPad).
async function onPage(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return await drawJpegs(img, img.naturalWidth, img.naturalHeight, (width, height) => {
      const canvas = Object.assign(document.createElement('canvas'), { width, height })
      return { canvas, encode: quality => new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality)) }
    })
  } finally { URL.revokeObjectURL(url) }
}

// { id, full, thumb, width, height }. Throws an Error whose message can be
// shown to a child.
export async function preparePhoto(file) {
  const problem = fileProblem(file)
  if (problem) throw new Error(problem)
  let photo
  try { photo = typeof Worker === 'function' && typeof OffscreenCanvas === 'function' ? await inWorker(file) : await onPage(file) }
  catch { try { photo = await onPage(file) } catch { throw new Error(NOT_A_PICTURE) } }
  if (photo.full.byteLength > MAX_BYTES) throw new Error(TOO_BIG)
  return { id: crypto.randomUUID(), ...photo }
}
