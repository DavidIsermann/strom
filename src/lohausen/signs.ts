import { CanvasTexture, DataTexture, SRGBColorSpace, type BufferGeometry } from 'three'
import { type Builder } from '../kaiserswerth/fabric'
import { label } from '../landwege/surfaces'

// One enamel sheet for the river, street names and junction 47. The back of
// each plate is a separate, unlettered sheet facing away from the river.
const legends = [
  '751',
  '8',
  '7',
  '6',
  '×',
  '4',
  '3',
  '2',
  '1',
  '750',
  '47',
  '↑',
  'Duisburg    21|Kaiserswerth    4,0',
  'Stadtmitte    8,3|Messe Nord    3,5',
  'Meerbusch|Büderich    5,0',
  'Wittlaer    6,7|Kaiserswerth    4,1',
  'Lohauser Deich',
  'Lotzweg',
  'Elbinger Weg',
  'Bergerhof',
]
const size = 128
const columns = 4
const height = size * Math.ceil(legends.length / columns)

export function enamel() {
  if (typeof document === 'undefined') return new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  const sheet = document.createElement('canvas')
  sheet.width = columns * size
  sheet.height = height
  const c = sheet.getContext('2d')!
  const red = '#b41c2b',
    white = '#faf9ec'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  legends.forEach((text, i) => {
    c.save()
    c.translate((i % columns) * size, Math.floor(i / columns) * size)
    const kilometre = i === 0 || i === 9,
      street = i >= 16
    c.fillStyle = i === 10 ? red : street ? (i === 19 ? '#204d3c' : '#194377') : white
    c.fillRect(0, 0, size, size)
    c.strokeStyle = c.fillStyle = i < 10 ? '#231f1c' : street || i === 10 ? white : red
    if (i >= 10 || kilometre) {
      c.lineWidth = 3
      c.strokeRect(7, 7, 114, 114)
    }
    if (i === 4) {
      c.lineWidth = 15
      c.beginPath()
      c.moveTo(15, 15)
      c.lineTo(113, 113)
      c.moveTo(113, 15)
      c.lineTo(15, 113)
      c.stroke()
    } else if (text.includes('|')) {
      c.font = 'bold 43px Arial,sans-serif'
      const [top, bottom] = text.split('|')
      c.fillText(top, 64, 43, 103)
      c.fillText(bottom, 64, 91, 103)
    } else {
      c.font = 'bold ' + (kilometre || i >= 12 ? 76 : i === 10 ? 90 : 116) + 'px Arial,sans-serif'
      c.fillText(text, 64, 69, i >= 12 ? 102 : 106)
    }
    c.restore()
  })
  const map = new CanvasTexture(sheet)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}

export function print(geometry: BufferGeometry) {
  const uv = geometry.getAttribute('uv'),
    paint = geometry.getAttribute('finish')
  for (let i = 0; i < paint.count; i++) {
    // The shared Landwege marker uses slot 21 for the straight arrow.
    const slot = paint.getX(i) - 16
    const id = slot === 21 ? 11 : slot
    if (id < 0) continue
    for (const [j, x, y] of [
      [0, 3, 125],
      [1, 125, 125],
      [2, 125, 3],
      [3, 3, 3],
    ]) {
      uv.setXY(
        i + j,
        ((id % columns) * size + x) / (columns * size),
        1 - (Math.floor(id / columns) * size + y) / height,
      )
    }
    i += 3
  }
}
const zinc = 0x9ca5a3
export function junction(m: Builder, north: boolean) {
  m.round(0, 0, -0.42, 3.32, 0.052, 0.044, zinc, 8)
  m.round(0, 0, 3.32, 3.36, 0.052, 0.049, 0x444a48, 8)
  for (const side of [0, Math.PI])
    m.at(0, 0, 0, side, () => {
      m.box(0, 2.944, 0.066, 0.358, 0.358, 0.033, 0x912033)
      m.panel(0, 2.95, 0.084, 0.35, 0.35, label(10))
    })
  // Each finger has two readable faces and a folded red chevron.
  for (const [i, angle, id] of [
    [0, 0, north ? 12 : 15],
    [1, Math.PI, 13],
    [2, 1.96, 14],
  ]) {
    if (!north && i === 2) continue
    const y = 2.61 - i * 0.345
    m.at(0, y, 0, angle + (north ? 0 : 0.1), () => {
      m.box(-0.696, 0, 0, 1.27, 0.268, 0.044, 0xf2eee3)
      m.face(0xb31829, [-1.331, 0, 0], [-1.49, 0.134, 0], [-1.331, 0.268, 0])
      for (const sign of [1, -1]) {
        m.at(-0.696, 0, 0, sign === 1 ? 0 : Math.PI, () =>
          m.panel(0, 0.004, 0.024, 1.262, 0.26, label(id)),
        )
        m.face(
          0xfffcf4,
          [-1.331, 0.035, 0.002 * sign],
          [-1.45, 0.134, 0.002 * sign],
          [-1.331, 0.233, 0.002 * sign],
        )
      }
      m.detail(1, () => {
        m.box(-0.275, -0.136, 0, 0.248, 0.136, 0.021, 0xedd77e)
        m.box(-0.275, -0.103, 0, 0.248, 0.05, 0.024, 0x326391)
        m.box(-0.52, -0.136, 0, 0.21, 0.136, 0.021, 0xf0f1df)
        m.box(-0.52, -0.118, 0, 0.17, 0.068, 0.024, 0x5e8751)
        m.box(-0.059, 0.061, 0, 0.075, 0.16, 0.07, 0x778484)
      })
    })
  }
}
