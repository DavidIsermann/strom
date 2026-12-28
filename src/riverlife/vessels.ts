import { Builder, outline, rounded, type Detail, type Plan } from './geometry'
import {
  bollard,
  buoy,
  enamel,
  ensign,
  glazing,
  guest,
  ivory,
  orange,
  pilotHouse,
  rail,
  rubber,
  steel,
  teak,
} from './fittings'

export type Vessel = 'salon' | 'container' | 'bulk'

// Half breadths at deck level, with the sheer of the gunwale at each frame.
const liner: Plan = [
  [-34, 3.8, 0.12],
  [-33.4, 4.7, 0.08],
  [-31, 5.1],
  [-25, 5.3],
  [17, 5.3],
  [21, 5.14, 0.03],
  [25, 4.6, 0.12],
  [28.5, 3.58, 0.28],
  [31.5, 2.1, 0.52],
  [34, 0.12, 0.85],
]
const barge: Plan = [
  [-55, 4.2, 0.33],
  [-54, 5.12, 0.22],
  [-50, 5.62, 0.1],
  [-44, 5.7],
  [40, 5.7],
  [46, 5.6, 0.1],
  [50, 5.05, 0.36],
  [53, 3.85, 0.63],
  [54.5, 2.5, 0.81],
  [55, 0.48, 0.92],
]

export const hulls = { salon: liner, container: barge, bulk: barge }

function shell(b: Builder, plan: Plan, height: number, hull: number, trim: number, deck: number) {
  // A low boot stripe, a strongly flared bow, the rubbing strake and cap rail.
  b.band(plan, -0.86, 0.22, 0.81, 0.939, 0x743c30, 0, 0, -1.1, -0.66)
  b.band(plan, 0.22, height - 0.29, 0.939, 1.008, hull, 0, 0.9, -0.66, -0.06)
  b.band(plan, height - 0.29, height - 0.1, 1.008, 1.008, rubber, 0.9, 0.98, -0.06)
  b.band(plan, height - 0.1, height, 1.008, 1.01, trim, 0.98, 1)
  b.deck(plan, height, deck, 1.01, 1)
  if (b.detail) {
    b.band(plan, 0.22, 0.38, 0.949, 0.956, trim, 0, 0, -0.66, -0.57)
    for (const side of [-1, 1]) {
      for (const [z, w, h = 0] of [plan[2], plan.at(-4)!]) {
        bollard(b, side * (w - 0.7), height + h, z)
        bollard(b, side * (w - 0.7), height + h, z + 0.65)
      }
    }
  }
}

