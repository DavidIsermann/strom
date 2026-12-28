import { CanvasTexture, DataTexture, SRGBColorSpace, type BufferGeometry } from 'three'
import { seeded } from '../world/path'
import { label } from '../landwege/surfaces'
import type { Builder } from '../kaiserswerth/fabric'

const streets = [
  'Königsweg',
  'Kronprinzessinnenweg',
  'Hüttenweg',
  'Fischerhüttenweg',
  'Havelchaussee',
  'Schwarzer Weg',
  'Straße am Schildhorn',
  'Am Postfenn',
]
const destinations = ['Wannsee', 'Spandau', 'Grunewaldturm', 'Schildhorn', 'Charlottenburg', 'Potsdam']
const names = [
  ...streets,
  ...destinations,
  'Zum Friedhof',
  'Fähre Lindwerder',
  'Grunewald',
  'Havelhöhenweg',
  'Gemeinsamer Weg',
  'Wegmarke',
  'Waldweg',
  'Post',
  'Jahresringe',
  'Forst',
]
export const ink = (name: string) => label(names.indexOf(name))
const blue = '#135ba4',
  green = '#14704b',
  pale = '#f5f2e4'
const width = 1024,
  height = 768
const sides = 24
function tile(index: number) {
  if (index < 16) return [6 + (index % 3) * 340, 6 + Math.floor(index / 3) * 60, 328, 48]
  if (index < 18) return [6 + (index - 16) * 380, 372, 368, 288]
  if (index === 18) return [766, 373, 250, 250]
  if (index === 19) return [768, 639, 112, 112]
  if (index === 20) return [6, 672, 178, 88]
  if (index === 21) return [196, 672, 130, 88]
  if (index === 22) return [899, 635, 120, 120]
  return [340, 672, 197, 88]
}

// Rectangles and the radial fans for the sign and exposed log ends share
// one atlas and the same vertex format as the small unlettered parts.
export function setUV(geometry: BufferGeometry) {
  const finish = geometry.getAttribute('finish'),
    uv = geometry.getAttribute('uv')
  for (let i = 0; i < finish.count; i++) {
    const id = finish.getX(i) - 16
    if (id < 0) continue
    const [x, y, w, h] = tile(id)
    function put(j: number, u: number, v: number) {
      uv.setXY(j, (x + u * w) / width, 1 - (y + (1 - v) * h) / height)
    }
    if (id === 18 || id === 22) {
      const n = id === 18 ? sides : 9
      for (let j = 0; j < n; j++) {
        put(i, 0.5, 0.5)
        for (let k = 0; k < 2; k++) {
          const a = ((j + k) * 2 * Math.PI) / n
          put(i + 1 + k, 0.5 + 0.49 * Math.cos(a), 0.5 + 0.49 * Math.sin(a))
        }
        i += 3
      }
      i--
    } else {
      put(i, 0, 0)
      put(i + 1, 1, 0)
      put(i + 2, 1, 1)
      put(i + 3, 0, 1)
      i += 3
    }
  }
}

export function roundFace(b: Builder, x: number, y: number, z: number, r: number, sign = false) {
  const n = sign ? sides : 9,
    paint = ink(sign ? 'Gemeinsamer Weg' : 'Jahresringe')
  for (let j = 0; j < n; j++) {
    const a = (2 * Math.PI * j) / n,
      d = (2 * Math.PI * (j + 1)) / n
    b.face(
      paint,
      [x, y, z],
      [x + r * Math.cos(a), y + r * Math.sin(a), z],
      [x + r * Math.cos(d), y + r * Math.sin(d), z],
    )
  }
}

