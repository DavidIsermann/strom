import { CanvasTexture, DataTexture, SRGBColorSpace, type BufferGeometry } from 'three'
import { type Builder } from '../kaiserswerth/fabric'
import { label, post, plank } from './surfaces'

// One sign sheet, with gutters. The numeral cards are the two documented
// Rheinland network nodes. All other lettering is an illustrative selection.
const directions = [
  'Nierst',
  'Ilverich',
  'Kaiserswerth',
  'Langst-Kierst',
  'Krefeld',
  'Meerbusch',
  'Gellep',
  'Serm',
  'Mündelheim',
  'Bockum',
]
const streets = ['Am Oberbach', 'Rheindamm', 'Zur Rheinfähre', 'Rheinfeldsweg']
const boards = ['Rheinaue', 'Die Spey', 'Deichschutz']
const red = '#b50e1e'
const white = '#fffcf2'
type Rect = [number, number, number, number]
function tile(id: number): Rect {
  if (id < 16) return [256 * (id % 4) + 4, 64 * (id >> 2) + 4, 248, 56]
  if (id < 19) return [256 * (id - 16) + 4, 264, 248, 180]
  return [780 + ((id - 19) % 2) * 118, 264 + Math.floor((id - 19) / 2) * 120, 110, 110]
}

// Builder emits the four corners in local lower-left to upper-left order.
// Only enamel inserts require explicit UVs. Keep the hardware in the same mesh.
export function setLettering(geometry: BufferGeometry) {
  const uv = geometry.getAttribute('uv'),
    kind = geometry.getAttribute('finish')
  for (let i = 0; i < kind.count; i++) {
    const id = kind.getX(i) - 16
    if (id < 0) continue
    const [x, y, w, h] = tile(id)
    uv.setXY(i, x / 1024, 1 - (y + h) / 512)
    uv.setXY(i + 1, (x + w) / 1024, 1 - (y + h) / 512)
    uv.setXY(i + 2, (x + w) / 1024, 1 - y / 512)
    uv.setXY(i + 3, x / 1024, 1 - y / 512)
    i += 3
  }
}

