import { stroll } from './visitors'
import { walk } from './paving'
import { Frame, type Block, type Point, white, tau } from './mesh'
import { print } from './print'
import { bin, iron, planter, seat, sign, zinc } from './street'

const bronze = 0x5c5145
const glass = 0x29404c
const base = 9.4

/** The existing Landtag has two fan-shaped wings (landmarks/civic.ts).
 * Follow the actual chords, not a circular offset that sinks into the corners.
 * Local +Z points into daylight. No new roof or independent building shell. */
function cladding(f: Frame, width: number) {
  const n = Math.max(1, Math.round(width / 7))
  for (let i = 0; i < n; i++)
    for (let row = 0; row < 7; row++) {
      f.panel(
        width * ((i + 0.5) / n - 0.5),
        -1.125 + row * 3.47,
        0.026,
        width / n,
        3.47,
        white,
        print.stone,
        row ? 1 : 0.64,
      )
    }
  f.box(0, 21.32, 0.031, width + 0.054, 0.166, 0.117, bronze)
  f.box(0, 21.445, 0.012, width + 0.089, 0.083, 0.194, 0x9ca99e)
  f.box(0, 1.53, 0.042, width, 0.118, 0.089, 0x91806c)
}

function slit(f: Frame, x: number, start: number, h: number, w: number) {
  f.box(x, start + h / 2, 0.081, w + 0.21, h + 0.185, 0.137, bronze)
  f.panel(x, start + h / 2, 0.158, w, h, glass, undefined, 0.54)
  f.box(x, start + 0.036, 0.153, w + 0.28, 0.08, 0.23, zinc)
  for (let v = 2.98; v < h; v += 3.55) f.box(x, start + v, 0.2, w, 0.064, 0.1, iron)
  f.box(x, start + h / 2, 0.19, 0.037, h, 0.072, 0x8e826b)
}

function wing(b: Block, from: number, to: number, first: boolean) {
  const step = (to - from) / 27
  const turn = first ? from : to
  const side = first ? -1 : 1
  const along = new Frame(b, [-447, base, 1256], turn)
  const wall = along.shift((65.4 + 45.74) / 2, 0, 0, first ? Math.PI : 0)
  cladding(wall, 65.4 - 45.74)
  // Recessed stairwell strips and weather ledges, staggered with the landings.
  slit(wall, -4.43 * side, 3.35, 17.92, 1.7)
  slit(wall, 2.38 * side, 10.43, 10.84, 1.52)
  if (!first) {
    // Bronze visitor plaque with individually supported edges.
    wall.box(4.68, 4.14, 0.136, 4.82, 1.53, 0.174, 0xa88c61)
    wall.panel(4.68, 4.14, 0.23, 4.658, 1.41, white, print.landtag)
    wall.box(4.68, 4.946, 0.22, 4.986, 0.081, 0.404, bronze)
  }
  for (const [x, y] of [
    [-1.43, 5.6],
    [5.3, 14.22],
  ]) {
    const vent = wall.shift(x * side, y, 0)
    vent.box(0, 0, 0.087, 1.73, 0.86, 0.125, iron)
    b.level = 1
    for (let i = -3; i <= 3; i++) vent.box(0, i * 0.104, 0.176, 1.672, 0.042, 0.124, 0x786952)
    b.level = 0
  }
  const front = (j: number, r: number) => {
    const a = from + step * (j + 0.5)
    return new Frame(b, [-447, base, 1256], a).shift(r * Math.cos(step * 0.5), 0, 0, -Math.PI / 2)
  }
  for (const j of first ? [0, 9] : [18, 26]) {
    const face = front(j, 65.4)
    const w = 2 * 65.4 * Math.sin(step * 0.5)
    cladding(face, w)
    // Short returns at both ends of each window band, exposed below the overhang.
    for (const direction of [-1, 1]) {
      if ((j === 0 && direction < 0) || (j === 26 && direction > 0)) continue
      const angle = from + step * (direction > 0 ? j + 1 : j)
      const end = new Frame(b, [-447, base, 1256], angle).shift(62.7, 0, 0, direction > 0 ? 0 : Math.PI)
      for (let k = 0; k < 3; k++) end.panel(0, -0.17 + 3.46 * k, 0.025, 5.4, 3.46, white, print.stone)
      end.box(0, 1.53, 0.042, 5.4, 0.118, 0.089, 0x91806c)
      const vent = end.shift(0.39, 3.75, 0.115)
      vent.box(0, 0, 0, 1.381, 0.756, 0.106, iron)
      b.level = 1
      for (let i = -2; i <= 2; i++) vent.box(0, 0.134 * i, 0.09, 1.32, 0.051, 0.157, bronze)
      b.level = 0
    }
    // Open the joint just around the tall existing glazing.
    slit(face, 0, 7.04, 12.62, 0.82)
    face.box(0, 2.967, 0.096, 1.67, 0.536, 0.091, 0x6a695b)
    face.panel(0, 2.967, 0.149, 1.59, 0.333, white, print.parliament)
  }
  for (let j = first ? 1 : 19; j < (first ? 9 : 26); j++) {
    const f = front(j, 60)
    const w = 2 * 60 * Math.sin(step * 0.5)
    // Match the projecting panels in the landmark. The frame overlaps their edge by 2 cm.
    for (const s of [-1, 1]) f.box(s * 1.168, 4.65, 0.079, 0.081, 5.68, 0.176, bronze)
    for (const h of [1.84, 4.75, 7.45]) f.box(0, h, 0.082, 2.39, 0.093, 0.162, zinc)
    f.box(0, 4.65, 0.073, 0.047, 5.55, 0.125, iron)
    f.box(0, 1.749, 0.168, 2.56, 0.126, 0.354, 0x877966)
    for (const s of [-1, 1]) f.panel(s * (w / 4 + 0.601), 4.78, 0.036, w * 0.5 - 1.205, 7.254, 0xe5d5c2)
  }
}