type Pen = CanvasRenderingContext2D
function bike(c: Pen, x: number, y: number, k: number) {
  c.save()
  c.translate(x, y)
  c.scale(k, k)
  c.lineWidth = 3.5
  c.lineJoin = 'round'
  c.lineCap = 'round'
  for (const a of [-20, 20]) {
    c.beginPath()
    c.arc(a, 0, 12, 0, Math.PI * 2)
    c.stroke()
  }
  c.stroke(new Path2D('M-20 0L-10 -16L-2 0H-20 M-2 0L13 -18H-11L-13 -23 M-18 -23H-8 M20 0L11 -26H19'))
  c.restore()
}

function roundSign(c: Pen) {
  c.fillStyle = pale
  c.fillRect(0, 0, 250, 250)
  c.fillStyle = blue
  c.beginPath()
  c.arc(125, 125, 116, 0, 2 * Math.PI)
  c.fill()
  c.fillStyle = c.strokeStyle = pale
  c.fillRect(19, 125, 212, 7)
  bike(c, 125, 192, 1.93)
  for (const [x, y, r] of [
    [136, 36, 11],
    [90, 69, 7],
  ]) {
    c.beginPath()
    c.arc(x, y, r, 0, 2 * Math.PI)
    c.fill()
  }
  c.fill(
    new Path2D(
      'M126 50Q137 45 147 50L156 79L151 82L144 65L151 90H144L142 115H135L133 90H131L128 115H121L122 90H116L125 63L111 82L106 79Z M85 78H95L110 77L111 82L98 86L99 115H93L90 98L87 115H81L82 87L76 96L72 93Z',
    ),
  )
}

function blaze(c: Pen) {
  c.fillStyle = pale
  c.fillRect(0, 0, 112, 112)
  for (const [i, colour] of [blue, '#f2bf25', '#779036'].entries()) {
    c.fillStyle = colour
    c.fill(new Path2D(['M7 101V10L48 56Z', 'M13 8H99L56 50Z', 'M104 10V102L64 56Z'][i]))
  }
  c.fillStyle = '#ab3621'
  c.fill(new Path2D('M26 94L56 62L86 94Z'))
}

// Cartographic sketch for the three real information boards. All linework,
// symbols and legends are drawn here and are decorative only.
function board(c: Pen, havel: boolean) {
  const rng = seeded(havel ? 131 : 113)
  c.fillStyle = '#f3eed9'
  c.fillRect(0, 0, 368, 288)
  c.fillStyle = havel ? '#41685d' : '#3e5b40'
  c.fillRect(0, 0, 368, 47)
  c.textAlign = 'left'
  c.fillStyle = pale
  c.font = 'bold 26px sans-serif'
  c.fillText(havel ? 'Havelhöhenweg' : 'Grunewald', 14, 25)
  c.font = 'bold 9px sans-serif'
  c.fillText('BERLINER', 287, 18)
  c.fillText('FORSTEN', 287, 30)
  c.fillStyle = '#c9d597'
  c.fillRect(10, 55, 348, 176)
  c.save()
  c.beginPath()
  c.rect(10, 55, 348, 176)
  c.clip()
  for (let i = 0; i < 94; i++) {
    c.fillStyle = ['#aabd79', '#bbcf90', '#d4d795', '#97b078', '#99b786'][i % 5]
    c.fillRect(10 + rng() * 340, 55 + rng() * 180, rng() * 41 + 13, rng() * 35 + 7)
  }
  c.fillStyle = '#7cb5c2'
  c.fill(new Path2D('M0 49H132Q81 85 112 102T90 144T96 181L69 232H0Z'))
  c.strokeStyle = '#f7f5de'
  c.lineWidth = 2.3
  for (let i = 0; i < 9; i++) {
    c.beginPath()
    c.moveTo(98, 220 - i * 18)
    c.lineTo(284 + rng() * 73, 135 - i * 22)
    c.stroke()
    c.beginPath()
    c.moveTo(104 + i * 35, 50)
    c.lineTo(137 + i * 34, 238)
    c.stroke()
  }
  c.strokeStyle = '#b8553d'
  c.lineWidth = 3.8
  c.stroke(new Path2D('M142 49Q100 86 137 98T117 144T115 189L86 238'))
  c.strokeStyle = '#43574d'
  c.lineWidth = 1.6
  c.stroke(new Path2D('M154 49L204 114L134 180L146 246M356 59L215 238'))
  c.fillStyle = '#454a34'
  c.font = 'bold 12px sans-serif'
  c.fillText('Schildhorn', 154, 83)
  c.fillText('Grunewaldturm', 182, 148)
  c.fillText('Lieper Bucht', 116, 209)
  c.fillStyle = '#b33825'
  c.beginPath()
  c.arc(havel ? 103 : 152, havel ? 216 : 105, 7, 0, Math.PI * 2)
  c.fill()
  c.restore()
  c.font = 'bold 12px sans-serif'
  c.fillStyle = '#425442'
  c.fillText('Am westlichen Waldrand', 13, 249)
  c.font = '11px sans-serif'
  c.fillText('Bitte auf den Wegen bleiben', 13, 270)
  c.save()
  c.translate(305, 235)
  c.scale(0.4, 0.4)
  blaze(c)
  c.restore()
}

