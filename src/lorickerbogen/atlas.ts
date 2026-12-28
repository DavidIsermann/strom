import { BufferAttribute, CanvasTexture, SRGBColorSpace, type BufferGeometry } from 'three'
import { releaseAfterUpload } from '../terrain/upload'
import { seeded } from '../world/path'

// A single locally drawn sheet, including the cutouts. No image downloads or font loads.
export const tile = {
  white: 0,
  leaves: 1,
  bloom: 2,
  wire: 3,
  thorn: 4,
  wood: 5,
  gravel: 6,
  reeds: 7,
  city: 8,
  pool: 9,
  garden: 10,
  harbour: 11,
  bar: 12,
  entry: 13,
  steamer: 14,
  tickets: 15,
  branch: 16,
  // Fifth row. Crown surfaces carry their own rounded normals, see Place.leaf.
  crown: 17,
  needles: 18,
  mass: 19,
} as const

export function mapUV(geometry: BufferGeometry) {
  const finish = geometry.getAttribute('finish')
  const uv = new Uint16Array(finish.count * 2)
  for (let i = 0; i < finish.count; i++) {
    const n = finish.getZ(i)
    // The second fingerpost has always shared the sheet of plain white.
    const slot = n > tile.branch ? n - 1 : n % 16
    // Plain painted surfaces sample a single point even on thin rods at grazing angles.
    const u = n ? 6 + (finish.getX(i) * 244) / 255 : 3
    const v = n ? 6 + (finish.getY(i) * 116) / 255 : 3
    uv[2 * i] = Math.round((65535 * (256 * (slot % 4) + u)) / 1024)
    uv[2 * i + 1] = Math.round((65535 * (128 * (4 - Math.floor(slot / 4)) + v)) / 640)
  }
  geometry.deleteAttribute('finish')
  geometry.setAttribute('uv', new BufferAttribute(uv, 2, true))
}