function passenger(b: Builder) {
  const navy = 0x143651,
    stripe = 0x237687
  shell(b, liner, 1.44, navy, ivory, teak)
  // Two stepped salons. Deep eaves and continuous dark spandrels under the glass.
  for (const [level, end, front, w] of [
    [1.44, -30, 25, 4.62],
    [3.91, -25, 21, 4.42],
  ]) {
    const room = rounded(end, front, w, 1.84)
    const roof = rounded(-32.8, front + 1.15, 5.02, 2.34)
    b.band(room, level, level + 0.65, 1, 1, ivory)
    b.band(room, level + 0.65, level + 0.72, 1, 1, navy)
    glazing(b, room, level + 0.72, level + 2.18, 0.32, 2.25, level < 2 ? 0.72 : 0.45)
    b.deck(roof, level + 2.18, steel, 1, 0, true)
    b.band(roof, level + 2.18, level + 2.41, 1, 1, ivory)
    b.band(roof, level + 2.41, level + 2.47, 1, 1, stripe)
    b.deck(roof, level + 2.47, teak)
    for (const side of [-1, 1]) {
      if (b.detail) {
        for (const z of [-31, -27]) {
          b.beam([side * 4.24, level, z + 0.86], [side * 4.24, level + 2.2, z - 0.16], 0.125, ivory, 6)
        }
        // Swept white cheeks framing the panoramic saloon windows.
        const x = side * (w + 0.18)
        b.beam([x, level + 0.31, end + 6.6], [x, level + 2.2, end + 3.9], 0.27, enamel)
        b.beam([x, level + 0.41, front - 2.56], [x, level + 2.22, front - 4], 0.17, enamel)
        buoy(b, side * 5.08, level + 0.65, -27.5)
      }
    }
    const stern = outline(roof, level, 0.98)
    rail(b, [[-4.92, level, -23], ...stern.slice(-3), ...stern.slice(0, 3), [4.92, level, -23]], 0.94)
    if (level > 2) {
      // The forward observation balcony follows the wider deck below it.
      const balcony = outline(rounded(-32.8, 26.15, 5.02, 2.34), level, 0.98)
      rail(b, [[4.92, level, 18.3], ...balcony.slice(3, 9), [-4.92, level, 18.3]], 0.94)
      if (b.detail === 2) {
        b.box(0, 4.27, 22.03, 4.28, 0.74, 0.54, ivory)
        b.box(0, 4.66, 22.03, 4.34, 0.1, 0.62, teak)
        b.box(0, 4.01, 22.5, 4.1, 0.17, 0.49, steel)
      }
    }
  }

  const sunDeck = rounded(-32.3, 21.64, 4.84, 2.4)
  const rim = outline(sunDeck, 6.38)
  rail(b, [...rim, rim[0]], 1.02, teak)
  const foredeck = outline(liner, 1.44, 0.975, 1)
  rail(b, foredeck.slice(4, -4), 0.94, ivory)
  pilotHouse(b, 17.4, 6.38, 3.8, navy)
  ensign(b, -32, 6.38)

  // Aft terrace with a canvas awning, a central stairwell and teak benches.
  const canvas = rounded(-29, -9.6, 4.26, 1)
  b.band(canvas, 8.52, 8.66, 1, 1, 0xc3a17a)
  b.deck(canvas, 8.66, 0xe9d9b8)
  b.deck(canvas, 8.52, 0xc3a17a, 1, 0, true)
  if (b.detail) {
    // Shade the floor of the covered veranda outside the shadow camera.
    b.quad(
      [-4.15, 6.395, -28.6],
      [-4.15, 6.395, -9.6],
      [4.15, 6.395, -9.6],
      [4.15, 6.395, -28.6],
      teak,
      0.5,
      0.62,
    )
  }
  if (b.detail === 2) {
    for (const [x, row, shirt] of [
      [2.4, 1, 0x557683],
      [3.1, 1, ivory],
      [-3.1, 3, 0xb05a3c],
      [-2.5, 3, 0x567c70],
      [-2.9, 6, 0xc89849],
      [2.5, 7, 0x954335],
      [3.15, 7, 0x546776],
      [-2.9, 9, ivory],
    ])
      guest(b, x, row * 3.25 - 25.78, shirt)
    guest(b, 4.38, 4.66, 0xe9bb83, true)
    guest(b, 4.39, 5.47, navy, true)
    guest(b, -4.38, -9.24, 0xab4736, true)
    for (let i = 0; i < 5; i++) b.box(0, 8.69, -27 + i * 3.82, 8.55, 0.065, 0.12, ivory)
  }
  b.box(0, 6.99, 10.2, 3.84, 1.22, 4.21, enamel)
  b.box(0, 7.66, 10.2, 4.07, 0.14, 4.4, ivory)
  for (const side of [-1, 1]) {
    for (const z of [-28, -19, -10.6]) {
      b.beam([side * 3.86, 6.36, z], [side * 3.86, 8.54, z], 0.077, steel)
    }
    if (!b.detail) continue
    for (const z of [-23, -15, -6, 2, 11, 19]) {
      b.beam([side * 5.31, 0.72, z], [side * 5.31, 1.62, z + 0.19], 0.153, navy, 6)
    }
    b.box(side * 2.88, 6.94, 11, 1.02, 1.13, 3.04, ivory)
    b.box(side * 2.88, 7.54, 11, 1.06, 0.12, 3.1, orange)
    buoy(b, side * 4.92, 6.98, 7)
    if (b.detail === 2) {
      for (let i = 0; i < 10; i++) {
        const z = i * 3.25 - 25.8
        const x = side * 2.68
        b.box(x, 6.5, z, 1.94, 0.25, 0.4, 0x604733)
        b.box(x, 6.74, z, 2.44, 0.32, 0.53, 0x93654a)
        b.box(x, 7.09, z - 0.21, 2.44, 0.53, 0.12, teak)
        b.box(x, 7.13, z + 0.94, 1.56, 0.09, 0.74, ivory)
        b.box(x, 6.74, z + 0.94, 0.17, 0.74, 0.17, steel)
      }
    }
  }
  if (b.detail) {
    b.box(0, 1.97, 28, 1.51, 0.53, 1.87, steel)
    if (b.detail === 2) {
      b.beam([-1.02, 2.36, 28.32], [1.02, 2.36, 28.32], 0.196, rubber, 8)
      for (const side of [-1, 1]) {
        b.beam([side * 0.42, 2.36, 28.32], [side * 0.82, 2.36, 28.32], 0.307, steel, 8)
        b.beam([side * 0.68, 2.2, 28.52], [side * 1.14, 2.04, 30.77], 0.069, rubber)
      }
    }
    b.beam([0, 2.13, 32], [0, 4.75, 31.54], 0.075, enamel, 6)
    b.box(0, 4.4, 31.6, 0.95, 0.08, 0.12, steel)
    b.box(0, 4.83, 31.54, 0.18, 0.21, 0.18, ivory)
  }
}

