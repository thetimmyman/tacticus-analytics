/** What a poster needs from its host: the browser here, or a server canvas. */
export interface Surface {
  canvas: (width: number, height: number) => HTMLCanvasElement
  image: (path: string) => Promise<HTMLImageElement>
  png: (canvas: HTMLCanvasElement) => Promise<Blob>
}

export const browserSurface: Surface = {
  canvas(width, height) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    return canvas
  },
  async image(path) {
    const image = new Image()
    image.crossOrigin = 'anonymous'
    image.referrerPolicy = 'no-referrer'
    image.src = path
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight)
      throw new Error('Image unavailable')
    return image
  },
  png(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error('Image unavailable')),
        'image/png'
      )
    })
  }
}
