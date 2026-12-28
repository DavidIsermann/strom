import { CanvasTexture, DataTexture, SRGBColorSpace, type Texture } from 'three'

const width = 1024,
  height = 512
type Box = readonly [x: number, y: number, w: number, h: number]
const boxes = {
  number: [16, 40, 416, 254],
  destination: [16, 320, 992, 158],
  crew: [448, 40, 560, 72],
} as const satisfies Record<string, Box>

const place = ([x, y, w, h]: Box) => ({
  left: x / width,
  right: (x + w) / width,
  bottom: 1 - (y + h) / height,
  top: 1 - y / height,
})
export const sheet = {
  number: place(boxes.number),
  destination: place(boxes.destination),
  crew: place(boxes.crew),
}

/** Own lettering on one small canvas. No photograph, crest or advertisement. */
export function printSigns(): Texture {
  // One white texel leaves the vertex colours untouched in headless tests.
  if (typeof document === 'undefined') {
    const plain = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
    plain.needsUpdate = true
    return plain
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')!
  c.fillStyle = '#fff'
  c.fillRect(0, 0, width, height)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const print = ([x, y, w, h]: Box, text: string, size: number, paper: string, ink: string) => {
    c.fillStyle = paper
    c.fillRect(x - 6, y - 6, w + 12, h + 12)
    c.fillStyle = ink
    c.font = 'bold ' + size + 'px Arial,sans-serif'
    c.fillText(text, x + w / 2, y + h * 0.53, w * 0.93)
  }
  print(boxes.number, '218', 232, '#f4f0df', '#14161a')
  print(boxes.destination, '218 Pfaueninsel', 132, '#f4f0df', '#14161a')
  print(boxes.crew, 'Einmannwagen', 62, '#a5251d', '#f7f3e6')
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
