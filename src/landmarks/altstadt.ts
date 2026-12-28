import { brick, glass, radial, TAU, warm, type Finish, type Masonry, type P } from './geometry'

const slate = 0x38414b
const gold = 0xd5a650
const dark = 0x26272a
const sandstone = 0xbc9a7d
const glazing = warm(glass(0x253346), ([,y]) => .045 + .13 * Math.max(0, 1-Math.abs(y-10)/6))

function arch(b: Masonry, [x, y, z]: P, a: number, width: number, h: number,
              finish: Finish, gothic = false) {
  const peak = gothic ? width * .89 : width / 2
  const shoulder = y + h - peak
  b.panel([x, (y + shoulder) / 2, z], a, width, shoulder - y, finish)
  const point = (j: number) => {
    const t = j / 4 - 1
    const u = gothic ? t * (2 - Math.abs(t)) : Math.sin(t * Math.PI / 2)
    return radial(x, shoulder + peak * (gothic ? 1 - Math.abs(t) : Math.cos(t * Math.PI / 2)), z, a, 0, u * width / 2)
  }
  for (let j = 0; j < 8; j++) b.tri([x, shoulder, z], point(j), point(j + 1), finish)
}

export function schlossturm(b: Masonry) {
  const cream = 0xe9d9bc
  const stone = 0xb37459
  const red = 0x914e39
  const white = 0xf0dfc8
  const angle = .12
  const octagon = (y: number, top: number, r: number, rt: number, f: Finish) => {
    b.ring(0, 0, y, r, top, rt, f, 8, angle - TAU/16, TAU, false)
  }
  b.drum(0, 0, -6, .48, 6.84, 0x887465, 48)
  const wash = warm(cream, ([x,y,z]) => {
    const pool = .5 + .5*Math.cos(4*Math.atan2(z,x)-.48)
    return -(.034 + .16*pool*pool) * (y < 8 ? 1 : .55)
  })
  b.ring(0, 0, .48, 6.72, 15.74, 6.62, wash, 48)
  for (const y of [5.1, 10.37, 15.44]) {
    b.drum(0, 0, y, y + .14, 6.78, 0x715548, 48)
    b.drum(0, 0, y + .14, y + .32, 6.87, sandstone, 48)
  }
  b.drum(0, 0, 15.74, 16, 6.87, white, 48)
  octagon(15.96, 21.3, 6.56, 6.56, wash)
  octagon(20.86, 21.21, 6.58, 6.95, red)
  octagon(21.21, 21.54, 6.95, 6.95, stone)
  octagon(21.54, 22.25, 6.92, 6.92, white)
  octagon(22.25, 26.55, 6.73, 6.73, warm(red, -.26))
  octagon(26.55, 27.1, 6.73, 6.76, cream)
  octagon(27.1, 27.4, 6.76, 7.19, red)
  octagon(27.4, 27.62, 7.19, 7.19, dark)
  octagon(27.62, 28.18, 7.19, 5.85, slate)
  octagon(28.18, 32.25, 5.85, .19, slate)
  b.drum(0, 0, 32.25, 33.65, .081, dark, 8)
  b.beam([-.85, 32.88, 0], [.86, 32.88, 0], .08, dark)
  // Ship-shaped weather vane above the museum.
  b.box(.07, 33.29, 0, 1.28, .18, .16, dark)
  b.beam([-.5, 33.5, 0], [-.3, 34.05, 0], .13, dark)
  b.beam([-.28, 33.99, 0], [.38, 33.65, 0], .29, dark)
  for (let j = 0; j < 8; j++) {
    const a = angle + j * TAU / 8
    const at = (r: number, y: number, t = 0) => radial(0, y, 0, a, r, t)
    for (const t of [-1.12, 1.12]) {
      // The simpler distant arch stands in for the glazed upper gallery.
      const gallery = ([,y]: P) => (.43 + .12*Math.cos(3*a + t*.35)) * (.56 + .18*(y-22.3))
      b.tier = 0
      arch(b, at(6.245, 22.32, t), a, 2.09, 3.92, stone)
      arch(b, at(6.275, 22.32, t), a, 1.76, 3.64, warm(dark, p => gallery(p)*.49))
      b.tier = 1
      arch(b, at(6.3, 22.38, t), a, 1.46, 3.35, warm(glass(0x253346), gallery))
      for (let k = 0; k < 4; k++)
        b.panel(at(6.335, 22.83 + k * .66, t), a, 1.65, .078, dark)
      b.panel(at(6.337, 23.97, t), a, .087, 3.2, dark)
      b.tier = 2
      for (const s of [-1, 1]) {
        const [px, , pz] = at(6.3, 0, t + s * .94)
        b.drum(px, pz, 22.31, 25.1, .104, red, 6)
        b.box(px, 24.96, pz, .32, .16, .33, stone, a)
      }
    }
    b.tier = 1
    const [px, , pz] = at(6.08, 0, 2.5)
    b.drum(px, pz, 16, 20.86, .24, white, 9)
    b.drum(px, pz, 20.51, 20.82, .37, sandstone, 9)
    b.drum(px, pz, 21.56, 22.22, .29, white, 8)
    b.beam(at(6.25, 22.18, 2.58), at(6.25, 27.14, 2.58), .29, stone)
    for (let k = 0; k < 4; k++)
      b.box(...at(6.12, 20.57, (k - 1.5) * 1.13), .25, .31, .23, sandstone, a)
    for (let floor = 0; floor < 4; floor++) {
      const base = [.64, 5.65, 10.92, 16.25][floor]
      const r = [6.74, 6.71, 6.68, 6.09][floor]
      if (j % 4 === 1 && floor === 0) {
        b.panel(at(r + .04, 2.1), a, 2.96, 4.2, red)
        b.panel(at(r + .08, 1.91), a, 2.27, 3.81, dark)
        b.box(...at(r, 4.1), .73, .24, 3.38, red, a)
      } else if (j % 2 === 0 && floor > 0) {
        b.panel(at(r, base + 1.7), a, 2.18, 3.59, sandstone)
        const lamp = floor === 2 ? .27 : floor === 1 && j === 4 ? .39 : .012
        b.panel(at(r + .037, base + 1.7), a, 1.83, 3.22,
          warm(dark, ([,y]) => lamp*(y < base + 1.7 ? .36 : 1)))
        b.panel(at(r + .061, base + 1.7), a, .21, 3.43, cream)
        b.panel(at(r + .062, base + 1.95), a, 1.99, .21, cream)
        b.box(...at(r, base - .17), .4, .18, 2.35, sandstone, a)
      } else {
        const h = floor === 0 ? 1.15 : 2.91
        b.panel(at(r, base + h), a, .58, 1.04, sandstone)
        b.panel(at(r + .03, base + h), a, .36, .78, dark)
      }
    }
  }
}

