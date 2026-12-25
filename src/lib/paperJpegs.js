import { fitWithin, MAX_EDGE, THUMB_EDGE, QUALITIES, TARGET_BYTES } from './paperPhotos.js'

// A decoded picture -> { full, thumb, width, height }: two JPEGs as
// ArrayBuffers. Drawing it again leaves out everything else in the file (place,
// time, camera). `makeCanvas(width, height)` gives { canvas, encode(quality) },
// so the worker and the page share this.
export async function drawJpegs(source, width, height, makeCanvas) {
  const draw = (from, size) => {
    const { canvas, encode } = makeCanvas(size.width, size.height)
    const context = canvas.getContext('2d')
    context.fillStyle = '#ffffff' // a see-through picture gets white paper, not black
    context.fillRect(0, 0, size.width, size.height)
    context.imageSmoothingQuality = 'high'
    context.drawImage(from, 0, 0, size.width, size.height)
    return { canvas, encode }
  }
  const jpeg = async (encode, quality) => {
    const blob = await encode(quality)
    if (blob?.type !== 'image/jpeg') throw new Error('no JPEG')
    return blob
  }
  const size = fitWithin(width, height, MAX_EDGE)
  const big = draw(source, size)
  let blob = null
  for (const quality of QUALITIES) {
    blob = await jpeg(big.encode, quality)
    if (blob.size <= TARGET_BYTES) break
  }
  const small = draw(big.canvas, fitWithin(width, height, THUMB_EDGE))
  const thumb = await jpeg(small.encode, 0.75)
  return { full: await blob.arrayBuffer(), thumb: await thumb.arrayBuffer(), ...size }
}
