import { ashlar, attic, brick, sash, shop, slate, transom, type Wall } from './relief'

const stone = 0x9f846c
const light = 0xbeac96
const shadow = 0x75624f
const zinc = 0x525357

// Masonry behind the jambs. Leave the openings clear all the way to the glazing.
export function courses(
  w: Wall,
  axes: number[],
  bottom: number,
  top: number,
  y: number,
  height: number,
  width: number,
  color: number,
  finish: number,
  trim: number,
  type = sash,
  rises: number[] = [],
) {
  const edge = width / 2 + 0.1
  let left = 0
  for (const [i, x] of axes.entries()) {
    const right = x - edge
    if (right > left) w.face(left, right, bottom, top, 0.26, color, finish, 0.89)
    w.face(right, x + edge, bottom, y, 0.26, color, finish, 0.68)
    w.face(right, x + edge, y + height + 0.1, top, 0.26, color, finish, 0.84)
    w.window(x, y, width, height, trim, type, 0, rises[i])
    left = x + edge
  }
  if (left < w.width) w.face(left, w.width, bottom, top, 0.26, color, finish, 0.89)
}

function stringCourse(w: Wall, y: number) {
  w.ledge(-0.08, w.width + 0.08, y - 0.55, y - 0.21, 0.19, 0.38, stone)
  w.ledge(-0.14, w.width + 0.14, y - 0.21, y - 0.1, 0.21, 0.55, shadow)
  w.ledge(-0.17, w.width + 0.17, y - 0.1, y + 0.04, 0.19, 0.64, light)
  w.face(0, w.width, y - 0.84, y - 0.55, 0.27, 0xa17b61, 0, 0.45)
}

function pilaster(w: Wall, x: number, y: number) {
  w.ledge(x - 0.17, x + 0.17, y - 0.07, y + 3.46, 0.24, 0.55, stone)
  w.ledge(x - 0.105, x + 0.105, y + 0.12, y + 3.17, 0.54, 0.64, 0xc0a37f)
  for (const off of [0, 3.27]) {
    w.ledge(x - 0.23, x + 0.23, y + off - 0.1, y + off + 0.12, 0.23, 0.7, light)
    w.ledge(x - 0.19, x + 0.19, y + off + 0.12, y + off + 0.2, 0.27, 0.62, shadow)
  }
  w.ledge(x - 0.26, x + 0.26, y - 0.91, y - 0.1, 0.25, 0.6, stone)
}

/** Former Kunstgewerbeschule. Two different spans, one chamfer, corner
 * and centre risalits, rusticated base and a separate slate-clad top floor. */
export function academy(w: Wall) {
  const width = w.width
  const corner = width < 4
  const river = width > 30
  const axes = corner
    ? [width / 2]
    : river
      ? [1.65, 6.43, 9.33, 12.23, 15.13, 19.92, 24.67, 27.56, 30.45, 33.34]
      : [2.28, 7.02, 9.93, 12.84, 15.75, 20.56]
  const bays = corner ? [0] : [0, 5]
  const heads = axes.map((_, i) => (bays.includes(i) ? 0.78 : 0.29))
  w.ledge(-0.06, width + 0.06, 7.61, 9.22, 0, 0.37, 0x534d48)
  for (const x of axes) {
    w.face(x - 0.52, x + 0.52, 7.94, 8.57, 0.39, 0x272726)
    for (let i = -2; i <= 2; i++)
      w.face(x + i * 0.18 - 0.02, x + i * 0.18 + 0.02, 7.94, 8.57, 0.42, zinc)
  }
  courses(
    w,
    axes,
    9.22,
    14.4,
    10.36,
    2.83,
    1.58,
    0xa18b72,
    ashlar,
    stone,
    transom,
    axes.map(() => 0.77),
  )
  for (const y of [15.45, 20.65]) {
    courses(w, axes, y - 1.05, y + 4.15, y, 3.04, 1.68, 0xab735a, brick, stone, transom, heads)
    for (const [i, x] of axes.entries()) {
      if (bays.includes(i)) {
        for (const side of [-1, 1]) pilaster(w, x + side * 1.17, y)
        w.face(x - 0.85, x + 0.85, y - 0.98, y - 0.14, 0.285, shadow)
        for (let j = -3; j <= 3; j++)
          w.ledge(x + j * 0.219 - 0.046, x + j * 0.219 + 0.046, y - 0.92, y - 0.15, 0.27, 0.43, stone)
      } else {
        w.ledge(x - 0.83, x + 0.83, y - 0.87, y - 0.16, 0.24, 0.33, stone)
        w.face(x - 0.65, x + 0.65, y - 0.7, y - 0.35, 0.34, 0x968069)
        w.face(x - 0.56, x + 0.56, y - 0.65, y - 0.42, 0.35, 0xb79b76)
      }
    }
  }
  for (const y of [9.25, 14.4, 19.6, 24.8]) stringCourse(w, y)
  w.face(0, width, 24.8, 26.15, 0.27, 0x9c896d, 0, 0.51)
  const brackets = Math.round(width / 0.84)
  for (let i = 0; i < brackets; i++) {
    const x = (width * (i + 0.5)) / brackets
    w.ledge(x - 0.13, x + 0.13, 24.95, 25.64, 0.24, 0.6, stone)
    w.ledge(x - 0.18, x + 0.18, 25.41, 25.69, 0.55, 0.78, light)
  }
  w.ledge(-0.2, width + 0.2, 25.64, 25.84, 0.19, 0.76, stone)
  w.ledge(-0.23, width + 0.23, 25.84, 26.03, 0.15, 0.93, light)
  const n = corner ? 2 : river ? 20 : 13
  const upper = Array.from({ length: n }, (_, i) => ((i + 0.5) * width) / n)
  courses(w, upper, 26.03, 28.49, 26.23, 1.95, 0.99, 0x51525b, slate, zinc, attic)
  w.ledge(-0.13, width + 0.13, 28.38, 28.59, -0.06, 0.53, zinc)
  w.ledge(-0.14, width + 0.14, 28.55, 28.64, 0, 0.59, 0x968e82)
  for (const x of [0, width]) w.ledge(x - 0.074, x + 0.074, 7.72, 26.02, -0.04, 0.39, 0x756659)
}

// Stepped line of narrow projecting bays to the south of Burgplatz 1.
export function offices(w: Wall, high: boolean) {
  const end = high ? 28.93 : 26.28
  const x = w.width * 0.5
  const sills = high ? [11.77, 15.17, 18.55, 21.94, 25.34] : [11.77, 15.17, 18.55, 21.94]
  const axes = [x]
  const color = high ? 0x785349 : 0x876155
  let bottom = 11.2
  for (const y of sills) {
    const top = y === sills.at(-1) ? end : bottom + 3.39
    courses(w, axes, bottom, top, y, 2.2, 1.92, color, brick, 0xcac0ad)
    bottom = top
  }
  w.ledge(-0.07, w.width + 0.07, end - 0.32, end, 0, 0.46, 0x827567)
  w.ledge(-0.09, w.width + 0.09, end - 0.08, end + 0.1, 0, 0.54, zinc)
  w.ledge(0, w.width, 10.97, 11.31, 0, 0.6, stone)
  w.window(x, 7.58, w.width - 0.79, 3.12, zinc, shop)
}
