import * as T from 'three'
import type { UV } from './model'

// A single, locally typeset sign atlas, including poster art and LED fronts.
// No fonts, photos, timetables or operator artwork are fetched at ride time.
const size = 1536,
  columns = 4,
  cellWidth = 384,
  cellHeight = 96
const black = '#182322',
  ivory = '#f9f8eb',
  green = '#006345',
  yellow = '#ffda17'

function sign(ctx: CanvasRenderingContext2D, key: string, width: number) {
  function text(label: string, x: number, y: number, h: number, maxWidth: number, color: string) {
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold ' + h + 'px Arial, sans-serif'
    ctx.fillText(label, x, y, maxWidth)
  }
  function rect(x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  function circle(x: number, y: number, r: number, color: string) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  function stroke(color: string, weight: number, points: number[][]) {
    ctx.strokeStyle = color
    ctx.lineWidth = weight
    ctx.beginPath()
    for (const [x, y] of points) ctx.lineTo(x, y)
    ctx.stroke()
  }
  if (key === 'S7') {
    rect(0, 0, width, 88, '#142d4b')
    circle(44, 44, 35, '#008947')
    text('S', 44, 49, 66, 54, ivory)
    text('Grunewald', 192, 47, 51, 208, ivory)
    rect(307, 21, 58, 46, '#633777')
    text('S7', 336, 47, 36, 51, ivory)
  } else if (key === '349') {
    rect(0, 0, width, 88, yellow)
    circle(41, 44, 33, green)
    circle(41, 44, 28, yellow)
    text('H', 41, 48, 53, 40, green)
    text('349', 144, 48, 68, 109, black)
    text('Schmetterlingsplatz', 286, 46, 34, 152, black)
  } else if (key === 'Zebra') {
    rect(0, 0, 88, 88, ivory)
    rect(3, 3, 82, 82, '#164c8a')
    ctx.beginPath()
    ctx.moveTo(44, 8)
    ctx.lineTo(81, 76)
    ctx.lineTo(7, 76)
    ctx.fillStyle = ivory
    ctx.fill()
    for (let i = 0; i < 5; i++) rect(18 + i * 11, 66, 7, 5, black)
    circle(40, 31, 5, black)
    stroke(black, 5, [
      [43, 37],
      [44, 50],
      [34, 63],
    ])
    stroke(black, 4, [
      [32, 47],
      [42, 38],
      [54, 46],
    ])
    stroke(black, 5, [
      [44, 49],
      [56, 63],
    ])
  } else if (key === 'open' || key === 'closed') {
    rect(0, 0, 88, 88, '#141a1a')
    if (key === 'open') {
      stroke('#52ed88', 8, [
        [44, 13],
        [44, 69],
      ])
      stroke('#52ed88', 8, [
        [17, 42],
        [44, 71],
        [71, 42],
      ])
    } else {
      stroke('#ff4535', 9, [
        [17, 17],
        [71, 71],
      ])
      stroke('#ff4535', 9, [
        [17, 71],
        [71, 17],
      ])
    }
  } else if (key === '30' || key === 'H') {
    circle(44, 44, 43, key === 'H' ? green : '#c9271a')
    circle(44, 44, key === 'H' ? 36 : 33, key === 'H' ? yellow : ivory)
    text(key, 44, 48, key === 'H' ? 66 : 45, 55, key === 'H' ? green : black)
  } else if (key === 'P') {
    rect(0, 0, 88, 88, ivory)
    rect(4, 4, 80, 80, '#194d8b')
    text('P', 44, 49, 78, 56, ivory)
  } else if (key === 'Programm') {
    rect(0, 0, 88, 88, '#1b3853')
    circle(54, 37, 29, '#dc553e')
    circle(42, 45, 21, '#efad35')
    rect(5, 53, 78, 4, ivory)
    text('WEST', 44, 16, 24, 76, ivory)
    text('FEST', 44, 72, 28, 76, ivory)
  } else if (key === 'Ziel') {
    // Departing side of the ring line, white diodes on black.
    rect(0, 0, width, 88, '#0b0e0f')
    text('349', 62, 48, 72, 112, '#f3f7f4')
    text('S Heerstr.', 246, 30, 47, 240, '#f3f7f4')
    text('via U Neu-Westend', 246, 69, 28, 240, '#d6ddda')
    for (let i = 3; i < 88; i += 5) rect(0, i, width, 1, '#22292a')
  } else if (key === 'Linie') {
    rect(0, 0, 88, 88, '#0b0e0f')
    text('349', 44, 48, 50, 80, '#f3f7f4')
    for (let i = 3; i < 88; i += 5) rect(0, i, 88, 1, '#22292a')
  } else {
    const stop = key.startsWith('H ')
    const label = stop ? key.slice(2) : key
    rect(0, 0, width, 88, black)
    rect(3, 3, width - 6, 82, stop ? yellow : ivory)
    const station = stop && label.startsWith('S ')
    if (station) {
      circle(46, 44, 32, '#008947')
      text('S', 46, 48, 62, 49, ivory)
    }
    text(station ? label.slice(2) : label, station ? 226 : 188, 49, 63, station ? 274 : 354, black)
  }
}

export function atlas() {
  const labels = new Map<string, UV>()
  const canvas = typeof document === 'undefined' ? undefined : document.createElement('canvas')
  if (canvas) canvas.width = canvas.height = size
  const context = canvas?.getContext('2d')
  const map = canvas ? new T.CanvasTexture(canvas) : new T.Texture()
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const material = new T.MeshBasicMaterial({ map, alphaTest: 0.46 })
  function label(key: string) {
    const previous = labels.get(key)
    if (previous) return previous
    const width = ['H', 'P', '30', 'Linie', 'Programm', 'open', 'closed', 'Zebra'].includes(key)
      ? 88
      : 376
    const x = (labels.size % columns) * cellWidth + 4,
      y = Math.floor(labels.size / columns) * cellHeight + 4
    if (context) {
      context.save()
      context.translate(x, y)
      sign(context, key, width)
      context.restore()
    }
    const uv: UV = [x / size, 1 - (y + 88) / size, (x + width) / size, 1 - y / size]
    labels.set(key, uv)
    return uv
  }
  return { material, label }
}
