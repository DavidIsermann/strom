import { CanvasTexture, DataTexture, SRGBColorSpace, type BufferGeometry } from 'three'
import { label } from '../landwege/surfaces'

const width = 512,
  height = 512
// Pixel rectangles on one locally drawn sheet. The proportions of every tile
// match its panel, so the lettering is never stretched.
const tiles = {
  halt: [4, 4, 248, 238],
  Havelchaussee: [4, 250, 344, 92],
  Lindwerder: [4, 346, 344, 92],
  Pfaueninsel: [260, 4, 248, 66],
  'Messe Nord': [260, 76, 248, 66],
  notice: [360, 250, 148, 210],
} as const
export type Tile = keyof typeof tiles
const keys = Object.keys(tiles) as Tile[]
export const ink = (tile: Tile) => label(keys.indexOf(tile))

/** Panels are single quads with the lower left corner first. */
export function setUV(geometry: BufferGeometry) {
  const finish = geometry.getAttribute('finish'),
    uv = geometry.getAttribute('uv')
  for (let i = 0; i < finish.count; i++) {
    const tile = keys[finish.getX(i) - 16]
    if (!tile) continue
    const [x, y, w, h] = tiles[tile]
    for (const [k, u, v] of [
      [0, 0, 0],
      [1, 1, 0],
      [2, 1, 1],
      [3, 0, 1],
    ])
      uv.setXY(i + k, (x + u * w) / width, 1 - (y + (1 - v) * h) / height)
    i += 3
  }
}

type Pen = CanvasRenderingContext2D
const paper = '#eeeee6',
  black = '#23282a',
  green = '#08633f'

function halt(c: Pen, x: number, y: number, w: number, h: number) {
  const u = x + w / 2,
    v = y + h / 2
  for (const [r, colour] of [
    [88, green],
    [77, '#f2c81d'],
    [66, green],
    [57, '#f2c81d'],
  ] as const) {
    c.fillStyle = colour
    c.beginPath()
    c.arc(u, v, r, 0, Math.PI * 2)
    c.fill()
  }
  c.fillStyle = green
  for (const side of [-1, 1]) c.fillRect(u + side * 22 - 8, v - 36, 16, 72)
  c.fillRect(u - 22, v - 8, 44, 16)
}

function notice(c: Pen, x: number, y: number, w: number) {
  c.fillStyle = '#d8ddd9'
  c.fillRect(x, y, w, 26)
  c.fillStyle = '#727a79'
  for (let row = 0; row < 17; row++)
    for (let col = 0; col < 6; col++)
      if ((row * 7 + col * 5) % 11 > 1) c.fillRect(x + 10 + col * 22, y + 36 + row * 10, 14, 3)
}

export function atlas() {
  if (typeof document === 'undefined') return new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  const sheet = document.createElement('canvas')
  sheet.width = width
  sheet.height = height
  const c = sheet.getContext('2d')!
  c.fillStyle = paper
  c.fillRect(0, 0, width, height)
  c.textBaseline = 'middle'
  for (const key of keys) {
    const [x, y, w, h] = tiles[key]
    if (key === 'halt') halt(c, x, y, w, h)
    else if (key === 'notice') notice(c, x, y, w)
    else {
      const stop = key === 'Havelchaussee' || key === 'Lindwerder'
      c.fillStyle = black
      c.font = (stop ? '40px' : 'bold 29px') + ' Arial, sans-serif'
      if (stop) c.fillText(key, x + 18, y + h / 2, w - 36)
      else {
        c.fillText('218', x + 13, y + h / 2)
        c.font = '27px Arial, sans-serif'
        c.fillText(key, x + 76, y + h / 2, w - 88)
      }
    }
  }
  const map = new CanvasTexture(sheet)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  return map
}
