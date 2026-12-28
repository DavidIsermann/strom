import { type Builder, type P, iron, pi } from '../../kaiserswerth/fabric'
import { flood } from './dusk'
import { disc, lancet, rose, tracery, twin } from './openings'
import { ashlar, gilt, leadRoof, limestone, patina, patinaDark, quoin, shadow } from './paints'
import { shell, wall, type XZ } from './shell'

/** Survey of the west tower. Plan from the DOM1 and the aerial image, heights from the DOM1.
 * LoD2 ends 17 m too low and cuts the body 2.2 m short where the nave roof meets it. */
export const tower = {
  x: 229.95,
  z: 464.2,
  /** Along the nave and across it. */
  length: 14.1,
  width: 14.8,
  yaw: -0.0833,
  gableFoot: 63.6,
  gableTop: 73,
  helmFoot: 67.6,
  helmTip: 102.6,
} as const

function cross(m: Builder, y: number, size: number) {
  m.round(0, 0, y - 0.3, y + 0.35, 0.5, 0.5, gilt, 8)
  m.box(0, y + 0.3, 0, 0.14, size, 0.14, gilt)
  m.box(0, y + 0.3 + size * 0.62, 0, 0.12, 0.12, size * 0.55, gilt)
}

/** One side of the tower in wall coordinates. Four rows of paired bell openings climb
 * into the steep gable. The west side carries the rose, north and south a clock. */
function towerSide(m: Builder, width: number, side: 'west' | 'south' | 'east' | 'north') {
  const half = width / 2
  const { gableFoot, gableTop } = tower
  m.face(limestone, [-half, gableFoot, 0], [half, gableFoot, 0], [0, gableTop, 0])
  for (const s of [-1, 1])
    m.beam([s * half, gableFoot, 0.06], [0, gableTop + 0.15, 0.06], 0.42, quoin, 0.5)
  m.detail(1, () => {
    // Round-arched frieze climbing under both verges.
    for (const s of [-1, 1])
      for (let i = 1; i < 11; i++) {
        const t = i / 11
        lancet(
          m,
          s * half * (1 - t) * 0.94,
          gableFoot - 0.75 + (gableTop - gableFoot) * t,
          0.08,
          0.46,
          0.7,
          quoin,
          true,
          2,
        )
      }
  })
  // The nave roof hides everything below its ridge on the east side.
  const rows: [number, number[]][] = [
    [49.2, [-4.2, -1.4, 1.4, 4.2]],
    [53.4, [-4.2, -1.4, 1.4, 4.2]],
    [57.6, [-4.2, -1.4, 1.4, 4.2]],
    [62.3, side === 'south' || side === 'north' ? [-3.9, 3.9] : [-3.9, -1.3, 1.3, 3.9]],
    [65.4, [-2.5, 0, 2.5]],
    [67.8, [-1.25, 1.25]],
    [70, [0]],
  ]
  rows.forEach(([y, xs], i) => {
    for (const x of xs) twin(m, x * (width / 14.8), y, i > 3 ? 0.9 : 1, i > 3 ? 1.45 : 2.05, ashlar)
  })
  if (side === 'west') {
    for (const [r, paint, z] of [
      [3.45, ashlar, 0.05],
      [2.95, 0x8d7a5b, 0.09],
      [2.5, ashlar, 0.13],
    ] as const)
      disc(m, 0, 31, z, r, paint, 20)
    m.at(0, 0, 0.12, 0, () => rose(m, 0, 31, 0.05, 1.9, 0x8d7a5b, 8))
  }
  if (side === 'south' || side === 'north') {
    disc(m, 0, 63, 0.08, 1.55, gilt, 20)
    disc(m, 0, 63, 0.12, 1.36, 0x3a3f3c, 20)
    m.detail(1, () => {
      m.beam([0, 63, 0.17], [0.55, 63.75, 0.17], 0.1, gilt, 0.04)
      m.beam([0, 63, 0.17], [-0.3, 61.95, 0.17], 0.09, gilt, 0.04)
      for (let i = 0; i < 12; i++) {
        const a = (pi * i) / 6
        disc(m, 1.16 * Math.sin(a), 63 + 1.16 * Math.cos(a), 0.15, 0.08, gilt, 6)
      }
    })
  }
  // Darker corner stones, laid long and short.
  for (const s of [-1, 1]) {
    m.box(s * (half - 0.42), 14, 0, 0.84, gableFoot - 14, 0.12, quoin)
    m.detail(1, () => {
      for (let y = 17; y < gableFoot - 1; y += 1.7)
        m.box(s * (half - 0.72), y, 0, 1.44, 0.75, 0.16, quoin)
    })
  }
}