const naveWall = brick(0xa5664b)
const towerWall = warm(brick(0x976045), ([,y]) => -.018 - .109*Math.min(1,Math.max(0,y/36)))

function clock(b: Masonry, x: number, a: number) {
  const dial = warm(gold, -.82)
  b.roundel(radial(x, 40.1, 0, a, 5.64), a, 1.47, dial, 24)
  b.roundel(radial(x, 40.1, 0, a, 5.69), a, 1.34, 0x161b22, 24)
  for (let j = 0; j < 12; j++) {
    const t = j * TAU / 12
    b.panel(radial(x, 40.1 + 1.13 * Math.cos(t), 0, a, 5.72, 1.13 * Math.sin(t)), a, .105, .17, dial)
  }
  b.beam(radial(x, 40.1, 0, a, 5.73), radial(x, 39.44, 0, a, 5.73, .55), .1, dial)
  b.beam(radial(x, 40.1, 0, a, 5.73), radial(x, 39.25, 0, a, 5.73, -.67), .08, dial)
}

function steeple(b: Masonry, x: number) {
  b.box(x, -6, 0, 10.36, 44.12, 10.36, towerWall)
  for (const y of [1.1, 9.55, 17.93, 25.4, 32.4, 37.85])
    b.box(x, y, 0, 10.73, .29, 10.73, sandstone)
  b.box(x, 38.05, 0, 10.93, .44, 10.93, slate)
  for (let j = 0; j < 4; j++) {
    const a = TAU * j / 4
    const at = (r: number, y: number, t: number) => radial(x, y, 0, a, r, t)
    const [px, , pz] = at(4.44, 0, 4.44)
    b.box(px, 37.8, pz, 1.94, 1.85, 1.94, slate)
    b.ring(px, pz, 39.65, 1.36, 45.4, .065, slate, 8, 0, TAU, false)
    b.drum(px, pz, 45.35, 45.68, .105, gold, 6)
    b.box(...at(5.33, 38.2, 0), .54, 3.37, 3.28, slate, a)
    b.tri(at(5.59, 41.55, -1.65), at(5.59, 43.1, 0), at(5.59, 41.55, 1.65), slate)
    clock(b, x, a)
    for (const t of [-2.84, -.01, 2.84]) {
      arch(b, at(5.2, 33.3, t), a, 2.16, 4.03, warm(sandstone, -.21), true)
      arch(b, at(5.24, 33.32, t), a, 1.72, 3.72, dark, true)
      b.tier = 1
      b.panel(at(5.29, 34.78, t), a, .18, 2.9, sandstone)
      for (let k = 0; k < 7; k++) b.panel(at(5.27, 33.5 + .31 * k, t), a, 1.69, .066, 0x79594b)
      b.tier = 0
    }
    b.tier = 1
    for (const t of [-4.6, -1.49, 1.49, 4.6]) {
      b.box(...at(5.2, 0, t), .38, 32.45, .34, towerWall, a)
      for (const y of [9.58, 17.98, 25.53]) {
        arch(b, at(5.2, y + .44, t * .63), a, 1.71, 5.38, 0x754533, true)
        arch(b, at(5.24, y + .44, t * .63), a, 1.4, 5, towerWall, true)
      }
    }
    b.tier = 0
  }
  arch(b, [x - 5.44, 0, 0], Math.PI, 5.3, 8.29, sandstone, true)
  arch(b, [x - 5.47, 0, 0], Math.PI, 4.13, 7.48, dark, true)
  b.tier = 1
  arch(b, [x - 5.51, 0, 0], Math.PI, 3.78, 7.09, 0x895f49, true)
  arch(b, [x - 5.54, 0, 0], Math.PI, 3.31, 6.46, 0x3c3029, true)
  b.box(x - 5.61, 0, 0, .13, 4.31, .12, dark)
  b.box(x - 5.61, 4.22, 0, .18, .16, 3.64, sandstone)
  b.roundel([x - 5.65, 5.16, 0], Math.PI, .61, 0x8c704e)
  b.roundel([x - 5.68, 5.16, 0], Math.PI, .48, dark)
  for (const sign of [-1, 1]) {
    b.drum(x - 5.41, sign * 2.26, 0, 3.92, .23, sandstone, 8)
    b.drum(x - 5.41, sign * 2.26, 3.79, 4.12, .38, sandstone, 8)
    b.box(x - 5.69, 1.47, sign * .24, .12, .53, .059, gold)
  }
  b.tier = 0

  // Rotate each octagonal course and bow the centreline independently.
  const hoop = (t: number) => {
    const r = 5.89 * (1 - t) ** 1.24 + .38
    const cx = x + 1.9 * Math.sin(t * Math.PI) - .59 * t
    const cz = -1.37 * Math.sin(t * 5.1) - .72 * t
    return Array.from({ length: 8 }, (_, j) =>
      radial(cx, 38.41 + 32.92 * t, cz, (j + .5) * TAU / 8 + 1.34 * t ** 1.45, r))
  }
  let lower = hoop(0)
  for (let k = 1; k <= 18; k++) {
    const upper = hoop(k / 18)
    for (let j = 0; j < 8; j++) {
      const next = (j + 1) % 8
      b.quad(lower[j], upper[j], upper[next], lower[next], j % 2 ? slate : 0x414a53)
      b.tier = 1
      b.beam(lower[j], upper[j], .086, 0x677277)
      b.tier = 0
    }
    lower = upper
  }
  for (let j = 0; j < 4; j++) {
    const [px, , pz] = radial(x + .35, 0, .37, j * TAU / 4 + .67, 1.15)
    b.ring(px, pz, 61.55, .73, 67.7, .055, slate, 6)
    b.drum(px, pz, 67.7, 68.16, .082, gold, 6)
  }
  const capX = x - .59
  b.drum(capX, .55, 71.19, 72.16, .42, 0x759c8d, 8)
  b.drum(capX, .55, 72.16, 75, .094, gold, 6)
  b.box(capX, 73.75, .55, .13, .14, 2.35, gold)
  b.box(capX, 73.76, .55, 2.35, .14, .13, gold)
}