export function atlas() {
  if (typeof document === 'undefined') return new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  const sheet = document.createElement('canvas')
  sheet.width = width
  sheet.height = height
  const c = sheet.getContext('2d')!
  const rng = seeded(4073)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  names.forEach((name, i) => {
    const [x, y, w, h] = tile(i)
    c.save()
    c.translate(x, y)
    c.fillStyle = pale
    c.fillRect(-3, -3, w + 6, h + 6)
    if (i < 16) {
      const cycle = i >= 8 && i < 14
      if (i >= 14) {
        c.fillStyle = i === 14 ? '#817044' : '#294a59'
        c.fillRect(-3, -3, w + 6, h + 6)
      }
      c.strokeStyle = c.fillStyle = cycle ? green : i === 14 ? '#312415' : i === 15 ? pale : '#1e2426'
      c.lineWidth = 2
      if (i < 14) c.strokeRect(4, 4, w - 8, h - 8)
      if (cycle) bike(c, 36, 29, 0.78)
      c.font = i === 14 ? 'bold 36px Georgia, serif' : 'bold 34px Arial,sans-serif'
      c.fillText(name, cycle ? 188 : 164, 26, cycle ? 251 : 299)
      if (i === 14)
        for (let j = 0; j < 285; j++) {
          c.fillStyle = rng() > 0.5 ? '#4c451d61' : '#9e99495c'
          c.fillRect(rng() * w, rng() * h, 2 + rng() * 21, 0.6 + rng())
        }
    } else if (i <= 17) board(c, i === 17)
    else if (i === 18) roundSign(c)
    else if (i === 19) blaze(c)
    else if (i === 22) {
      c.fillStyle = '#ce9d66'
      c.fillRect(0, 0, w, h)
      c.strokeStyle = '#885c3c82'
      c.lineWidth = 1.25
      for (let j = 4; j < 62; j += 3 + rng() * 4) {
        c.beginPath()
        c.ellipse(62, 59, j, 0.94 * j, 0, 0, Math.PI * 2)
        c.stroke()
      }
      c.lineWidth = 2
      c.stroke(new Path2D('M22 18L47 45L33 23 M108 96L84 77L97 91 M9 77L31 71'))
    } else {
      c.strokeStyle = c.fillStyle = i === 21 ? '#262825' : '#344b38'
      c.lineWidth = 4
      c.strokeRect(4, 4, w - 8, h - 8)
      c.font = 'bold 27px sans-serif'
      c.fillText(i === 20 ? 'Waldweg' : i === 21 ? 'Post' : 'Forstweg', w / 2, 31, w - 20)
      c.font = 'bold 19px sans-serif'
      c.fillText(i === 20 ? 'Grunewald' : i === 21 ? 'Lindwerder' : 'frei halten', w / 2, 61, w - 18)
    }
    c.restore()
  })
  const texture = new CanvasTexture(sheet)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