function westTower(m: Builder) {
  const { x, z, length, width, yaw, gableFoot, gableTop, helmFoot, helmTip } = tower
  m.at(x, 0, z, yaw, () => {
    m.box(0, 12, 0, length, gableFoot - 12, width, limestone)
    // Two crossing gable roofs carry the octagonal helm.
    const h = [length / 2, width / 2]
    for (const s of [-1, 1])
      for (const t of [-1, 1]) {
        m.face(
          patina,
          [s * h[0], gableFoot, t * h[1]],
          [s * h[0], gableTop, 0],
          [0, gableTop, 0],
          [0, gableFoot, t * h[1]],
        )
        m.face(
          patina,
          [s * h[0], gableFoot, t * h[1]],
          [0, gableTop, t * h[1]],
          [0, gableTop, 0],
          [s * h[0], gableFoot, 0],
        )
      }
    const slope = (helmTip - helmFoot) / 7.6
    const radius = (y: number) => (helmTip - y) / slope
    m.round(0, 0, helmFoot, helmTip, 7.6, 0, patina, 8, pi / 8)
    m.detail(1, () => {
      for (let i = 0; i < 8; i++) {
        const a = pi / 8 + (i * pi) / 4
        const p = (y: number): P => [
          Math.cos(a) * (radius(y) + 0.04),
          y,
          Math.sin(a) * (radius(y) + 0.04),
        ]
        m.beam(p(helmFoot), p(helmTip - 0.4), 0.2, patinaDark)
      }
      // Small hatches on alternate faces, two levels as on the photos.
      for (let i = 0; i < 8; i++)
        m.at(0, 0, 0, (i * pi) / 4, () => {
          const y = i % 2 ? 78 : 86
          m.box(0, y, radius(y) * 0.92 - 0.15, 0.55, 0.95, 0.6, patinaDark)
        })
    })
    m.detail(2, () => {
      for (let i = 0; i < 8; i++)
        for (const k of [-0.5, 0, 0.5]) {
          const a = (i * pi) / 4
          const p = (y: number, spread: number): P => {
            const r = radius(y) * 0.924 + 0.03
            const u = spread * radius(y) * 0.765
            return [Math.cos(a) * r - Math.sin(a) * u, y, Math.sin(a) * r + Math.cos(a) * u]
          }
          m.beam(p(helmFoot, k), p(95, k), 0.07, patinaDark)
        }
    })
    m.at(0, 0, 0, pi / 2, () => cross(m, helmTip, 2.6))
    // Corner turrets on corbels. Tips reach the height of the gables.
    for (const s of [-1, 1])
      for (const t of [-1, 1])
        m.at(s * (h[0] - 0.75), 0, t * (h[1] - 0.75), 0, () => {
          m.box(0, 63.2, 0, 2.1, 1.1, 2.1, quoin)
          m.box(0, 64.3, 0, 1.8, 5.9, 1.8, quoin)
          m.box(0, 70.1, 0, 2.05, 0.35, 2.05, ashlar)
          m.round(0, 0, 70.45, 74.2, 1.45, 0, patina, 4, pi / 4)
          m.detail(1, () => {
            m.box(s * 0.84, 66.3, 0, 0.12, 2, 0.42, shadow)
            m.box(0, 66.3, t * 0.84, 0.42, 2, 0.12, shadow)
          })
        })
  })
  const c = (u: number, v: number): XZ => [
    x + u * Math.cos(yaw) - v * Math.sin(yaw),
    z + u * Math.sin(yaw) + v * Math.cos(yaw),
  ]
  const [l, w] = [length / 2, width / 2]
  wall(m, c(-l, -w), c(-l, w), (n) => towerSide(m, n, 'west'))
  wall(m, c(-l, w), c(l, w), (n) => towerSide(m, n, 'south'))
  wall(m, c(l, w), c(l, -w), (n) => towerSide(m, n, 'east'))
  wall(m, c(l, -w), c(-l, -w), (n) => towerSide(m, n, 'north'))
}

/** Gable ornament above a bay: a rose or a niche with a figure. */
function crown(m: Builder, y: number, kind: number) {
  if (kind === 1) {
    for (const [x, h] of [
      [0, 0.75],
      [-0.72, -0.45],
      [0.72, -0.45],
    ])
      rose(m, x, y + h, 0.05, 0.62, ashlar, 5)
  } else if (kind === 2) rose(m, 0, y, 0.05, 1.35, ashlar, 8)
  else if (kind === 3) {
    lancet(m, 0, y - 1.7, 0.06, 1.35, 3.6, ashlar)
    m.box(0, y - 1.2, 0.25, 0.5, 1.7, 0.4, ashlar)
    m.round(0, 0.25, y + 0.5, y + 0.95, 0.2, 0.17, ashlar, 6)
  } else rose(m, 0, y, 0.05, 0.6, ashlar, 4)
}

