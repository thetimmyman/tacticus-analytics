import type { Surface } from './surface'

// Only process an opaque crest with a black surround. Starting at the perimeter
// keeps enclosed black details such as lettering and shadows intact.
export function clearBlackMargin({
  data,
  width,
  height
}: Pick<ImageData, 'data' | 'width' | 'height'>) {
  if (width < 4 || height < 4) return
  const count = width * height
  const level = (i: number) =>
    Math.max(data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!)
  const corners = [0, width - 1, count - width, count - 1]
  if (corners.some((i) => level(i) > 10)) return

  let bright = 0
  let border = 0
  for (let i = 0; i < count; i++) {
    if (data[i * 4 + 3] !== 255) return
    if (level(i) >= 60) bright++
    const x = i % width
    if (i < width || i >= count - width || x === 0 || x === width - 1) {
      if (level(i) <= 22) border++
    }
  }
  if (!bright || border < (2 * width + 2 * height - 4) * 0.8) return

  // Work from the outside in. Stop at the first solid artwork on each
  // scanline so a narrow break in an outline cannot clear the entire interior.
  function peel(start: number, step: number, size: number) {
    for (let n = 0, i = start; n < size; n++, i += step) {
      const value = level(i)
      if (value >= 58) break
      data[i * 4 + 3] = Math.max(0, ((value - 18) * 255) / 40)
    }
  }
  for (let x = 0; x < width; x++) {
    peel(x, width, height)
    peel(count - width + x, -width, height)
  }
  for (let y = 0; y < height; y++) {
    peel(y * width, 1, width)
    peel((y + 1) * width - 1, -1, width)
  }

  // Fit the visible mark, including wide logos with generous outer padding.
  let left = width,
    top = height,
    right = 0,
    bottom = 0
  for (let i = 0; i < count; i++) {
    if (!data[i * 4 + 3]) continue
    const x = i % width
    const y = Math.floor(i / width)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = y
  }
  return { left, top, width: right - left + 1, height: bottom - top + 1 }
}

// Keep the saved file untouched and the work bounded even for large uploads.
export function trimCrest(image: HTMLImageElement, create: Surface['canvas']) {
  const scale = Math.min(1, 384 / Math.max(image.width, image.height))
  const canvas = create(
    Math.max(1, Math.round(image.width * scale)),
    Math.max(1, Math.round(image.height * scale))
  )
  const context = canvas.getContext('2d')
  if (!context) return image
  try {
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    const bounds = clearBlackMargin(pixels)
    if (!bounds) return image
    canvas.width = bounds.width
    canvas.height = bounds.height
    context.putImageData(pixels, -bounds.left, -bounds.top)
    return canvas
  } catch {
    // Some browsers restrict pixel reads. The original can still be drawn.
    return image
  }
}

export function drawCrest(
  context: CanvasRenderingContext2D,
  mark: HTMLImageElement | HTMLCanvasElement,
  width: number,
  height: number
) {
  const fit = Math.min(width / mark.width, height / mark.height)
  const w = mark.width * fit,
    h = mark.height * fit
  context.drawImage(mark, -w / 2, -h / 2, w, h)
}
