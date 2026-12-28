import type { Street } from '../twin/facades'
import { brick, render, sash, shop, transom, type Edge, type Wall } from '../twin/relief'

const shell = 0xe6ddca,
  chalk = 0xece7db,
  zinc = 0x5b5751
type Front = [
  edge: Edge,
  base: number,
  eaves: number,
  tint: number,
  levels: number,
  bays: number,
  display: number,
]

/** Survey of the walls on the approach to the square. Coordinates are the ends
 * of the individual LoD2 facets, ordered left to right as seen from outside.
 * Keep blind gables and walls occluded in the oblique imagery untouched. */
const elevations: Front[] = [
  [[6317.6, -763.61, 6300.77, -763.64], 29.84, 39.45, 0xcabaae, 2, 5, 0],
  [[6335.84, -763.59, 6317.6, -763.61], 29.84, 39.45, 0xe6d9c4, 2, 5, 0],
  [[6331.65, -781.99, 6339.69, -782.52], 29.93, 38.02, 0xe6dccc, 2, 3, 2],
  [[6349.37, -763.48, 6335.84, -763.5], 29.74, 39.43, 0xcfbeac, 2, 4, 0],
  [[6339.32, -782.93, 6347.05, -783.55], 29.8, 41.91, 0xf4e8d2, 3, 3, 2],
  [[6351.63, -783.82, 6364.51, -784.82], 29.56, 41.51, 0xece2d2, 3, 3, 0],
  [[6366.76, -784.58, 6375.57, -785.26], 29.47, 40.63, 0xe5dac7, 3, 3, 2],
  [[6378.74, -763.46, 6366.15, -763.23], 29.15, 39.19, 0xc1ada0, 2, 5, 0],
  [[6375.57, -785.26, 6374.03, -805.2], 29.47, 40.63, 0xe5dac7, 3, 5, 4],
  [[6387.76, -776.29, 6390.16, -759.32], 29.57, 38.06, 0x927c74, 3, 6, 3],
  [[6385.15, -791.83, 6395.07, -791.96], 29.52, 36.39, 0xb96c51, 2, 3, 2],
  [[6398.83, -777.87, 6387.76, -776.29], 29.57, 38.06, 0x977e6f, 3, 3, 0],
  [[6395.07, -791.96, 6403.22, -792.07], 29.52, 36.39, 0x826861, 2, 3, 2],
  [[6423.5, -806.78, 6423.79, -821.32], 30.72, 36.83, 0x9b8270, 2, 5, 0],
]

function facade(w: Wall, [, base, top, color, floors, count, display]: Front) {
  const high = (top - base) / floors
  const bay = w.width / count
  const stone = color < 0xb00000
  const trim = stone ? chalk : zinc
  w.face(0, w.width, base - 0.8, top, 0.102, color, stone ? brick : render)
  w.ledge(0, w.width, base - 1, base + 0.38, 0, 0.18, 0x716b64)
  w.ledge(0, w.width, top - 0.19, top, 0, 0.42, zinc)
  for (let f = 0; f < floors; f++) {
    const y = base + high * f
    if (!f && display) {
      const width = w.width / display
      for (let k = 0; k < display; k++) {
        const x = width * (k + 0.5)
        w.window(x, y + 0.31, width - 0.43, high - 0.88, zinc, shop)
      }
      w.ledge(0, w.width, y + high - 0.54, y + high - 0.15, 0, 0.39, stone ? 0x4f645d : shell)
      w.ledge(0, w.width, y + high - 0.18, y + high - 0.05, 0, 0.62, zinc)
      continue
    }
    for (let k = 0; k < count; k++) {
      const door = !f && k === Math.floor(count / 2)
      const width = door ? Math.min(1.76, bay * 0.68) : Math.min(1.52, bay * 0.49)
      const height = door ? Math.min(3, high - 0.57) : Math.min(2.33, high * 0.55)
      const x = (k + 0.5) * bay
      const sill = door ? base + 0.03 : y + high * 0.22
      w.window(
        x,
        sill,
        width,
        height,
        trim,
        door ? shop : f === 1 ? transom : sash,
        0,
        high > 4 ? 0.31 : 0,
      )
      w.ledge(x - width / 2 - 0.11, x + width / 2 + 0.11, sill - 0.12, sill, 0.16, 0.44, trim)
    }
    if (f) w.ledge(0, w.width, y - 0.04, y + 0.09, 0, 0.21, stone ? zinc : shell)
  }
}

export const oldTown: Street = {
  name: 'Gerresheim · Fassaden am Flachsmarkt',
  walls: elevations.map((row) => ({ edge: row[0], decorate: (w) => facade(w, row) })),
}
