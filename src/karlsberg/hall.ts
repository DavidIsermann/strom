import { white } from '../am-strom/mesh'
import {
  course,
  ember,
  face,
  fired,
  iron,
  level,
  pale,
  pane,
  pyramid,
  quad,
  red,
  reveal,
  slit,
  spandrel,
  type Yard,
} from './masonry'
import { tile } from './surfaces'

// The four deeply splayed openings belong to the same hall. Only the
// north-eastern one is a gate. The others have three lights and two oculi.
function archway(yard: Yard, i: number) {
  const front = i === 0
  const wall = face(yard.brick, i, 5.04),
    metal = face(yard.trim, i, 4.14)
  const o = { bottom: 3.5, r: 2.86, spring: 7.18, rise: 3.42, steps: 6 }
  level(yard, 0)
  spandrel(wall, o, 11.44, red)
  for (const sign of [-1, 1]) {
    const x = sign * 3.06
    wall.panel(x, 7.47, 0, 0.4, 7.94, fired, undefined, 0.54)
  }
  reveal(wall, o, [
    [0, 0, red],
    [0.78, -0.9, ember],
  ])
  if (!front) {
    pane(metal, { ...o, r: 2.095, rise: 2.66 }, 0x352725)
  } else {
    // Recessed entrance screen and a second arch in the shadow of the vault.
    pane(metal.shift(0, 0, -1.16), { ...o, r: 2.38, rise: 2.94 }, 0x211c20)
  }

  level(yard, 1)
  // Four concentric orders of moulded brick, set out from the splay.
  for (let j = 0; j < 4; j++) {
    if (j > 0) level(yard, 2)
    const d = j * 0.19
    reveal(wall, o, [
      [d, 0.014 - d * 1.12, fired],
      [d + 0.115, 0.019 - d * 1.12, j % 2 ? fired : red],
      [d + 0.14, -0.138 - d * 1.12, ember],
    ])
  }
  level(yard, 1)
  if (front) {
    level(yard, 2)
    for (let k = -8; k <= 8; k++) metal.rod([k * 0.242, 3.54, 0.02], [k * 0.242, 7.1, 0.02], 0.029, iron)
    for (const y of [3.7, 5.44, 6.83]) metal.box(0, y, 0.035, 4.23, 0.063, 0.071, iron)
    // Recessed marble figure and folded cloak. Two bronze lights beside
    // the plinth pick out the depth of the vault in the evening.
    const marble = 0xcfc1ae,
      fold = 0x9b9088
    metal.box(0, 4.07, -0.82, 1.34, 1.15, 0.88, 0x897972)
    metal.box(0, 4.64, -0.82, 1.47, 0.125, 0.96, pale)
    metal.box(0, 4.76, -0.81, 1.29, 0.129, 0.86, marble)
    metal.drum(0, 4.81, -0.77, 0.454, 1.68, fold, 9, 0.315)
    metal.drum(0, 6.12, -0.77, 0.32, 0.49, marble, 9, 0.441)
    metal.drum(0, 6.61, -0.77, 0.446, 0.173, pale, 9, 0.178)
    metal.drum(0, 6.773, -0.77, 0.143, 0.371, marble, 8, 0.183)
    metal.drum(0, 7.127, -0.77, 0.21, 0.157, pale, 8, 0.042)
    for (const s of [-1, 1]) {
      metal.rod([0.39 * s, 6.61, -0.73], [0.518 * s, 6.09, -0.62], 0.119, marble, 6)
      metal.rod([0.509 * s, 6.12, -0.62], [0.35 * s, 5.75, -0.49], 0.097, pale, 6)
      metal.rod([0.187 * s, 5.66, -0.491], [0.223 * s, 4.81, -0.39], 0.094, marble, 6)
      metal.drum(1.59 * s, 3.54, -0.58, 0.089, 2.01, 0x826349, 6, 0.053)
      metal.drum(1.59 * s, 5.48, -0.58, 0.107, 0.194, 0xb18a54, 8, 0.224)
      face(yard.bulbs, 0, 3.56).drum(1.59 * s, 5.67, 0, 0.097, 0.31, 0xffd798, 6, 0.029)
      for (let j = 0; j < 4; j++)
        metal.rod(
          [s * 0.09, 7.14, 0.017],
          [s * (0.312 + j * 0.485), 9.24 - 0.48 * j, 0.017],
          0.023,
          iron,
          4,
        )
    }
  } else {
    const glass = face(yard.glass, i, 4.17)
    metal.box(0, 4.04, 0.025, 4.16, 1.08, 0.14, 0x6e3529)
    for (const k of [-1, 0, 1]) {
      const x = k * 1.355,
        r = k ? 0.53 : 0.69
      const light = { r, spring: k ? 6.6 : 8.06, rise: k ? 0.83 : 1.55, bottom: 4.59 }
      pane(glass.shift(x, 0, 0), light, k ? 0x655044 : 0x857663)
      reveal(metal.shift(x, 0, 0), light, [
        [0, 0.03, iron],
        [0, 0.2, 0x683629],
        [-0.1, 0.215, 0xbb6a4e],
      ])
      if (k) {
        const ox = k * 1.23
        const ring = (j: number, r: number, z: number) =>
          metal.p(ox + r * Math.cos((j * Math.PI) / 6), 7.91 + r * Math.sin((j * Math.PI) / 6), z)
        for (let j = 0; j < 12; j++) {
          metal.block.quad(
            ring(j, 0.46, 0.128),
            ring(j + 1, 0.46, 0.128),
            ring(j + 1, 0.345, 0.13),
            ring(j, 0.345, 0.13),
            0xbe744d,
          )
          metal.block.tri(ring(j, 0.345, 0.025), ring(j + 1, 0.345, 0.025), ring(0, 0, 0.025), 0x51433b)
        }
      }
    }
    level(yard, 2)
    for (let j = 0; j < 5; j++)
      metal.box(0, 4.9 + j * 0.63, 0.066, j < 4 ? 4.12 : 1.46, 0.052, 0.04, iron)
    for (let j = -4; j <= 4; j++) metal.box(j * 0.44, 5.7, 0.07, 0.027, 2.26, 0.04, iron)
  }
  level(yard, 2)
  for (const s of [-1, 1]) {
    const x = s * 2.35
    metal.block.tri(
      wall.p(x - 0.35, 10.48, 0.03),
      wall.p(x, 9.81, 0.03),
      wall.p(x + 0.35, 10.48, 0.03),
      pale,
    )
  }
}

