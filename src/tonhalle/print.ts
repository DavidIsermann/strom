import { DataTexture, LinearFilter } from 'three'
import { atlas, print, type Tile } from '../am-strom/print'
import { seeded } from '../world/path'

// Same 1024 grid, stone courses, foliage and rack pictogram as Am Strom.
// The sign slots are local to this stage, so the two stages can unload independently.
export const signs = {
  kiosk: print.street,
  drinks: print.parliament,
  landing: print.town,
  quay: print.tower,
  park: print.bridge,
  imbiss: [12, 604, 218, 72],
  skate: [738, 540, 264, 224],
  menu: print.menu,
  numberOne: [244, 604, 75, 72],
  numberEight: [333, 604, 75, 72],
  counter: [738, 780, 264, 214],
  number: [424, 604, 72, 72],
  stickers: [85, 8, 151, 68],
  passage: [250, 10, 236, 62],
} as const

// Blank margin between the menu and the shelves. Each swatch sits at the
// centre of one texel of the mask, three rows away from its neighbours.
const swatch = (row: number): Tile => [712, 1016 - 16 * row, 0, 0]
export const glow = { tube: swatch(3), wall: swatch(6), floor: swatch(9) }

/** Lit surfaces of the passage on the shared atlas coordinates. */
export function glowMask() {
  const n = 64
  const data = new Uint8Array(n * n * 4)
  for (const [row, level] of [
    [3, 255],
    [6, 92],
    [9, 30],
  ])
    data.fill(level, 4 * (row * n + 44), 4 * (row * n + 45))
  const map = new DataTexture(data, n, n)
  map.minFilter = map.magFilter = LinearFilter
  map.needsUpdate = true
  return map
}

export function lettering() {
  const map = atlas()
  if (!map) return null
  const c = map.image.getContext('2d')!
  const random = seeded(24567)
  const red = '#a11624',
    cream = '#fcf5e1',
    navy = '#183956'
  function label(tile: Tile, title: string, background: string, ink: string) {
    const [x, y, w, h] = tile
    c.fillStyle = background
    c.fillRect(x - 4, y - 4, w + 8, h + 8)
    c.fillStyle = c.strokeStyle = ink
    c.lineWidth = 3
    c.strokeRect(x + 4, y + 4, w - 8, h - 8)
    c.textAlign = 'center'
    c.font = '900 ' + Math.round(0.8 * h) + 'px sans-serif'
    c.fillText(title, x + w / 2, y + 0.789 * h, w - 27)
  }
  label(signs.kiosk, 'BÜDCHEN AM RHEIN', cream, red)
  label(signs.drinks, 'TRINKHALLE', cream, '#221d19')
  label(signs.landing, 'Rheinterrasse', navy, cream)
  label(signs.quay, 'Tonhallenufer', navy, cream)
  label(signs.park, 'Robert-Lehr-Ufer', navy, cream)
  label(signs.imbiss, 'IMBISS', red, cream)
  label(signs.numberOne, '1', navy, cream)
  label(signs.numberEight, '8', navy, cream)
  label(signs.number, '27', red, cream)
  // Condensed capitals: the board is twice as wide as its slot in the atlas.
  {
    const [x, y, w, h] = signs.passage
    c.save()
    c.fillStyle = '#20272c'
    c.fillRect(x - 5, y - 6, w + 9, h + 12)
    c.translate(x + w / 2, y + h * 0.8)
    c.scale(0.5, 1)
    c.fillStyle = '#c9d6e6'
    c.textAlign = 'center'
    c.font = 'bold 52px sans-serif'
    c.fillText('TONHALLENPASSAGE', 0, 0, 2 * w - 36)
    c.restore()
  }
  c.fillStyle = '#213131'
  c.fillRect(...print.menu)
  c.strokeStyle = '#c89d68'
  c.strokeRect(526, 542, 180, 280)
  c.font = 'italic bold 40px serif'
  c.fillStyle = '#f9d086'
  c.fillText('Imbiss', 616, 594)
  c.fillRect(548, 610, 136, 2)
  c.font = '22px sans-serif'
  c.fillStyle = cream
  for (const [i, t] of ['Brötchen', 'Bockwurst', 'Frikadelle', 'Kaffee', 'Limo'].entries())
    c.fillText(t, 616, 648 + i * 36)

  // Faded paint on the steel skate decks, broken up by wheel and grind marks.
  c.save()
  c.beginPath()
  c.rect(730, 531, 282, 238)
  c.clip()
  c.fillStyle = '#38577e'
  c.fillRect(730, 531, 282, 238)
  for (let i = 0; i < 26; i++) {
    c.strokeStyle = ['#a4cdd1', '#d1ab93', '#8994a9', '#ad6870', '#56799c'][i % 5]
    c.lineWidth = 1 + random() * 5
    c.beginPath()
    const x = 730 + random() * 280,
      y = 540 + random() * 220
    for (let k = 0; k < 6; k++) c.lineTo(x + k * 13, y + random() * 48)
    c.stroke()
  }
  c.restore()
  c.fillStyle = '#322720'
  c.fillRect(730, 774, 282, 233)
  for (let i = 0; i < 4; i++) {
    const y = 824 + i * 54
    for (let j = 0; j < 20; j++) {
      const x = 739 + 13 * j
      const h = 21 + random() * 12
      c.fillStyle = ['#764923', '#295039', '#74452a', '#bd792e'][Math.floor(random() * 4)]
      c.fillRect(x, y - h, 10, h)
      c.fillRect(x + 3, y - h - 8, 4, 10)
      c.fillStyle = [cream, '#db943e', '#c34731', '#79b6a8'][Math.floor(random() * 4)]
      c.fillRect(x, y - h * 0.78, 10, h * 0.5)
      c.fillStyle = '#ffffff88'
      c.fillRect(x + 2, y - h + 1, 1, h - 6)
    }
    c.fillStyle = '#c9a572'
    c.fillRect(733, y, 275, 4)
  }
  // Torn strips and round stickers on the side cabinet. Leave the white
  // sample at (32, 32) untouched for the unprinted geometry.
  c.fillStyle = '#382e2b'
  c.fillRect(81, 4, 159, 76)
  for (let i = 0; i < 94; i++) {
    c.save()
    c.translate(91 + random() * 139, 14 + random() * 56)
    c.rotate(random() * 1.08 - 0.54)
    c.fillStyle = [cream, '#d94c43', '#9b3540', '#384757', '#d9be74'][i % 5]
    if (i % 3 === 0) {
      c.beginPath()
      c.arc(0, 0, 3 + random() * 2, 0, 2 * Math.PI)
      c.fill()
    } else {
      c.fillRect(-6, -3, 12, 6)
      c.fillStyle = i % 5 === 0 ? red : cream
      c.fillRect(-5, -1, 8, 1.7)
    }
    c.restore()
  }
  return map
}