const paint = [0x9e4632, 0x295a6a, 0x9badaf, 0x29435e, 0x386f69, 0xb47c40, 0x803937]

function containers(b: Builder) {
  // Six 40-foot bays, four boxes across. Leave pockets in the upper tier.
  const single = (bay: number, col: number) =>
    bay === 4 || (col === 0 && bay === 2) || (col === 3 && bay === 0)
  for (let row = 0; row < 2; row++) {
    for (let bay = 0; bay < 6; bay++) {
      const z = -26.95 + bay * 12.32
      for (let col = 0; col < 4; col++) {
        if (row && single(bay, col)) continue
        const x = (col - 1.5) * 2.46,
          y = 2.91 + row * 2.61
        const color = paint[(bay * 3 + col * 4 + row * 2 + bay * col * 2) % paint.length]
        b.box(x, y, z, 2.43, 2.58, 12.19, color)
        if (!b.detail) continue
        if (col === 0 || col === 3) {
          const wall = x + Math.sign(x) * 1.219
          b.box(wall, y + 1.2, z, 0.07, 0.13, 12.18, color)
          if (b.detail === 2) {
            for (let rib = 0; rib < 24; rib++) {
              const c = z - 5.79 + rib * 0.5
              const d = Math.sign(x) * 0.043
              const dz = Math.sign(x) * 0.1
              b.quad(
                [wall + d, y - 1.17, c + dz],
                [wall + d, y - 1.17, c - dz],
                [wall + d, y + 1.1, c - dz],
                [wall + d, y + 1.1, c + dz],
                color,
                0.59,
                0.8,
              )
            }
          }
        }
        if (b.detail === 2 && (row || single(bay, col))) {
          // Shallow pressed ribs on the exposed roofs, visible from the bridges.
          for (let rib = 0; rib < 20; rib++) {
            const c = z - 5.7 + rib * 0.6
            b.quad(
              [x - 1.09, y + 1.33, c + 0.11],
              [x + 1.09, y + 1.33, c + 0.11],
              [x + 1.09, y + 1.29, c - 0.11],
              [x - 1.09, y + 1.29, c - 0.11],
              color,
              0.93,
              0.72,
            )
          }
        }
        if (b.detail === 2 && (bay === 5 || bay === 3)) {
          for (const j of [-0.76, -0.3, 0.3, 0.76]) b.box(x + j, y, z + 6.105, 0.051, 2.42, 0.065, steel)
        }
      }
    }
  }
}

function tender(b: Builder) {
  // A small workboat carried on chocks below the folded davit.
  const dinghy: Plan = [
    [-52.28, 0.64],
    [-51.76, 0.93],
    [-50.26, 0.93],
    [-49.6, 0.67],
    [-49.04, 0.08],
  ]
  b.band(dinghy, 4.42, 4.98, 0.56, 1, ivory)
  b.band(dinghy, 4.98, 5.09, 1, 1, rubber)
  b.deck(dinghy, 5.09, 0x597789)
  b.box(0, 4.4, -50.83, 1.26, 0.14, 1.89, steel)
  if (b.detail === 2) {
    for (const z of [-51.48, -50.38]) b.box(0, 5.13, z, 1.66, 0.09, 0.24, teak)
    b.box(0, 5.13, -52.27, 0.46, 0.43, 0.45, rubber)
    b.beam([1.54, 5.58, -49], [1.54, 5.04, -49], 0.047, rubber)
    b.box(1.54, 5.02, -49, 0.18, 0.18, 0.18, 0xf5bd56)
  }
}

