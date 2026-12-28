import { type Frame, white } from '../am-strom/mesh'
import {
  course,
  ember,
  face,
  fired,
  level,
  pale,
  quad,
  red,
  reveal,
  spandrel,
  type Yard,
} from './masonry'
import { height } from './site'
import { tile } from './surfaces'

// Brick corbels are wider at the top. They carry the gallery floor, then the
// projecting parapet. Separate pieces keep the narrow gaps visible from below.
function brackets(wall: Frame) {
  for (const x of [-1.89, -0.63, 0.63, 1.89]) {
    const f = wall.shift(x, 0, 3.14)
    for (const [y, bottom, top, d1, d2] of [
      [34.13, 0.37, 0.45, 0.028, 0.4],
      [34.84, 0.45, 0.61, 0.4, 0.85],
    ]) {
      const h = y + 0.71
      quad(
        f,
        [-bottom / 2, y, d1],
        [bottom / 2, y, d1],
        [top / 2, h, d2],
        [-top / 2, h, d2],
        fired,
        0.42,
      )
      for (const s of [-1, 1])
        quad(
          f,
          [(s * bottom) / 2, y, 0],
          [(s * bottom) / 2, y, d1],
          [(s * top) / 2, h, d2],
          [(s * top) / 2, h, 0],
          ember,
          0.61,
        )
    }
  }
}

function gallery(yard: Yard, i: number) {
  const b = face(yard.brick, i),
    t = face(yard.trim, i)
  const o = { bottom: 36.91, r: 2.79, spring: 39.63, rise: 1.04, steps: 6 }
  level(yard, 0)
  b.box(0, 36.57, 3.63, 6.46, 1.15, 0.62, fired)
  b.box(0, 37.18, 3.64, 6.61, 0.14, 0.81, ember)
  spandrel(b.shift(0, 0, 3.28), o, 41.59, red)
  spandrel(b.shift(0, 0, 2.77), o, 41.59, ember)
  reveal(b.shift(0, 0, 3.28), o, [
    [0, 0, red],
    [0.08, -0.24, fired],
    [0, -0.51, ember],
  ])
  // Four miniature keep-like shafts frame the open view.
  const corner = b.shift(3.21, 0, 3.21)
  corner.drum(0, 32.96, 0, 0.135, 2.47, fired, 8, 0.64)
  corner.drum(0, 35.42, 0, 0.578, 8.52, red, 8, 0.515)
  corner.drum(0, 43.91, 0, 0.59, 2.05, fired, 8, 0.035)
  level(yard, 1)
  brackets(b)
  for (const y of [34.3, 35.48, 36.88, 41.36, 43.87]) corner.drum(0, y, 0, 0.657, 0.152, fired, 8, 0.66)
  for (const s of [-1, 1]) {
    t.panel(s * 2.23, 40.55, 3.305, 0.48, 0.56, white, tile.quatrefoil)
    t.panel(s * 3.21, 39.12, 3.836, 0.2, 3.53, pale)
    b.box(s * 3.21, 39.12, 3.747, 0.29, 3.68, 0.112, fired)
    for (let k = 0; k < 3; k++)
      t.panel(s * (k + 0.5) * 0.8, 36.57, 3.953, 0.79, 0.78, white, tile.quatrefoil)
  }
  reveal(b.shift(0, 0, 3.31), { ...o, bottom: 39.39 }, [
    [0, -0.09, ember],
    [0, 0.115, fired],
    [-0.13, 0.118, red],
    [-0.13, -0.055, ember],
  ])
  b.box(0, 41.52, 3.23, 6.51, 0.18, 0.55, fired)
  for (let k = -4; k <= 4; k++) t.panel(k * 0.58, 41.213, 3.32, 0.56, 0.27, white, tile.lattice)

  // Zinc safety grille. Space the uprights further apart than the original
  // so the distant gallery stays open at screen resolutions used on a ride.
  level(yard, 2)
  const grey = 0x868888
  for (let k = -10; k <= 10; k++) {
    const x = k * 0.24
    t.rod([x, 37.17, 4.027], [x, 39.58, 4.027], 0.017, grey)
    t.rod([x, 39.58, 4.027], [x, 40.55 - (0.105 * k * k) / 10, 3.23], 0.017, grey)
  }
  for (const y of [37.32, 39.57]) t.rod([-2.63, y, 4.028], [2.63, y, 4.028], 0.035, grey)
}