function buttress(m: Builder, x: number, top: number, w = 1.3, depth = 1.3) {
  m.box(x, 14, depth / 2, w, top - 17, depth, limestone)
  m.box(x, top - 3.2, depth * 0.32, w * 0.92, 2.8, depth * 0.64, limestone)
  m.face(
    ashlar,
    [x - w / 2, top - 3, depth],
    [x + w / 2, top - 3, depth],
    [x + w / 2, top - 1.7, 0.5],
    [x - w / 2, top - 1.7, 0.5],
  )
}

const south: XZ[] = [
  [244.9, 479.7],
  [255.8, 479],
  [265.9, 478.4],
  [274.9, 477.8],
  [284, 477.2],
  [293, 476.6],
]
const north: XZ[] = [
  [291, 442.7],
  [282.2, 443.4],
  [272.5, 444.2],
  [262.7, 445],
  [251.3, 445.7],
  [241.7, 446.7],
]

function nave(m: Builder) {
  const lights = [2, 4, 4, 4, 3]
  for (const [side, points] of [
    [1, south],
    [-1, north],
  ] as const)
    for (let i = 0; i < 5; i++)
      wall(m, points[i], points[i + 1], (n) => {
        const k = side > 0 ? i : 4 - i
        const west = k === 0
        const low = side > 0 ? 26.2 : 24.2
        tracery(m, 0, low, west ? 4.6 : n * 0.54, 36.2 - low, lights[k], ashlar, west)
        crown(m, west ? 39.6 : 39.4, west ? 2 : [0, 1, 0, 3, 3][k])
        m.box(0, 37.6, 0.1, n, 0.3, 0.3, ashlar)
        if (i > 0) buttress(m, -n / 2, 37.2)
        m.detail(1, () => {
          for (const s of [-1, 1]) {
            // Gargoyles beside the valleys drain the roofs.
            if (i < 4 || s < 0) m.box((s * n) / 2, 37.7, 1.1, 0.35, 0.4, 2, quoin)
          }
        })
      })
  // Paradise porch with its open double arch.
  wall(m, [245.3, 488.9], [256.6, 487.9], (n) => {
    lancet(m, 0, 18.4, 0.07, 7.6, 7.3, ashlar, true, 6)
    lancet(m, 0, 18.4, 0.12, 6.9, 6.9, 0x8d7a5b, true, 6)
    lancet(m, 0, 18.4, 0.17, 6.2, 6.5, limestone, true, 6)
    for (const s of [-1, 1]) {
      lancet(m, s * 1.5, 18.4, 0.22, 2.6, 5.2, shadow, true, 5)
      m.box(s * (n / 2 - 0.5), 13, 0.2, 1, 16, 0.5, quoin)
    }
    m.round(0, 0.3, 18.4, 22.2, 0.24, 0.22, ashlar, 8)
    m.box(0, 26.9, 0.1, n - 1.2, 0.3, 0.3, ashlar)
    for (const x of [-2.6, 0, 2.6]) twin(m, x, x ? 28 : 28.6, 1, 1.5, ashlar)
    m.detail(1, () => {
      for (let i = -9; i <= 9; i++) lancet(m, i * 0.52, 26.35, 0.08, 0.36, 0.55, ashlar, true, 2)
    })
    m.detail(2, () => rose(m, 0, 31.9, 0.05, 0.45, ashlar, 4))
  })
  // Chapels under the south windows.
  wall(m, [257, 482.1], [266, 481.5], (n) => {
    for (const x of [-n * 0.3, 0, n * 0.3]) tracery(m, x, 18.2, x ? 1 : 2, 3.6, x ? 1 : 3, ashlar, true)
  })
  wall(m, [284.4, 479], [293, 478.4], (n) => {
    for (const x of [-n * 0.3, 0, n * 0.3]) tracery(m, x, 18.2, x ? 1 : 2, 3.6, x ? 1 : 3, ashlar, true)
  })
}

/** Stepped figures and a finial along the edge of a great gable. */
function pinnacles(m: Builder, half: number, foot: number, top: number) {
  for (const s of [-1, 1]) {
    m.beam([s * half, foot, 0.1], [0, top, 0.1], 0.5, ashlar, 0.7)
    m.detail(1, () => {
      for (const k of [0.02, 0.36, 0.68]) {
        const x = s * half * (1 - k),
          y = foot + (top - foot) * k
        m.box(x, y, 0.1, 0.5, 1, 0.5, ashlar)
        m.round(x, 0.1, y + 1, y + 2.1, 0.24, 0.12, quoin, 6)
      }
    })
  }
  m.box(0, top - 0.2, 0.1, 0.7, 1.3, 0.7, ashlar)
  m.round(0, 0.1, top + 1.1, top + 2.8, 0.26, 0.12, quoin, 6)
}