function chapel(b: Masonry) {
  // Two-storey annex along the south side of the choir.
  const south = TAU / 4
  b.box(9.2, 0, 16.4, 12.6, 14.19, 7.4, naveWall)
  for (const y of [1.35, 7.16, 14.03])
    b.box(9.2, y, 16.4, 12.85, .21, 7.61, sandstone)
  for (const side of [-1, 1]) {
    const x = 9.2 + side * 6.47
    const eave: P = [x, 14.24, 20.43]
    const ridge: P = [9.2, 20.61, 20.43]
    const inner: P = [x, 14.24, 8.7]
    const crown: P = [9.2, 20.61, 8.7]
    if (side > 0) b.quad(inner, crown, ridge, eave, slate)
    else b.quad(eave, ridge, crown, inner, slate)
    b.beam(eave, ridge, .24, sandstone)
  }
  b.tri([15.49, 14.21, 20.11], [9.2, 20.61, 20.11], [2.91, 14.21, 20.11], naveWall)
  for (let k = 0; k < 3; k++) {
    const x = 5 + 4.2 * k
    b.box(x - 2, 0, 20.07, .64, 13.99, 1.04, towerWall)
    for (const y of [1.72, 7.61]) {
      arch(b, [x, y, 20.15], south, 2.95, 5.01, sandstone, true)
      arch(b, [x, y + .15, 20.18], south, 2.52, 4.59, glazing, true)
      b.panel([x, y + 2.04, 20.21], south, .17, 3.81, sandstone)
    }
  }
  b.drum(2.28, 16.15, 0, 14.49, 1.98, towerWall, 10)
  b.disk(2.28, 16.15, 14.49, 2.17, slate, 10, 0, true)
  b.ring(2.28, 16.15, 14.49, 2.17, 19.46, .06, slate, 10, 0, TAU, false)
}