function colours(f: Frame, national: boolean) {
  const height = 9.6
  f.drum(0, -0.32, 0, 0.175, 0.64, zinc)
  f.drum(0, 0.27, 0, 0.066, height - 0.27, 0xb0b9bb, 8, 0.041)
  f.drum(0, height, 0, 0.066, 0.089, bronze, 8)
  const palette = national ? [0x21242a, 0xb51926, 0xf5bd36] : [0x178053, 0xf7f5e9, 0xc72031]
  const at = (i: number, j: number): Point => {
    const u = i / 16,
      v = j / 3
    return f.p(
      u * 3.14,
      height - 0.18 - v * 1.94 - 0.45 * u + 0.13 * u * Math.sin(10 * u + v),
      u * (0.24 * Math.sin(tau * u * 1.54 + v * 0.78) + 0.08 * Math.sin(26 * u)),
    )
  }
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 16; i++) {
      f.block.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), palette[j])
    }
}

export function parliament(b: Block) {
  walk(b, 1961, 2004, 5.386)
  walk(b, 2008, 2057, -5.015)
  wing(b, 1.65, 3.29, true)
  wing(b, -0.74, 1.27, false)
  for (const [i, s] of [1976, 1982, 1988].entries()) colours(b.at(s, -9.6, 0.89), i === 1)
  sign(b.at(1971, -4.38, 1.74), print.parliament)
  for (const s of [1954, 1965, 1982, 1992]) planter(b.at(s, -5.24), 5.63, 0.93, true)
  for (const s of [1968, 1988, 1998]) seat(b.at(s, 4.53, Math.PI))
  stroll(b, 1971, 1985, 3.89, 0.045)
  bin(b.at(1995.5, 4.59))
  for (const s of [2012, 2016, 2020]) {
    const f = b.at(s, -4.15)
    f.drum(0, -0.27, 0, 0.104, 1.069, zinc)
    f.drum(0, 0.716, 0, 0.105, 0.041, iron)
  }
  for (const s of [2033, 2046, 2057]) planter(b.at(s, 4.56), 3.49, 0.78, true)
  for (const s of [2042, 2052]) seat(b.at(s, -4.84), true)
}