function choir(m: Builder) {
  // South transept towards the market square.
  wall(m, [293.7, 488], [308.9, 486.6], (n) => {
    tracery(m, 0, 19.6, 4.7, 15.4, 4, ashlar)
    m.box(0, 37, 0.15, n, 0.5, 0.5, ashlar)
    pinnacles(m, n / 2, 37.6, 46.6)
    lancet(m, 0, 38.6, 0.08, 4, 4, quoin, true, 6)
    for (const x of [-1.15, 0, 1.15]) {
      lancet(m, x, 38.8, 0.14, 0.8, x ? 2.4 : 3.1, shadow, true, 3)
      m.box(x, 39, 0.25, 0.38, x ? 1.5 : 2, 0.3, ashlar)
    }
    rose(m, 0, 44, 0.06, 0.6, ashlar, 5)
    for (const s of [-1, 1]) {
      rose(m, s * 3.9, 39.6, 0.06, 0.7, ashlar, 5)
      // Relief panels under little roofs either side of the window.
      m.panel(s * 4.4, 19, 0.08, 2.9, 4.6, ashlar)
      m.box(s * 4.4, 23.7, 0.5, 3.4, 0.25, 1, leadRoof)
      m.detail(1, () => {
        for (let r = 0; r < 2; r++)
          for (let c = 0; c < 4; c++)
            m.box(s * 4.4 - 1.05 + c * 0.7, 19.4 + r * 2.1, 0.16, 0.42, 1.55, 0.2, quoin)
      })
    }
  })
  // Aisle of the choir: four gabled chapels with the clerestory above them.
  wall(m, [308.1, 473.2], [327.9, 471.8], (n) => {
    for (let i = 0; i < 4; i++) {
      const x = ((i - 1.5) * n) / 4
      tracery(m, x, 20.4, 1.7, 4.6, 2, ashlar)
      rose(m, x, 28.2, 0.05, 0.6, ashlar, 4)
      buttress(m, x - n / 8, 27.4, 0.7, 0.7)
    }
  })
  wall(m, [308, 465.3], [327.8, 463.9], (n) => {
    for (const s of [-1, 1]) tracery(m, s * n * 0.23, 29.6, 3, 6.4, 2, ashlar)
  })
  // Round north end of the transept.
  const apse: XZ[] = [
    [305.7, 437.1],
    [303.4, 435.1],
    [299.7, 433.3],
    [295.7, 433.6],
    [291.9, 436.1],
    [290.9, 439.9],
  ]
  for (let i = 1; i < 5; i++)
    wall(m, apse[i], apse[i + 1], (n) => tracery(m, 0, 23, Math.min(2, n * 0.5), 11.6, 2, ashlar))
  // Slender ridge turret over the crossing. The spire is dark copper, not green.
  m.at(299.2, 0, 458.7, 0, () => {
    m.round(0, 0, 44, 50.6, 1.25, 1.15, leadRoof, 8, pi / 8)
    m.round(0, 0, 50.6, 51.1, 1.6, 1.6, leadRoof, 8, pi / 8)
    m.round(0, 0, 51.1, 62, 1.45, 0, 0x5a4540, 8, pi / 8)
    m.detail(1, () => {
      for (let i = 0; i < 8; i++)
        m.at(0, 0, 0, (i * pi) / 4, () => lancet(m, 0, 47.4, 1.14, 0.55, 2.4, shadow))
    })
    cross(m, 62.1, 1.5)
  })
}

export function cathedral(m: Builder) {
  shell(m, 'dom', {
    wall: limestone,
    roof: leadRoof,
    parts: {
      // Annexes and stair towers of the west front keep the green copper.
      '750a': { roof: patina },
      ee06: { roof: patina },
      '6a8b': { roof: patinaDark },
      c6c8: { roof: patinaDark },
      '1e3f': { roof: 0x6a7d74 },
      '41a2': { roof: 0x748a80 },
      '6001': { roof: 0x6a7d74 },
    },
  })
  m.wash = flood.dom
  westTower(m)
  m.wash = 0
  nave(m)
  choir(m)
  for (const [x, z] of [
    [232.45, 453.95],
    [234.25, 473.55],
  ])
    m.at(x, 0, z, tower.yaw, () => {
      m.round(0, 0, 41.1, 41.6, 3.15, 3.15, ashlar, 16)
      m.detail(1, () => {
        for (const a of [pi / 2, 0, pi, -pi / 2])
          m.at(0, 0, 0, a, () => twin(m, 0, 38.4, 0.95, 1.7, ashlar, shadow, 2.85))
        for (const y of [21, 27, 33]) m.at(0, 0, 0, pi / 2, () => m.panel(0, y, 2.93, 0.22, 1.2, iron))
      })
    })
}