export function lambertus(b: Masonry) {
  b.box(-3.9, -6, 0, 33.2, 24.3, 26, naveWall)
  b.box(-3.9, 17.99, 0, 33.81, .48, 26.78, sandstone)
  const end = (x: number): P[] => [[x, 18.39, -13.49], [x, 28.34, 0], [x, 18.39, 13.49]]
  const west = end(-21), east = end(13)
  b.tri(west[2], west[1], west[0], naveWall)
  b.tri(east[0], east[1], east[2], naveWall)
  b.box(-4, 28.17, 0, 34.44, .31, .49, slate)
  for (const sign of [-1, 1]) {
    const side = sign * Math.PI / 2
    const z = sign * 13.04
    const edge = sign < 0 ? 0 : 2
    if (sign < 0) b.quad(west[edge], west[1], east[1], east[edge], slate)
    else b.quad(east[edge], east[1], west[1], west[edge], slate)
    arch(b, [-20.57, 4.53, sign * 9.17], Math.PI, 3.48, 11.84, sandstone, true)
    arch(b, [-20.61, 4.69, sign * 9.17], Math.PI, 3.08, 11.32, glazing, true)
    b.panel([-20.66, 9.54, sign * 9.17], Math.PI, .16, 9.7, sandstone)
    b.beam(west[edge], west[1], .23, sandstone)
    b.box(-4.11, 1.49, z, 32.92, .22, .58, sandstone)
    for (let j = 0; j <= 5; j++) {
      const x = -20.31 + 6.56 * j
      b.box(x, 0, z, .92, 17.9, 1.88, towerWall)
      b.box(x, 7.48, z, 1.08, .3, 2.03, sandstone)
      if (j === 5) continue
      arch(b, [x + 3.28, 4.6, z], side, 4.23, 12.28, sandstone, true)
      arch(b, [x + 3.28, 4.91, z + .04 * sign], side, 3.65, 11.46, glazing, true)
      b.tier = 1
      for (const offset of [-.62, .62])
        b.panel([x + 3.28 + offset, 9.54, z + .09 * sign], side, .17, 9.27, sandstone)
      b.panel([x + 3.28, 8.33, z + .09 * sign], side, 3.71, .18, sandstone)
      const roseZ = z + .13 * sign
      b.roundel([x + 3.28, 14.75, roseZ], side, .86, sandstone)
      b.roundel([x + 3.28, 14.75, roseZ + sign * .03], side, .66, glazing)
      b.tier = 2
      for (let row = 0; row < 7; row++)
        b.panel([x + 3.28, 5.73 + 1.16 * row, z + .078 * sign], side, 3.64, .066, dark)
      b.tier = 0
    }
  }
  // Polygonal ambulatory and hipped roof at the eastern end.
  b.ring(12.45, 0, -6, 13.32, 18.37, 13.32, naveWall, 10, -TAU/20, TAU, false)
  b.disk(12.45, 0, 18.37, 13.7, slate, 10, -TAU/20, true)
  b.ring(12.45, 0, 18.37, 13.7, 28.35, .53, slate, 10, -TAU/20, TAU, false)
  b.disk(12.45, 0, 28.35, .53, slate, 10, -TAU/20)
  for (let j = -2; j <= 2; j++) {
    const a = j * TAU / 10
    arch(b, radial(12.45, 4.68, 0, a, 12.71), a, 3.1, 11.17, glazing, true)
    b.panel(radial(12.45, 9.34, 0, a, 12.75), a, .15, 9.32, sandstone)
    b.box(...radial(12.45, 0, 0, a + TAU/20, 13.42), 1.36, 18.27, .88, towerWall, a + TAU/20)
  }
  b.drum(4.8, 0, 27.3, 30.75, 1.25, dark, 8)
  b.disk(4.8, 0, 30.75, 1.69, slate, 8, 0, true)
  b.ring(4.8, 0, 30.75, 1.69, 35.22, .06, slate, 8, 0, TAU, false)
  chapel(b)
  steeple(b, -22.45)
}