function gable(yard: Yard, i: number) {
  const b = face(yard.brick, i, 3.25),
    t = face(yard.trim, i, 3.27)
  level(yard, 0)
  b.block.tri(b.p(-2.87, 41.52, 0), b.p(2.87, 41.52, 0), b.p(0, 47.51, 0), red)
  b.box(0, 44.54, -0.055, 1.06, 5.97, 0.45, fired)
  for (const s of [-1, 1]) {
    quad(
      b,
      [s * 2.87, 41.52, 0.04],
      [0, 47.51, 0.04],
      [0, 47.51, -3.29],
      [s * 2.87, 41.52, -3.29],
      fired,
      0.76,
    )
  }
  level(yard, 1)
  b.box(0, 47.49, -0.05, 1.32, 0.18, 0.59, fired)
  for (const k of [-1, 0, 1]) b.box(k * 0.47, 47.72, -0.06, 0.273, 0.36, 0.51, red)
  t.panel(0, 44.68, 0.18, 0.43, 4.11, 0x522d26)
  t.panel(0, 44.68, 0.2, 0.24, 3.85, pale)
  for (const s of [-1, 1]) {
    for (const x of [0.87, 1.53]) {
      const h = x < 1 ? 3.11 : 1.8
      b.box(s * x, 41.74 + h / 2, 0.006, 0.5, h + 0.13, 0.165, ember)
      t.panel(s * x, 41.74 + h / 2, 0.08, 0.28, h, pale)
    }
    b.box(0.49 * s, 44.69, 0.13, 0.14, 4.89, 0.27, red)
    level(yard, 2)
    for (let j = 0; j < 7; j++) {
      b.box(s * (2.5 - j * 0.298), 42.04 + j * 0.626, 0.04, 0.32, 0.3, 0.44, fired)
    }
    level(yard, 1)
  }
}

export function belvedere(yard: Yard) {
  const { brick: b, trim: t } = yard
  level(yard, 0)
  course(b, 35.49, 35.96, 4.03, 4.06, fired, 0.77)
  b.box(0, 35.96, 0, 8.1, 0.08, 8.1, ember)
  b.box(0, 41.61, 0, 6.51, 0.24, 6.51, ember)
  for (let i = 0; i < 4; i++) {
    gallery(yard, i)
    gable(yard, i)
  }
  level(yard, 0)
  // The roof is a single steep masonry cone, rising behind four stepped gables.
  b.drum(0, 42.22, 0, 3.12, 12.16, red, 24, 0.136)
  t.drum(0, 54.32, 0, 0.196, 0.24, 0xad8750, 8, 0.146)
  t.drum(0, 54.55, 0, 0.079, height - 54.55, 0x704534, 8, 0.01)
  level(yard, 1)
  for (let i = 0; i < 4; i++) {
    const f = face(t, i)
    // Sloping oculus, with rim projecting beyond the conical wall.
    const point = (r: number, j: number, z: number) => {
      const a = (j * Math.PI) / 8,
        y = r * Math.sin(a)
      return f.p(r * Math.cos(a), 50.31 + y, 1.19 - 0.247 * y + z)
    }
    for (let j = 0; j < 16; j++) {
      f.block.tri(point(0, 0, 0.06), point(0.388, j, 0.06), point(0.388, j + 1, 0.06), 0x241e24)
      f.block.quad(
        point(0.388, j, 0.06),
        point(0.514, j, 0.117),
        point(0.514, j + 1, 0.117),
        point(0.388, j + 1, 0.06),
        0xb6744c,
      )
      f.block.quad(
        point(0.514, j, -0.15),
        point(0.514, j, 0.117),
        point(0.514, j + 1, 0.117),
        point(0.514, j + 1, -0.15),
        0x8e4a36,
      )
    }
  }
}