function turret(yard: Yard, i: number) {
  const brick = face(yard.brick, i).shift(4.41, 0, 4.41),
    trim = face(yard.trim, i).shift(4.41, 0, 4.41)
  level(yard, 0)
  course(brick, 3.49, 4.1, 1.39, 1.31, ember, 0.55)
  course(brick, 4.1, 10.99, 1.31, 1.22, red)
  course(brick, 10.99, 11.54, 1.22, 1.31, fired, -0.52)
  course(brick, 11.54, 12.58, 1.31, 1.31, fired)
  brick.box(0, 14.55, 0, 2.6, 0.56, 2.6, red)
  pyramid(brick, 14.82, 1.38, 17.92, red)
  brick.box(0, 12.57, 0, 2.69, 0.14, 2.69, fired)
  for (let side = 0; side < 4; side++) {
    const b = face(brick, side, 1.24)
    const o = { r: 0.55, bottom: 12.62, spring: 13.6, rise: 0.73, steps: 3 }
    for (const sign of [-1, 1]) b.panel(0.898 * sign, 13.49, 0, 0.7, 1.82, red, undefined, 0.64)
    spandrel(b, o, 14.48, fired)
    reveal(b, o, [
      [0, 0, red],
      [0.04, -0.22, ember],
    ])
  }
  level(yard, 1)
  brick.box(0, 11.47, 0, 2.76, 0.17, 2.76, fired)
  for (let side = 0; side < 4; side++) {
    const t = face(trim, side, 1.315)
    if (side < 2) {
      slit(t.shift(0, 0, -0.025), 0, 6.44, 0.44, 1.83)
      t.panel(0, 12.04, 0.02, 0.78, 0.74, white, tile.quatrefoil)
      for (const s of [-1, 1]) t.panel(s * 0.83, 12.04, 0.02, 0.61, 0.74, white, tile.lattice)
    }
    t.panel(0, 14.59, 0.01, 2.35, 0.27, white, tile.lattice)
    level(yard, 2)
    const hood = face(brick, side, 1.24)
    reveal(hood, { r: 0.55, bottom: 12.62, spring: 13.6, rise: 0.73, steps: 3 }, [
      [0, -0.045, ember],
      [0, 0.12, fired],
      [-0.12, 0.12, red],
      [-0.12, 0, ember],
    ])
    level(yard, 1)
    const g = face(brick, side, 1.32)
    g.block.tri(g.p(-1.25, 14.78, 0), g.p(1.25, 14.78, 0), g.p(0, 15.48, 0), fired)
    for (const x of [-1.25, 1.25])
      quad(g, [x, 14.78, 0], [0, 15.48, 0], [0, 15.48, -0.37], [x, 14.78, -0.37], red)
    g.box(-1.15, 14.86, 0, 0.23, 0.65, 0.25, fired)
    g.box(-1.15, 15.24, 0, 0.27, 0.12, 0.29, red)
  }
  trim.drum(0, 17.84, 0, 0.112, 0.22, 0x9a6941, 6, 0.062)
}