function freight(b: Builder, boxes: boolean) {
  const trim = boxes ? 0x2d687b : 0x953e2b
  shell(b, barge, 1.68, boxes ? 0x1c3443 : 0x242f35, trim, 0x686f6f)
  b.box(0, 2.05, 3, 10.28, 0.89, 76, trim)
  if (boxes) containers(b)
  else {
    // Sliding steel hatch covers with a very shallow pitched crown.
    for (let i = 0; i < 15; i++) {
      const z = i * 5 - 32
      const c = i % 3 === 0 ? 0x838981 : 0x929690
      for (const s of [-1, 1]) {
        const x = s * 5.21,
          a = z - s * 2.48,
          d = z + s * 2.48
        b.quad([0, 3.03, a], [0, 3.03, d], [x, 2.67, d], [x, 2.67, a], c)
        b.quad([x, 2.67, a], [x, 2.67, d], [x, 2.44, d], [x, 2.44, a], c)
        if (b.detail) b.beam([0, 3.04, a], [x, 2.68, a], 0.077, 0x59645f)
      }
    }
    b.box(0, 2.66, -34.5, 10.36, 0.41, 0.18, steel)
    b.box(0, 2.66, 40.5, 10.36, 0.41, 0.18, steel)
  }

  // Stern accommodation and raised wheelhouse, separated from the hold.
  b.box(0, 2.89, -45.48, 9.42, 2.61, 14.4, enamel)
  b.box(0, 4.22, -45.48, 9.76, 0.24, 14.74, ivory)
  b.box(0, 4.93, -40.54, 5.26, 1.31, 4.44, trim)
  pilotHouse(b, -40.4, 5.51, 3.65, trim)
  b.box(0, 2.73, 46.2, 7.4, 2.27, 6.6, ivory)
  b.box(0, 3.93, 46.2, 7.65, 0.16, 6.78, trim)
  ensign(b, -53.8, 2)
  if (!b.detail) return
  const rim = outline(barge, 1.68, 0.976, 1)
  rail(b, [...rim, rim[0]], 0.87, steel)
  rail(
    b,
    [
      [4.68, 4.34, -38.5],
      [4.68, 4.34, -52.7],
      [-4.68, 4.34, -52.7],
      [-4.68, 4.34, -38.5],
    ],
    0.97,
  )
  for (const s of [-1, 1]) {
    for (const z of [-51, -48.9, -46.8, -44.7, -41.3, -39.55]) {
      b.box(
        s * 4.719,
        3.26,
        z,
        0.04,
        0.86,
        1.21,
        0x254556,
        z === -51 || z === -48.9 ? 0.66 : z === -41.3 ? 0.28 : 0,
      )
    }
    b.box(s * 3.72, 3.15, 47.3, 0.06, 0.63, 2.5, rubber)
    b.beam([s * 3.81, 4.34, -46], [s * 3.81, 6.66, -46.35], 0.49, trim, 8)
    b.beam([s * 3.81, 6.66, -46.35], [s * 3.81, 7.02, -46.41], 0.5, rubber, 8)
    b.box(s * 2.5, 2.64, 51, 1.36, 1.02, 1.1, rubber)
    b.box(s * 2.7, 3.21, -52.7, 2.24, 0.78, 0.06, 0x254556, s > 0 ? 0.43 : 0.15)
    b.box(s * 2.53, 3.12, 49.52, 1.55, 0.65, 0.08, 0x254556)
    if (b.detail === 2) {
      b.box(s * 2.7, 3.21, -52.76, 0.09, 0.83, 0.09, enamel)
      b.box(s * 2.7, 3.7, -52.76, 2.55, 0.11, 0.26, trim)
      b.beam([s * 2.15, 3.2, 50.96], [s * 3, 3.2, 50.96], 0.33, steel, 8)
      b.beam([s * 2.58, 3.17, 51.25], [s * 2.64, 2.56, 53.35], 0.076, rubber)
      b.box(s * 3.1, 1.4, -55.04, 1.14, 0.19, 0.25, steel)
      b.box(s * 3.1, 1.4, -55.18, 0.85, 0.108, 0.08, rubber)
    }
    buoy(b, s * 4.82, 4.94, -49)
  }
  b.beam([0, 3.94, 47], [0, 8.26, 46.46], 0.1, ivory, 6)
  b.beam([0, 4.06, 44], [0, 6.41, 46.68], 0.08, steel)
  b.box(0, 7.72, 46.52, 2, 0.12, 0.16, rubber)
  // Folded davit for the little tender aft of the stacks.
  b.beam([-1.9, 4.32, -49], [-1.9, 6.5, -49], 0.24, orange, 6)
  b.beam([-1.9, 6.5, -49], [1.8, 5.52, -49], 0.24, orange)
  tender(b)
  b.box(0, 2.97, -52.72, 1.05, 2.06, 0.09, trim)
  b.box(0, 3.29, -52.78, 0.76, 0.71, 0.045, rubber)
  if (b.detail === 2) {
    for (const s of [-1, 1]) {
      b.beam([s * 0.87, 1.9, -52.92], [s * 0.87, 3.53, -52.92], 0.056, steel)
      b.beam([s * 0.87, 3.53, -52.92], [s * 0.87, 3.53, -52.63], 0.056, steel)
    }
  }
}

export function vessel(kind: Vessel, detail: Detail) {
  const b = new Builder(detail)
  if (kind === 'salon') passenger(b)
  else freight(b, kind === 'container')
  return b.finish()
}