export function paint() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 640
  const c = canvas.getContext('2d')!
  const rand = seeded(16142)
  function start(n: number, background?: string) {
    c.setTransform(1, 0, 0, 1, (n % 4) * 256, Math.floor(n / 4) * 128)
    if (background) {
      c.fillStyle = background
      c.fillRect(0, 0, 256, 128)
    }
  }
  function line(color: string, width: number, ...xy: number[]) {
    c.beginPath()
    c.strokeStyle = color
    c.lineWidth = width
    c.moveTo(xy[0], xy[1])
    for (let i = 2; i < xy.length; i += 2) c.lineTo(xy[i], xy[i + 1])
    c.stroke()
  }
  function text(label: string, y: number, size: number, color = '#fff') {
    c.font = 'bold ' + size + 'px sans-serif'
    c.textAlign = 'center'
    c.fillStyle = color
    c.fillText(label, 128, y, 213)
  }
  start(tile.white, 'white')
  for (const n of [tile.leaves, tile.bloom, tile.thorn]) {
    start(n, n === tile.thorn ? '#999999' : undefined)
    for (let i = 0; i < 248; i++) {
      const t = rand() * Math.PI * 2
      const r = Math.sqrt(rand())
      const x = n === tile.thorn ? 10 + rand() * 236 : 128 + Math.cos(t) * r * 102
      const y = n === tile.thorn ? 10 + rand() * 108 : 66 + Math.sin(t) * r * 48
      const base = 62 + rand() * 72 + (128 - y) * 0.57
      for (let j = 0; j < 17; j++) {
        const k = Math.round(base + rand() * 84)
        c.fillStyle = 'rgb(' + k + ',' + k + ',' + k + ')'
        if (n === tile.bloom) {
          const leaves = 'rgb(' + k * 0.49 + ',' + k * 0.63 + ',' + k * 0.26 + ')'
          const petal = ['#e9828b', '#e6ac50', '#fff0d5', '#c9445e'][i % 4]
          c.fillStyle = i % 3 === 0 && j < 6 ? petal : leaves
        }
        c.beginPath()
        c.ellipse(
          x + rand() * 20 - 10,
          y + rand() * 10 - 5,
          1.2 + rand() * 2.25,
          0.85 + rand() * 0.77,
          rand() * 3,
          0,
          Math.PI * 2,
        )
        c.fill()
      }
    }
  }
  start(tile.wire)
  c.save()
  c.beginPath()
  c.rect(0, 0, 256, 128)
  c.clip()
  for (let i = -16; i < 34; i++) {
    const x = i * 9
    for (const dir of [-1, 1]) line('#eee', 1, x, 0, x + dir * 94, 128)
  }
  c.restore()
  start(tile.reeds)
  for (let j = 0; j < 132; j++) {
    const x = 22 + rand() * 212
    const y = 15 + rand() * 65
    const dx = rand() * 32 - 16
    line(j % 3 ? '#939c72' : '#e2cb8a', 1.8, x, 126, x + dx * 0.42, 75, x + dx, y)
    if (j % 5 === 0) line('#885e3e', 3, x + dx, y + 10, x + dx, y - 4)
  }
  for (const n of [tile.wood, tile.gravel]) {
    start(n, '#e1e1dc')
    for (let j = 0; j < 2300; j++) {
      c.fillStyle = j % 2 ? '#34292136' : '#fff4'
      c.fillRect(rand() * 241, rand() * 125, n === tile.wood ? 14 : 2, 1.3)
    }
  }
  const red = '#b61e26'
  for (const [n, a, b] of [
    [tile.city, 'Stadtmitte', 'Oberkassel'],
    [tile.branch, 'Kaiserswerth    11', 'Golzheim    1,5'],
    [tile.pool, 'Lank-Latum', 'Freibad Lörick'],
  ] as const) {
    start(n % 16, n === tile.branch ? 'white' : '#faf9ed')
    if (n === tile.pool) line(red, 5, 16, 16, 215, 16, 243, 64, 215, 112, 16, 112, 16, 16)
    else line(red, 5, 240, 16, 41, 16, 13, 64, 41, 112, 240, 112, 240, 16)
    c.translate(n === tile.pool ? -9 : 9, 0)
    text(a, 57, 35, red)
    text(b, 98, 35, red)
  }
  start(tile.garden, '#254535')
  text('GÄRTEN', 52, 41)
  line('#c5dba5', 3, 35, 65, 221, 65)
  text('Am Pappelwäldchen', 99, 25, '#eff8d7')
  start(tile.harbour, '#1b3853')
  text('SPORTHAFEN', 58, 37)
  text('L Ö R I C K', 100, 33, '#b3dfea')
  start(tile.bar, '#302f2b')
  for (let i = -3; i <= 3; i++)
    line(
      '#f2ad50',
      4,
      128 + Math.sin(i * 0.4) * 22,
      68 - Math.cos(i * 0.4) * 22,
      128 + Math.sin(i * 0.4) * 49,
      68 - Math.cos(i * 0.4) * 49,
    )
  text('SONNENDECK', 107, 43, '#fff2dc')
  start(tile.entry, '#066d8c')
  text('STRANDBAD', 54, 43)
  text('L Ö R I C K', 96, 39)
  for (let i = 0; i < 256; i += 32) line('#62e3dd', 6, i, 112, i + 16, 107, i + 32, 112)
  start(tile.steamer, '#e9ebd9')
  c.fillStyle = '#17576a'
  c.fillRect(0, 0, 256, 32)
  text('Mit Volldampf voraus', 25, 20)
  c.fillStyle = '#345568'
  c.fillRect(26, 41, 95, 67)
  c.fillStyle = '#e2d3b4'
  c.fillRect(37, 76, 72, 8)
  c.fillRect(65, 49, 10, 26)
  line('#d37749', 7, 32, 89, 101, 89, 114, 82)
  for (let j = 0; j < 9; j++) line('#637479', 2, 134, 45 + j * 7, 217 + rand() * 15, 45 + j * 7)
  start(tile.tickets, '#126182')
  text('KASSE', 37, 31)
  c.fillStyle = '#1f2c37'
  c.fillRect(38, 47, 175, 54)
  text('Ticket', 82, 24, '#c7eaf0')
  // Crowns are seen from twenty metres and more. Broad overlapping clumps keep
  // their coverage in the small mips, where single leaves would drop out.
  const clump = (x: number, y: number, size: number, low: number, count: number) => {
    for (let j = 0; j < count; j++) {
      const k = Math.round(low + rand() * 92)
      c.fillStyle = 'rgb(' + k + ',' + k + ',' + Math.round(k * 0.92) + ')'
      c.beginPath()
      c.ellipse(
        x + (rand() - 0.5) * size * 2,
        y + (rand() - 0.5) * size * 1.5,
        2.4 + rand() * 3.2,
        1.5 + rand() * 1.7,
        rand() * 3,
        0,
        Math.PI * 2,
      )
      c.fill()
    }
  }
  const leafy = (n: number, background?: string) => {
    start(n - 1, background)
    c.save()
    c.beginPath()
    c.rect(1, 1, 254, 126)
    c.clip()
  }
  leafy(tile.crown)
  for (let i = 0; i < 74; i++) {
    const a = rand() * Math.PI * 2,
      r = Math.sqrt(rand())
    const y = 65 + Math.sin(a) * r * 42
    clump(128 + Math.cos(a) * r * 96, y, 11, 104 + (108 - y) * 0.5, 17)
  }
  c.restore()
  // One flat bough from left to right. Its twigs stay apart towards their tips.
  leafy(tile.needles)
  line('#6c5d4c', 5, 5, 66, 205, 64)
  for (let i = 0; i < 27; i++) {
    const x = 6 + i * 7.9,
      reach = (20 + 36 * Math.sin(Math.PI * Math.min(1, 0.2 + i / 34))) * (0.66 + rand() * 0.42)
    for (const s of [-1, 1])
      for (let j = 0; j < 10; j++)
        clump(x + j * 2.9, 64 + (s * reach * j) / 9, 4.3 - j * 0.22, 92 + j * 7, 5)
  }
  c.restore()
  leafy(tile.mass, '#74746d')
  for (let i = 0; i < 420; i++) clump(7 + rand() * 242, 7 + rand() * 114, 8, 66, 3)
  c.restore()
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  releaseAfterUpload(map)
  return map
}