// Quatrefoil parapet and projecting eaves between the staircase turrets.
export function memorial(yard: Yard) {
  for (let i = 0; i < 4; i++) {
    archway(yard, i)
    turret(yard, i)
    const b = face(yard.brick, i, 5.06),
      t = face(yard.trim, i, 5.31)
    level(yard, 0)
    b.box(0, 11.51, 0, 6.44, 0.29, 0.62, ember)
    b.box(0, 12.09, 0, 6.4, 0.92, 0.44, fired)
    b.box(0, 12.62, 0, 6.46, 0.15, 0.65, red)
    level(yard, 1)
    for (let k = -3; k <= 3; k++) {
      t.panel(k * 0.89, 12.1, 0.01, 0.71, 0.72, white, tile.quatrefoil)
      b.box(k * 0.89 - 0.4, 12.09, 0.24, 0.1, 0.91, 0.14, red)
    }
    level(yard, 2)
    for (let k = -6; k <= 6; k++) {
      const x = k * 0.48
      quad(
        b,
        [x - 0.1, 11.04, 0],
        [x + 0.1, 11.04, 0],
        [x + 0.1, 11.39, 0.24],
        [x - 0.1, 11.39, 0.24],
        fired,
        0.53,
      )
    }
  }
  level(yard, 0)
  yard.brick.box(0, 11.52, 0, 10.12, 0.22, 10.12, ember)
}

export function shaft(yard: Yard) {
  const { brick: b, trim: t } = yard
  level(yard, 0)
  course(b, 11.56, 13.05, 3.78, 3.57, red, 0.42)
  course(b, 13.05, 16.91, 3.57, 3.51, red)
  course(b, 16.91, 18.75, 3.56, 3.56, fired)
  course(b, 18.75, 19.5, 3.48, 3.47, red, 0.74)
  course(b, 19.5, 30.74, 3.47, 3.17, red)
  course(b, 30.74, 35.65, 3.17, 3.16, red, -0.4)
  for (const y of [16.95, 18.74]) b.box(0, y, 0, 7.31, 0.153, 7.31, ember)
  for (let i = 0; i < 4; i++) {
    const f = face(t, i),
      wall = face(b, i)
    const crest = i % 2 === 0
    if (crest) {
      level(yard, 0)
      f.panel(0, 17.85, 3.58, 6.84, 1.62, white, i === 0 ? tile.east : tile.west)
      // Follow the batter, so that the shield never floats free of the shaft.
      f.block.quad(
        f.p(-1.16, 28.2, 3.266),
        f.p(1.16, 28.2, 3.266),
        f.p(1.16, 31.28, 3.188),
        f.p(-1.16, 31.28, 3.188),
        white,
        i === 0 ? tile.prussia : tile.mark,
      )
      level(yard, 1)
      slit(f.shift(0, 0, 3.39), 0, 22.72, 0.34, 1.55)
      for (let j = -1; j <= 1; j++) slit(f.shift(0, 0, 3.545), j * 0.9, 13.73, 0.58, 1.57)
      wall.box(0, 13.52, 3.57, 3.38, 0.22, 0.33, fired)
    } else {
      level(yard, 1)
      for (let k = -4; k <= 4; k++) f.panel(k * 0.78, 17.84, 3.577, 0.765, 1.6, white, tile.lattice)
      slit(f.shift(0, 0, 3.52), 0, 17.59, 0.75, 2.13)
      slit(f.shift(0, 0, 3.57), 0, 11.9, 0.8, 1.82)
      for (const sign of [-1, 1]) {
        slit(f.shift(0, 0, 3.55), sign * 0.43, 14.05, 0.55, 1.66, 0x775047)
        wall.box(0.83 * sign, 17.55, 3.95, 0.22, 1.26, 1.04, red)
        wall.box(0.64 * sign, 16.32, 3.85, 0.29, 0.92, 0.66, fired)
      }
      wall.box(0, 16.99, 4.01, 1.91, 0.21, 1.1, fired)
      wall.box(0, 17.57, 4.43, 1.92, 1.06, 0.23, red)
      f.panel(0, 17.63, 4.561, 1.54, 0.78, white, tile.lattice)
      wall.box(0, 18.19, 4.45, 2.02, 0.16, 0.34, fired)
      for (const j of [-1, 0, 1]) slit(f.shift(0, 0, 3.28), j * 0.51, 26.67, 0.29, 1.31)
    }
  }
}
