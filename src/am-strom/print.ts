import { CanvasTexture, SRGBColorSpace } from 'three'
import { seeded } from '../world/path'
import { tau } from './mesh'

export type Tile = readonly [number, number, number, number]

export const print = {
  apollo: [81, 7, 410, 70],
  stone: [520, 8, 496, 248],
  brick: [520, 272, 496, 248],
  spray: [8, 704, 240, 312],
  reeds: [264, 704, 240, 312],
  street: [12, 86, 480, 88],
  parliament: [12, 188, 480, 88],
  town: [12, 292, 480, 88],
  tower: [12, 396, 480, 88],
  bridge: [12, 500, 480, 88],
  cafe: [12, 604, 228, 72],
  landtag: [256, 604, 236, 72],
  menu: [520, 536, 192, 292],
  poster: [730, 536, 282, 468],
  bike: [520, 840, 164, 164],
} as const

/** Shared by all blocks. No downloads or image data from the reference photographs. */
export function atlas() {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const g = canvas.getContext('2d')!
  const random = seeded(24521)
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 1024, 1024)
  function courses([x, y, w, h]: Tile, n: number, tones: string[]) {
    const dx = w / n,
      dy = h / n
    g.fillStyle = n === 7 ? '#c5af98' : '#956852'
    g.fillRect(x - 8, y - 8, w + 16, h + 16)
    g.save()
    g.beginPath()
    g.rect(x - 3, y - 3, w + 6, h + 6)
    g.clip()
    g.fillStyle = n === 7 ? '#786957' : '#64584f'
    g.fillRect(x - 4, y - 4, w + 8, h + 8)
    for (let i = 0; i < n; i++)
      for (let j = -1; j < n; j++) {
        const u = x + dx * (j + (i % 2) * 0.5),
          v = y + i * dy
        g.fillStyle = n === 7 ? '#ece0cf' : '#b29179'
        g.fillRect(u + 0.6, v + 0.75, dx - 1.2, dy - 1.4)
        g.fillStyle = tones[Math.floor(tones.length * random())]
        g.fillRect(u + 1.25, v + 1.75, dx - 2, dy - 2.25)
      }
    const pixels = g.getImageData(x, y, w, h)
    for (let i = 0; i < pixels.data.length; i += 4) {
      const grain = (random() - 0.5) * 24
      for (let j = 0; j < 3; j++) pixels.data[i + j] += grain
    }
    g.putImageData(pixels, x, y)
    g.restore()
  }
  courses(print.stone, 7, ['#cbb396', '#d2ba9b', '#d4c2aa', '#c3aa8b', '#cdb89d', '#d5b999'])
  courses(print.brick, 14, ['#946353', '#9c6753', '#ad7461', '#945546', '#ae7056', '#966352'])

  function label(tile: Tile, title: string, guide = false) {
    const [x, y, w, h] = tile
    g.fillStyle = guide ? '#fcf9eb' : '#17406d'
    g.fillRect(...tile)
    g.strokeStyle = g.fillStyle = guide ? '#8c151a' : '#fffdf4'
    g.lineWidth = 5
    g.strokeRect(x + 6, y + 6, w - 12, h - 12)
    g.font = 'bold 53px sans-serif'
    g.textAlign = 'center'
    g.fillText(title, x + w / 2 + (guide ? 26 : 0), y + h / 2 + 17, w - (guide ? 115 : 39))
    if (guide) {
      g.save()
      g.translate(x + 54, y + h / 2)
      if (tile === print.tower) g.rotate(-Math.PI / 4)
      g.beginPath()
      g.moveTo(0, 24)
      g.lineTo(0, -22)
      g.moveTo(-19, -3)
      g.lineTo(0, -22)
      g.lineTo(19, -3)
      g.lineWidth = 9
      g.stroke()
      g.restore()
    }
  }
  label(print.apollo, 'Apollo-Platz')
  label(print.street, 'Am Handelshafen')
  label(print.parliament, 'Platz des Landtags')
  label(print.town, 'Altstadt', true)
  label(print.tower, 'Rheinturm', true)
  label(print.bridge, 'Oberkassel', true)
  g.fillStyle = '#25383a'
  g.fillRect(...print.cafe)
  g.fillRect(...print.menu)
  g.fillStyle = '#48433a'
  g.fillRect(...print.landtag)
  g.fillStyle = '#fff4d2'
  g.font = 'bold 43px sans-serif'
  g.fillText('K A F F E E   ·   B A R', 126, 654, 203)
  g.font = 'bold 34px sans-serif'
  g.fillText('LANDTAG', 374, 639, 209)
  g.font = '15px sans-serif'
  g.fillText('NORDRHEIN-WESTFALEN', 374, 660, 207)
  g.font = 'italic bold 40px serif'
  g.fillText('Café', 616, 599)
  g.font = '19px sans-serif'
  for (const [i, t] of ['Espresso', 'Cappuccino', 'Eiskaffee', 'Limonade', 'Kuchen'].entries())
    g.fillText(t, 616, 652 + i * 32)
  g.strokeStyle = '#edb671'
  g.strokeRect(530, 546, 172, 272)
  g.fillRect(546, 616, 140, 2)

  // A small original exhibition graphic, used on the glazed street frontage.
  g.fillStyle = '#efe4c8'
  g.fillRect(...print.poster)
  g.fillStyle = '#cc502d'
  g.beginPath()
  g.arc(851, 697, 101, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#11525d'
  for (let i = 0; i < 8; i++) {
    g.fillRect(752 + 30 * i, 759 - i * 8, 18, 85 + i * 8)
  }
  g.font = 'bold 50px sans-serif'
  g.fillText('RHEIN', 869, 913)
  g.font = 'bold 27px sans-serif'
  g.fillText('A N S I C H T E N', 869, 952)
  g.fillStyle = '#1a5286'
  g.fillRect(...print.bike)
  g.strokeStyle = '#fff'
  g.lineWidth = 6
  for (const x of [561, 644]) {
    g.beginPath()
    g.arc(x, 944, 26, 0, Math.PI * 2)
    g.stroke()
  }
  g.beginPath()
  for (const [x, y] of [
    [561, 944],
    [585, 903],
    [600, 944],
    [561, 944],
    [600, 944],
    [631, 903],
    [585, 903],
    [581, 892],
    [571, 892],
    [593, 892],
    [581, 892],
    [585, 903],
    [631, 903],
    [625, 887],
    [642, 887],
    [625, 887],
    [644, 944],
  ])
    g.lineTo(x, y)
  g.stroke()

  for (const [k, tile] of [print.spray, print.reeds].entries()) {
    const [x, y, w, h] = tile
    g.save()
    g.clearRect(x - 6, y - 6, w + 12, h + 12)
    g.beginPath()
    g.rect(x, y, w, h)
    g.clip()
    g.translate(x + w / 2, y + h)
    for (let i = 0; i < (k ? 94 : 27); i++) {
      const end = (random() - 0.5) * 204
      const top = -h * (0.43 + 0.5 * random())
      g.beginPath()
      g.moveTo(end * 0.3, 0)
      g.quadraticCurveTo(end * 0.55, top * 0.85, end, top)
      g.lineWidth = k ? 3 : 4
      g.strokeStyle = k ? '#c7c781' : '#787f42'
      g.stroke()
      for (let j = 0; j < (k ? 6 : 20); j++) {
        const t = k ? 0.92 + j * 0.014 : 0.25 + j * 0.037
        const hue = k ? 41 + random() * 11 : 68 + random() * 23
        g.fillStyle =
          'hsl(' +
          hue +
          ', ' +
          (34 + random() * 22) +
          '%, ' +
          (k ? 55 + random() * 25 : 16 + t * 24 + random() * 16) +
          '%)'
        g.beginPath()
        g.ellipse(end * (0.3 + t * 0.7), top * t, k ? 2 : 6, k ? 5 : 13, (j % 2 ? 1 : -1) * 0.86, 0, tau)
        g.fill()
      }
    }
    g.restore()
  }
  const map = new CanvasTexture(canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}
