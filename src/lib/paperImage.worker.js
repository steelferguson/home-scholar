// Makes a photo small off the main thread (src/lib/paperImage.js), so a 12
// megapixel picture never freezes the screen.
import { drawJpegs } from './paperJpegs.js'

self.onmessage = async ({ data: file }) => {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const photo = await drawJpegs(bitmap, bitmap.width, bitmap.height, (width, height) => {
      const canvas = new OffscreenCanvas(width, height)
      return { canvas, encode: quality => canvas.convertToBlob({ type: 'image/jpeg', quality }) }
    })
    bitmap.close()
    self.postMessage({ photo }, [photo.full, photo.thumb])
  } catch (error) { self.postMessage({ error: error.message || 'failed' }) }
}