export function printSigns() {
  if (typeof document === 'undefined') return new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  const sheet = document.createElement('canvas')
  sheet.width = 1024
  sheet.height = 512
  const c = sheet.getContext('2d')!
  c.fillStyle = white
  c.fillRect(0, 0, 1024, 512)
  c.textBaseline = 'middle'
  directions.forEach((text, id) => {
    const [x, y, w, h] = tile(id)
    c.save()
    c.translate(x, y)
    c.fillStyle = c.strokeStyle = red
    c.lineWidth = 3
    c.strokeRect(2, 2, w - 4, h - 4)
    for (const a of [18, 46]) {
      c.beginPath()
      c.arc(a, 33, 9, 0, Math.PI * 2)
      c.stroke()
    }
    const bike = new Path2D('M18 33L26 19L32 33H18 M32 33L41 19H26L24 15H20 M46 33L39 13H46 M21 15H28')
    c.lineWidth = 2.8
    c.stroke(bike)
    c.font = 'bold 30px Arial,sans-serif'
    c.fillText(text, 64, h * 0.54, 174)
    c.restore()
  })
  streets.forEach((text, i) => {
    const [x, y, w, h] = tile(12 + i)
    c.fillStyle = '#194274'
    c.fillRect(x - 2, y - 2, w + 4, h + 4)
    c.strokeStyle = c.fillStyle = white
    c.lineWidth = 2
    c.strokeRect(x + 4, y + 4, w - 8, h - 8)
    c.textAlign = 'center'
    c.font = 'bold 30px Arial,sans-serif'
    c.fillText(text, x + w / 2, y + 30, w - 18)
  })
  boards.forEach((text, i) => {
    const [x, y, w, h] = tile(16 + i)
    c.save()
    c.translate(x, y)
    c.fillStyle = '#e6e1bb'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#214d41'
    c.fillRect(0, 0, w, 38)
    c.fillStyle = white
    c.textAlign = 'left'
    c.font = 'bold 26px Arial,sans-serif'
    c.fillText(text, 11, 21)
    c.fillStyle = '#789356'
    c.fillRect(9, 46, w - 18, 83)
    c.fillStyle = '#b8c181'
    c.fill(new Path2D('M10 46H84L58 91L10 76ZM177 46H238V70L194 104Z M101 90L162 112L141 129H79Z'))
    c.strokeStyle = '#7dbac8'
    c.lineWidth = 19
    c.stroke(new Path2D('M13 109 C86 129 92 44 131 68 S156 136 235 99'))
    c.strokeStyle = '#f8efd0'
    c.lineWidth = 3
    c.stroke(new Path2D('M12 86 C55 114 104 18 153 65 S177 109 236 77'))
    c.fillStyle = red
    c.beginPath()
    c.arc(143, 60, 6, 0, Math.PI * 2)
    c.fill()
    c.fillStyle = '#234237'
    c.font = 'bold 13px Arial,sans-serif'
    c.fillText(i === 2 ? 'Schutz vor Hochwasser' : 'Lebensraum am Niederrhein', 10, 144)
    c.font = '12px Arial,sans-serif'
    c.fillText('Bitte auf den Wegen bleiben', 10, 164)
    c.restore()
  })
  ;['05', '94', '↑', '↗'].forEach((value, i) => {
    const [x, y, w, h] = tile(19 + i)
    c.fillStyle = i < 2 ? red : white
    c.fillRect(x, y, w, h)
    c.strokeStyle = c.fillStyle = i < 2 ? white : red
    c.lineWidth = 4
    c.strokeRect(x + 5, y + 5, w - 10, h - 10)
    c.textAlign = 'center'
    c.font = 'bold 78px Arial,sans-serif'
    c.fillText(value, x + 55, y + 59, 92)
  })
  const texture = new CanvasTexture(sheet)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

const zinc = 0x9ca5a3
const border = 0xaf2530
export function guide(m: Builder, top: number, bottom: number, node?: number) {
  const high = node === undefined ? 2.67 : 2.99
  m.round(0, 0, -0.22, high, 0.042, 0.038, zinc, 8)
  m.round(0, 0, -0.04, 0.09, 0.092, 0.084, 0x736f63, 8)
  m.detail(1, () => m.round(0, 0, high, high + 0.026, 0.047, 0.044, 0x5d6767, 8))
  if (node !== undefined) {
    m.box(0, 2.67, 0.061, 0.302, 0.302, 0.035, border)
    m.panel(0, 2.674, 0.081, 0.294, 0.294, label(node === 5 ? 19 : 20))
  }
  for (const [id, y, d] of [
    [top, 2.35, 1],
    [bottom, 2.06, -1],
  ]) {
    const x = 0.11 * d
    m.box(x, y, 0.072, 1.08, 0.245, 0.046, 0xe5e4d8)
    m.panel(x, y + 0.005, 0.097, 1.067, 0.235, label(id))
    const a = x + 0.538 * d
    m.face(border, [a, y, 0.095], [a + 0.156 * d, y + 0.122, 0.095], [a, y + 0.245, 0.095])
    m.face(
      0xfffcf4,
      [a + 0.001 * d, y + 0.018, 0.096],
      [a + 0.131 * d, y + 0.122, 0.096],
      [a + 0.001 * d, y + 0.227, 0.096],
    )
    m.detail(2, () => {
      m.box(0, y + 0.045, 0.02, 0.09, 0.156, 0.065, 0x747c79)
      for (const h of [0.05, 0.185]) m.box(x, y + h, 0.044, 0.99, 0.016, 0.018, zinc)
    })
  }
}

export function street(m: Builder, index: number) {
  m.round(0, 0, -0.2, 2.53, 0.036, 0.034, zinc, 8)
  m.box(0, 2.22, 0.047, 1.05, 0.247, 0.043, 0xa7aeb0)
  m.panel(0, 2.226, 0.071, 1.038, 0.235, label(12 + index))
  m.detail(2, () => m.round(0, 0, 2.53, 2.55, 0.04, 0.04, 0x39464b, 8))
}

export function marker(m: Builder, right: boolean) {
  m.round(0, 0, -0.22, 1.91, 0.032, 0.03, zinc, 7)
  m.box(0, 1.57, 0.05, 0.314, 0.314, 0.037, 0xdfded4)
  m.panel(0, 1.579, 0.071, 0.296, 0.296, label(right ? 22 : 21))
}

export function board(m: Builder, id: number) {
  const frame = post(0x705038)
  for (const x of [-0.664, 0.664]) {
    m.box(x, -0.34, 0, 0.104, 2.42, 0.117, frame)
    m.detail(1, () => m.box(x, -0.13, 0, 0.12, 0.43, 0.128, 0x4c4940))
  }
  m.box(0, 0.92, 0, 1.23, 0.97, 0.086, plank(0x4b372a))
  m.panel(0, 0.97, 0.047, 1.18, 0.86, label(16 + id))
  for (const y of [0.89, 1.86]) m.box(0, y, 0.032, 1.36, 0.063, 0.116, plank(0x896340))
  for (const d of [-1, 1]) {
    m.face(0x505c56, [-0.84, 2.15, 0], [0.84, 2.15, 0], [0.84, 2, 0.29 * d], [-0.84, 2, 0.29 * d])
    m.detail(1, () => m.box(0, 1.957, 0.27 * d, 1.68, 0.057, 0.044, plank(0x493828)))
  }
}
