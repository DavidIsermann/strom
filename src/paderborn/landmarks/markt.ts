import { type Builder, type P, accent, iron, lime, pane, pi, room } from '../../kaiserswerth/fabric'
import { flood } from './dusk'
import { disc, figure, lancet, leaded, romanesque, rose, sashes, twin } from './openings'
import {
  ashlar,
  bronze,
  cream,
  gilt,
  limestone,
  quoin,
  redBrick,
  redTile,
  shadow,
  slateRoof,
} from './paints'
import { shell, wall, type XZ } from './shell'

type Ground = (x: number, z: number) => number
const plaster = 0xe9e4d6
const lead = 0x737b80
/** Shop windows and parlours are lit at dusk, a third of them by a fixed pattern. */
const glazing = (i: number, j: number) => ((i * 5 + j * 3) % 7 < 3 ? room : pane)

const octagon: XZ[] = [
  [286.1, 549.1],
  [287.8, 553.7],
  [292.2, 554.9],
  [296.4, 552.9],
  [297.9, 548.6],
  [296, 544.8],
  [291.8, 543.2],
  [288.2, 545.2],
]

/** Concave sandstone front between the two houses, with St. Ulrich in the niche. */
function baroque(m: Builder, y: number) {
  wall(m, [274.8, 553.1], [278.6, 561.4], (n) => {
    const w = n - 0.3
    const order = (from: number, to: number, z: number) => {
      for (const s of [-1, 1])
        for (const k of [0.46, 0.21]) {
          m.box(s * w * k, from, z, 0.72, to - from, 0.4, ashlar)
          m.box(s * w * k, to - 0.45, z + 0.06, 0.95, 0.45, 0.5, quoin)
        }
    }
    m.box(0, y - 1.5, 0.05, w, 14.1, 0.6, 0xbca98d)
    order(y, y + 5.1, 0.4)
    m.box(0, y + 5.1, 0.35, w + 0.3, 0.55, 1, ashlar)
    order(y + 5.7, y + 11.4, 0.4)
    m.box(0, y + 11.4, 0.35, w + 0.5, 0.75, 1.1, ashlar)
    m.face(ashlar, [-2.6, y + 12.15, 0.75], [2.6, y + 12.15, 0.75], [0, y + 14.5, 0.75])
    for (const s of [-1, 1]) {
      m.beam([s * 2.9, y + 12.15, 0.6], [0, y + 14.65, 0.6], 0.34, quoin, 0.8)
      m.box(s * w * 0.42, y + 12.15, 0.2, 1.8, 0.9, 0.7, ashlar)
      m.detail(1, () => {
        for (const k of [0.3, 0.46]) {
          m.round(s * w * k, 0.3, y + 13, y + 13.6, 0.16, 0.36, quoin, 8)
          m.round(s * w * k, 0.3, y + 13.6, y + 14.1, 0.36, 0.05, quoin, 8)
        }
      })
      m.at(s * w * 0.335, 0, 0.3, 0, () => {
        romanesque(m, 0, y + 1.9, 1.15, 2.5, quoin, leaded, 0.05)
        romanesque(m, 0, y + 7, 1.35, 3.3, quoin, leaded, 0.05)
      })
    }
    m.detail(1, () => {
      disc(m, 0, y + 13.05, 0.82, 0.42, gilt, 10)
      for (let i = 0; i < 10; i++) {
        const a = (pi * 2 * i) / 10
        m.beam(
          [0, y + 13.05, 0.84],
          [0.8 * Math.cos(a), y + 13.05 + 0.62 * Math.sin(a), 0.84],
          0.07,
          gilt,
          0.04,
        )
      }
    })
    lancet(m, 0, y, 0.4, 3.2, 4.8, quoin, true, 6)
    lancet(m, 0, y, 0.47, 2.1, 3.9, 0x3b2c20, true, 6)
    m.detail(1, () => {
      m.panel(0, y, 0.52, 0.06, 2.8, iron)
      for (const h of [0.5, 1.6])
        for (const s of [-1, 1]) m.panel(s * 0.52, y + h, 0.52, 0.72, 0.85, 0x4b382a)
    })
    lancet(m, 0, y + 6.4, 0.38, 2.4, 4.9, ashlar, true, 6)
    lancet(m, 0, y + 6.7, 0.43, 1.8, 4.3, 0x7c6a4e, true, 6)
    m.box(0, y + 6, 0.7, 1.2, 1, 0.7, ashlar)
    m.at(0, 0, 0.78, 0, () => {
      figure(m, y + 7, 2.45, 0xc9b99c)
      m.round(0, 0, y + 9.38, y + 9.8, 0.19, 0.03, 0xc9b99c, 6)
      m.detail(1, () => {
        m.beam([0.62, y + 7.1, 0.1], [0.62, y + 9.9, 0.1], 0.07, 0xb3a184)
        m.beam([0.3, y + 8.7, 0.1], [0.62, y + 8.5, 0.2], 0.17, 0xc9b99c)
        m.beam([-0.3, y + 8.7, 0.1], [-0.12, y + 8.2, 0.42], 0.17, 0xc9b99c)
      })
    })
    m.box(0, y + 14.6, 0.5, 0.12, 2.1, 0.12, gilt)
    m.box(0, y + 15.7, 0.5, 1, 0.12, 0.12, gilt)
  })
}

export function gaukirche(m: Builder, ground: Ground) {
  m.wash = flood.gaukirche
  shell(m, 'gaukirche', {
    wall: limestone,
    roof: slateRoof,
    parts: { kidY: { wall: redBrick, roof: redTile }, '0570': { roof: lead } },
  })
  m.wash = 0
  baroque(m, ground(275, 558))
  m.wash = flood.gaukirche
  octagon.forEach((a, i) =>
    wall(m, a, octagon[(i + 1) % 8], (n) => {
      for (const y of [42.6, 46.4]) for (const s of [-1, 1]) twin(m, s * n * 0.22, y, 1.05, 2, ashlar)
      m.box(0, 49.8, 0.1, n + 0.2, 0.4, 0.5, ashlar)
      m.box(0, 41.9, 0.03, n, 0.18, 0.2, ashlar)
      m.detail(1, () => m.box(-n / 2, 34, 0, 0.5, 15.8, 0.35, quoin))
    }),
  )
  m.wash = 0
  m.at(292, 0, 549.2, 0.5, () => {
    m.round(0, 0, 60.3, 61, 0.42, 0.42, gilt, 8)
    m.box(0, 61, 0, 0.13, 2.4, 0.13, iron)
    m.box(0, 62.3, 0, 1.2, 0.13, 0.13, iron)
  })
  wall(m, [299.7, 535.7], [284.9, 542.4], (n) => {
    for (let i = 0; i < 4; i++) romanesque(m, (i - 1.5) * n * 0.22, 26, 1.1, 2.7, ashlar)
  })
  wall(m, [307.3, 527.6], [298, 531.8], (n) => {
    romanesque(m, 0, 27.5, 1.6, 4, ashlar)
    rose(m, 0, 37.2, 0.05, 0.6, ashlar, 4)
    m.box(0, 34.8, 0.05, n, 0.2, 0.2, ashlar)
  })
  // Gleseker-Haus, Markt 14: ashlar ground floor, brick above, sandstone bands.
  const y = Math.max(ground(272, 548), ground(276, 541))
  const eaves = 33.4
  const storey = (eaves - y) / 3
  for (const [a, b, axes] of [
    [[270.6, 543.6], [274.8, 553.1], 5],
    [[282.2, 536.9], [270.6, 543.6], 4],
  ] as [XZ, XZ, number][])
    wall(m, a, b, (n) => {
      m.panel(0, y - 2, 0.04, n, storey + 2, 0xbfad92)
      for (const k of [1, 2]) m.box(0, y + storey * k - 0.15, 0.08, n + 0.1, 0.32, 0.25, ashlar)
      m.box(0, eaves - 0.35, 0.15, n + 0.4, 0.4, 0.6, ashlar)
      for (const s of [-1, 1]) m.box(s * (n / 2 - 0.35), y, 0.05, 0.7, eaves - y, 0.2, ashlar)
      const pitch = (n - 1) / axes
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < axes; i++) {
          const x = (i - (axes - 1) / 2) * pitch
          if (j || Math.abs(x) > pitch * 0.6 || axes === 4)
            sashes(m, x, y + j * storey + 0.95, 1.15, 1.95, ashlar, glazing(i, j), lime, 0.05)
        }
      m.detail(1, () => {
        for (let k = 1; k < 7; k++) m.panel(0, y + k * 0.52, 0.055, n, 0.04, 0x8b7757)
        if (axes === 4) {
          lancet(m, 0, y + storey + 1.5, 0.1, 0.9, 3, ashlar, true)
          m.round(0, 0.3, y + storey + 1.9, y + storey + 3.7, 0.28, 0.15, 0xc9b99c, 6)
        }
      })
      const door = axes === 4 ? pitch : 0
      m.panel(door, y, 0.09, 1.9, 3.1, ashlar)
      m.panel(door, y, 0.13, 1.25, 2.6, 0x4a3324)
      m.face(ashlar, [door - 1.4, y + 3.1, 0.3], [door + 1.4, y + 3.1, 0.3], [door, y + 3.8, 0.3])
    })
}

/** Ornamental gable above the eaves. The outline runs from the foot to the top, both as shares. */
interface Gable {
  height: number
  width: number
  half: [x: number, y: number][]
  /** Windows as x, height above the eaves, width and height. */
  windows: [x: number, y: number, w: number, h: number][]
  bands: number[]
}
/** Volutes and a segmental pediment, Markt 8. */
const volutes: Gable = {
  height: 5,
  width: 7.3,
  half: [
    [1, 0],
    [1, 0.2],
    [0.86, 0.23],
    [0.74, 0.34],
    [0.67, 0.5],
    [0.65, 0.66],
    [0.74, 0.7],
    [0.74, 0.76],
    [0.52, 0.78],
    [0.42, 0.88],
    [0.24, 0.96],
    [0, 1],
  ],
  windows: [
    [0, 0.55, 1.05, 2],
    [-1.75, 1.3, 0.6, 1.1],
    [1.75, 1.3, 0.6, 1.1],
  ],
  bands: [0.19, 0.71],
}
/** Low shoulders with a rounded crown, Markt 10. */
const shoulders: Gable = {
  height: 4,
  width: 4.9,
  half: [
    [1, 0],
    [1, 0.36],
    [0.92, 0.42],
    [0.72, 0.45],
    [0.58, 0.56],
    [0.5, 0.74],
    [0.32, 0.8],
    [0.24, 0.92],
    [0, 1],
  ],
  windows: [
    [0, 0.45, 1, 1.75],
    [-1.55, 0.35, 0.65, 0.95],
    [1.55, 0.35, 0.65, 0.95],
  ],
  bands: [0.02],
}

interface Front {
  base: number
  eaves: number
  axes: number
  storeys: number
  paint: number
  frame: number
  shop?: number
  gable?: Gable
  /** Front wall in front of the surveyed bay. */
  depth?: number
}

/** Town house front with a shop at street level. */
function front(m: Builder, a: XZ, b: XZ, spec: Front) {
  const { base, eaves, axes, storeys, paint, frame, shop = paint, gable, depth = 0.3 } = spec
  wall(m, a, b, (n) => {
    const street = 4
    const rise = (eaves - base - street) / (storeys - 1)
    const pitch = (n - 0.7) / axes
    m.box(0, base - 2, 0.03 - depth / 2, n, eaves - base + 2, depth, paint)
    m.panel(0, base - 2, 0.05, n, street + 1.8, shop)
    m.box(0, base + street - 0.25, 0.1, n, 0.3, 0.3, frame)
    m.box(0, eaves - 0.3, 0.2, n + 0.2, 0.35, 0.6, frame)
    for (const s of [-1, 1]) m.box(s * (n / 2 - 0.25), base, 0.05, 0.5, eaves - base, 0.18, frame)
    for (let j = 0; j < storeys - 1; j++)
      for (let i = 0; i < axes; i++)
        sashes(
          m,
          (i - (axes - 1) / 2) * pitch,
          base + street + j * rise + 0.75,
          Math.min(1.3, pitch * 0.62),
          Math.min(2.05, rise - 1.25),
          frame,
          glazing(i, j),
          lime,
          0.03,
        )
    if (gable) {
      const { height: h, width: w, half, windows, bands } = gable
      for (const s of [-1, 1])
        for (let i = 1; i < half.length; i++) {
          const p = ([x, y]: [number, number], z = 0.06): P => [(s * x * w) / 2, eaves + y * h, z]
          const foot = ([x]: [number, number]): P => [(s * x * w) / 2, eaves, 0.06]
          if (half[i - 1][0] !== half[i][0])
            m.face(paint, foot(half[i - 1]), p(half[i - 1]), p(half[i]), foot(half[i]))
          m.beam(p(half[i - 1], 0), p(half[i], 0), 0.24, frame, 0.5)
        }
      for (const y of bands) {
        const x = Math.max(...half.filter((p) => p[1] >= y).map((p) => p[0]))
        m.box(0, eaves + y * h, 0.1, x * w, 0.2, 0.36, frame)
      }
      windows.forEach(([x, y, u, v], i) =>
        sashes(m, x, eaves + y, u, v, frame, glazing(i, 3), lime, 0.08),
      )
      m.detail(1, () => {
        for (const s of [-1, 1])
          for (const [x, y] of [half[1], half[half.length > 10 ? 7 : 6]])
            m.round(
              (s * (x - 0.05) * w) / 2,
              0,
              eaves + y * h,
              eaves + y * h + 0.8,
              0.17,
              0.05,
              frame,
              6,
            )
        m.round(0, 0, eaves + h, eaves + h + 0.6, 0.16, 0.05, frame, 6)
      })
    }
  })
}

/** Basin of the Neptune fountain, measured on the aerial image. */
export const basin = { x: 235.95, z: 552.95, rim: 4.55, water: 3.7 } as const

/** Neptune with his trident above the basin, water jets around him. */
function fountain(m: Builder, y: number) {
  m.at(basin.x, 0, basin.z, 0.3, () => {
    const curb = 0xa79b88
    const { rim: outer, water } = basin
    m.round(0, 0, y - 1, y + 0.16, outer + 0.4, outer + 0.4, curb, 24)
    const n = 24
    const rim = (r: number, i: number, h: number): P => {
      const a = (2 * pi * i) / n
      return [r * Math.cos(a), y + h, r * Math.sin(a)]
    }
    for (let i = 0; i < n; i++) {
      m.face(curb, rim(outer, i, 0), rim(outer, i + 1, 0), rim(outer, i + 1, 0.72), rim(outer, i, 0.72))
      m.face(
        curb,
        rim(outer, i, 0.72),
        rim(outer, i + 1, 0.72),
        rim(water, i + 1, 0.72),
        rim(water, i, 0.72),
      )
      m.face(
        curb,
        rim(water, i, 0.2),
        rim(water, i + 1, 0.2),
        rim(water, i + 1, 0.72),
        rim(water, i, 0.72),
      )
      m.face(accent(pane, 'archGlass'), [0, y + 0.5, 0], rim(water, i, 0.5), rim(water, i + 1, 0.5))
    }
    // Ragged bronze waves carry the bearded figure.
    m.round(0, 0, y + 0.3, y + 1.1, 1.25, 0.8, bronze, 9)
    m.round(0, 0, y + 1.1, y + 2, 0.8, 1.15, bronze, 9)
    m.round(0, 0, y + 2, y + 2.35, 1.15, 0.5, bronze, 9)
    const shard = (a: number, r: number, h: number, rise: number, turn: number) => {
      const p = (q: number, k: number, u: number): P => [q * Math.cos(k), y + u, q * Math.sin(k)]
      m.face(bronze, p(0.45, a - 0.35, h - 0.35), p(0.45, a + 0.35, h), p(r, a + turn, h + rise))
      m.face(
        0x4c5d55,
        p(0.45, a - 0.35, h - 0.35),
        p(r * 0.8, a + turn - 0.25, h + rise - 0.4),
        p(r, a + turn, h + rise),
      )
    }
    for (let i = 0; i < 9; i++) shard(i * 0.7, 1.75 + (i % 3) * 0.2, 1.8, 0.35 + (i % 2) * 0.25, 0.2)
    m.detail(1, () => {
      for (let i = 0; i < 10; i++)
        shard(i * 0.63 + 0.2, 1.15 + (i % 4) * 0.16, 2.6 + (i % 3) * 0.3, 0.25 + (i % 3) * 0.12, -0.3)
    })
    m.at(0, 0, 0, 0.4, () => {
      m.round(0, 0, y + 2.2, y + 3.1, 0.42, 0.36, bronze, 9)
      m.round(0, 0, y + 3.1, y + 3.75, 0.36, 0.52, bronze, 9)
      m.round(0, 0, y + 3.75, y + 4, 0.52, 0.16, bronze, 9)
      m.round(0, 0.05, y + 3.95, y + 4.2, 0.17, 0.25, bronze, 8)
      m.round(0, 0.05, y + 4.2, y + 4.45, 0.25, 0.22, bronze, 8)
      m.round(0, 0.05, y + 4.45, y + 4.6, 0.22, 0.08, bronze, 8)
      // Right arm raised to the trident, left arm spread over the waves.
      m.beam([-0.45, y + 3.75, 0], [-0.95, y + 3.95, 0.3], 0.24, bronze)
      m.beam([-0.95, y + 3.95, 0.3], [-0.85, y + 4.6, 0.45], 0.2, bronze)
      m.beam([0.45, y + 3.7, 0], [1, y + 3.2, 0.35], 0.23, bronze)
      m.beam([1, y + 3.2, 0.35], [1.55, y + 3.35, 0.6], 0.18, bronze)
      m.beam([0.1, y + 1.6, 1], [-1.15, y + 5.55, 0.33], 0.09, bronze)
      m.beam([-1.42, y + 5.45, 0.33], [-0.88, y + 5.62, 0.33], 0.08, bronze)
      for (const k of [-0.26, 0, 0.26])
        m.beam([-1.15 + k, y + 5.55 + k * 0.3, 0.33], [-1.33 + k, y + 6.15 + k * 0.3, 0.3], 0.07, bronze)
    })
    m.detail(1, () => {
      // Water falling from the bronze into the basin.
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + 0.5
        const p = (r: number, h: number): P => [r * Math.cos(a), y + h, r * Math.sin(a)]
        m.beam(p(1.6, 2), p(2.05, 1.75), 0.14, 0xdfe8ea, 0.05)
        m.beam(p(2.05, 1.75), p(2.35, 0.5), 0.24, 0xdfe8ea, 0.06)
      }
    })
    for (let i = 0; i < 6; i++) {
      const a = (pi * i) / 3 + 0.4
      m.round(2.75 * Math.cos(a), 2.75 * Math.sin(a), y + 0.45, y + 1.2, 0.17, 0.06, 0xdfe8ea, 6)
    }
  })
}

function museum(m: Builder) {
  for (const [a, b, top] of [
    [[223.8, 529.1], [241.2, 523.4], 32.3],
    [[241.2, 523.4], [253, 519.5], 29.7],
  ] as [XZ, XZ, number][])
    wall(m, a, b, (n) => {
      m.panel(0, 19.6, 0.05, n - 0.5, 3.9, shadow)
      for (const y of [23.4, 27.3]) m.box(0, y, 0.12, n, 0.5, 0.3, 0x5f7370)
      m.detail(1, () => {
        for (let x = -n / 2 + 0.6; x < n / 2; x += 0.62)
          m.box(x, 23.9, 0.02, 0.05, top - 23.9, 0.09, 0x737a7c)
        for (let i = 0; i < 4; i++) {
          const x = (i - 1.5) * n * 0.2
          m.panel(x, 20.2, 0.08, 2.2, 2.6, 0xa03a2e)
          m.panel(x, 20.35, 0.12, 1.9, 2.3, room)
        }
        m.panel(n * 0.28, 25.2, 0.12, 2.3, 1.7, 0xa03a2e)
        m.panel(n * 0.28, 25.35, 0.16, 2, 1.4, pane)
      })
    })
  // West ends towards the riding line, clad in zinc with a few red window frames.
  for (const [a, b, top, panes] of [
    [
      [213.9, 506.9],
      [215.8, 511.9],
      31.3,
      [
        [-1.3, 23.6, 0.9, 1.1],
        [1.1, 26.9, 1.3, 1.2],
      ],
    ],
    [[218.5, 513.2], [220.1, 518.1], 35.4, [[0.4, 27.2, 1.4, 1.2]]],
    [
      [220.3, 518.5],
      [222.5, 525.3],
      34.4,
      [
        [-1.3, 23.9, 2.7, 1.9],
        [2.1, 27.9, 1, 1.2],
      ],
    ],
  ] as [XZ, XZ, number, number[][]][])
    wall(m, a, b, (n) => {
      m.panel(0, 17, 0.05, n, 4.4, 0xa9a59b)
      m.detail(1, () => {
        for (let x = -n / 2 + 0.3; x < n / 2; x += 0.62)
          m.box(x, 21.4, 0.02, 0.05, top - 21.6, 0.09, 0x737a7c)
        for (const y of [24.6, 28]) m.box(0, y, 0.02, n, 0.06, 0.08, 0x737a7c)
        for (const [x, y, w, h] of panes) {
          m.box(x, y - 0.14, 0.05, w + 0.28, h + 0.28, 0.16, 0x9a3b31)
          m.panel(x, y, 0.15, w, h, pane)
        }
      })
    })
}

/** Front of Markt 8, laid across the shallow bay that LoD2 has in the middle. */
const redHouse: [XZ, XZ] = [
  [268.2, 564.4],
  [256.9, 568.1],
]
/** The lane between Markt 10 and the presbytery is 3.6 m wide. Only the two corners beside the
 * riding line give way, as far as rider and free camera need it. Everything else is as surveyed. */
export const corners: Record<'markt10' | 'presbytery', readonly [from: XZ, to: XZ]> = {
  markt10: [
    [275.64, 564.24],
    [275.05, 564.58],
  ],
  presbytery: [
    [280.77, 569.9],
    [282.06, 569.57],
  ],
}
/** Front and long side of Markt 10. */
const yellowFront: [XZ, XZ] = [corners.markt10[1], [268.54, 565.02]]
const yellowSide: [XZ, XZ] = [[279.44, 580.89], corners.markt10[1]]

/** Hipped mansard of Markt 6. The ridge of the DOM1 runs away from the square. */
function mansard(m: Builder) {
  const corners: XZ[] = [
    [247.1, 572.4],
    [257, 568.9],
    [261.2, 584.6],
    [251.9, 587.6],
  ]
  const middle: XZ = [254.3, 578.4]
  const eaves = corners.map(([x, z]): P => [x, 33.4, z])
  const knee = corners.map(([x, z]): P => [x + (middle[0] - x) * 0.17, 36.4, z + (middle[1] - z) * 0.17])
  const front: P = [253.2, 39.1, 574.6]
  const back: P = [255.6, 39.1, 582]
  corners.forEach((_, i) => m.face(redTile, eaves[i], eaves[(i + 1) % 4], knee[(i + 1) % 4], knee[i]))
  m.face(redTile, knee[0], knee[1], front)
  m.face(redTile, knee[1], knee[2], back, front)
  m.face(redTile, knee[2], knee[3], back)
  m.face(redTile, knee[3], knee[0], front, back)
}

/** Markt 5 and 3 behind the fountain, seen when the ride looks back over the square. */
function eastSide(m: Builder, ground: Ground) {
  const y = ground(222, 561)
  wall(m, [222.3, 567.8], [219.6, 554], (n) => {
    m.box(0, 29.4, 0.2, n + 0.2, 0.3, 0.6, ashlar)
    for (let i = 0; i < 5; i++) {
      const x = ((i - 2) * n) / 5.2
      sashes(m, x, y + 4.5, 1.25, 1.8, ashlar, glazing(i, 1), lime)
      m.detail(1, () => m.box(x, y + 4.35, 0.3, 1.4, 0.3, 0.3, 0xa94a4a))
      // Slated dormers low on the tiled roof.
      m.box(x, 30.4, -1.7, 1.15, 1.75, 2, slateRoof)
      sashes(m, x, 30.7, 0.75, 1.15, lime, glazing(i, 2), lime, -0.7)
    }
    lancet(m, 0, y, 0.12, 2.5, 3.5, ashlar, true, 6)
    m.panel(0, y, 0.2, 1.3, 2.4, 0x3b2a20)
    for (const s of [-1, 1]) {
      m.panel(s * n * 0.3, y + 0.6, 0.08, 2.9, 2.4, ashlar)
      m.panel(s * n * 0.3, y + 0.75, 0.13, 2.6, 2.1, s > 0 ? room : pane)
    }
  })
  wall(m, [222.3, 575.7], [222.3, 567.8], (n) => {
    m.box(0, 30.3, 0.2, n, 0.3, 0.5, 0xc9c3b6)
    m.panel(0, y + 0.3, 0.08, n - 1, 2.5, shadow)
    m.panel(0, y + 0.4, 0.12, n - 1.3, 2.3, room)
    m.box(0, y + 3.1, 0.4, n - 0.4, 0.5, 0.9, 0x3f4a50)
    for (const x of [-n * 0.24, n * 0.24]) sashes(m, x, y + 4.6, 2.1, 1.7, 0xd9d4c8, pane, 0x7d6a5c)
  })
}

export function market(m: Builder, ground: Ground) {
  const red = 0xc4705f,
    yellow = 0xd2c391,
    white = plaster
  shell(m, 'markt', {
    wall: lead,
    roof: 0x858c8f,
    parts: {
      feba: { wall: cream, roof: redTile },
      dae4: { wall: cream, roof: redTile },
      '6990': { wall: red, roof: redTile },
      ff2e: { wall: red, roof: redTile },
      kirK: { wall: yellow, roof: redTile },
      kiqv: { wall: white, roof: redTile },
      kiqa: { wall: white, roof: redTile },
      kiqf: { wall: white, roof: slateRoof },
    },
    corners: Object.values(corners),
  })
  mansard(m)
  eastSide(m, ground)
  museum(m)
  fountain(m, ground(basin.x, basin.z))
  lane(m, ground, yellow)
  // Markt 10, 8 and 6 from east to west.
  front(m, ...yellowFront, {
    base: ground(272, 564),
    eaves: 34.3,
    axes: 2,
    storeys: 3,
    paint: yellow,
    frame: 0x988988,
    gable: shoulders,
  })
  front(m, redHouse[0], redHouse[1], {
    base: ground(263, 566),
    eaves: 34.4,
    axes: 5,
    storeys: 3,
    paint: red,
    frame: ashlar,
    gable: volutes,
    depth: 1,
  })
  front(m, [257, 568.9], [247.1, 572.4], {
    base: ground(252, 570),
    eaves: 33.4,
    axes: 5,
    storeys: 3,
    paint: white,
    frame: ashlar,
    shop: 0xc9ae83,
  })
  shops(m, ground)
  // White presbytery beside the lane, on the rider's left.
  for (const [a, b, axes] of [
    [[278.6, 561.4], corners.presbytery[1], 2],
    [[285.6, 568.7], [288.1, 578.1], 3],
  ] as [XZ, XZ, number][])
    wall(m, a, b, (n) => {
      const y = ground((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
      for (const s of [-1, 1]) m.box(s * (n / 2 - 0.3), y, 0.05, 0.6, 33.3 - y, 0.18, ashlar)
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < axes; i++)
          sashes(
            m,
            ((i - (axes - 1) / 2) * n) / (axes + 0.3),
            y + 1 + j * 3.7,
            1.05,
            1.8,
            ashlar,
            glazing(i, j + 1),
          )
      m.box(0, 33, 0.2, n, 0.3, 0.5, ashlar)
    })
}

/** Long side of Markt 10 on the lane. Two dormers show on the aerial image. The number and
 * the size of the windows are estimated after the front. */
function lane(m: Builder, ground: Ground, paint: number) {
  const mauve = 0x988988
  wall(m, ...yellowSide, (n) => {
    const y = ground(279, 573)
    const axes = 6
    const pitch = (n - 1.2) / axes
    const x = (i: number) => (i - (axes - 1) / 2) * pitch
    m.box(0, y - 1, 0.02, n, 1.7, 0.08, 0xa59a86)
    m.box(0, 34, 0.2, n + 0.1, 0.3, 0.6, mauve)
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < axes; i++) {
        if (j === 0 && i === 2) continue
        sashes(m, x(i), y + 1.2 + j * 3.6, 1.05, 1.75, mauve, glazing(i + 1, j), lime, 0.03)
      }
    m.panel(x(2), y, 0.06, 1.3, 2.5, mauve)
    m.panel(x(2), y, 0.09, 1.05, 2.3, 0x4a3a30)
    for (const s of [-1, 1]) {
      m.box(s * n * 0.2, 34.6, -1.1, 1.5, 1.7, 1.9, paint)
      m.box(s * n * 0.2, 36.3, -1, 1.8, 0.16, 2.2, redTile)
      sashes(m, s * n * 0.2, 34.85, 0.85, 1.15, mauve, glazing(s + 1, 2), lime, -0.13)
    }
  })
}

function shops(m: Builder, ground: Ground) {
  // Arched portal and wide shop windows of the red house.
  wall(m, redHouse[0], redHouse[1], (n) => {
    const y = ground(263, 566)
    lancet(m, 0, y, 0.12, 2.5, 3.7, ashlar, true, 6)
    lancet(m, 0, y, 0.18, 1.6, 3.1, shadow, true, 6)
    m.box(0, y + 3.8, 0.3, 3, 0.35, 0.7, ashlar)
    for (const s of [-1, 1]) {
      m.box(s * 1.25, y, 0.25, 0.4, 3.8, 0.5, ashlar)
      m.panel(s * n * 0.31, y + 0.5, 0.1, n * 0.29, 2.6, ashlar)
      m.panel(s * n * 0.31, y + 0.6, 0.14, n * 0.27, 2.35, room)
    }
  })
  wall(m, [257, 568.9], [247.1, 572.4], (n) => {
    const y = ground(252, 570)
    for (const k of [-1, 0, 1]) {
      lancet(m, k * n * 0.31, y + (k ? 0.5 : 0), 0.1, k ? 2.5 : 1.9, k ? 2.9 : 3.3, quoin, true, 6)
      lancet(
        m,
        k * n * 0.31,
        y + (k ? 0.6 : 0),
        0.15,
        k ? 2.2 : 1.5,
        k ? 2.65 : 3,
        k ? room : shadow,
        true,
        6,
      )
    }
    m.detail(1, () => {
      // Two iron balconies with window boxes.
      for (const s of [-1, 1]) {
        m.box(s * n * 0.28, y + 4, 0.55, n * 0.36, 0.12, 0.9, ashlar)
        m.box(s * n * 0.28, y + 4.95, 1, n * 0.36, 0.06, 0.06, iron)
        for (let i = 0; i < 11; i++)
          m.box(s * n * 0.28 + (i / 10 - 0.5) * n * 0.36, y + 4.1, 1, 0.04, 0.9, 0.04, iron)
        m.box(s * n * 0.28, y + 4.75, 1.12, n * 0.34, 0.25, 0.2, 0xa63a4c)
      }
    })
    // Mansard with three dormers behind the cornice.
    for (const k of [-1, 0, 1]) {
      m.box(k * n * 0.27, 33.9, -0.75, 1.5, 2.1, 1.5, lime)
      sashes(m, k * n * 0.27, 34.2, 1, 1.45, lime, glazing(k + 1, 2), lime, 0)
    }
  })
  wall(m, ...yellowFront, (n) => {
    const y = ground(272, 564)
    const mauve = 0x988988
    m.panel(-1.1, y, 0.08, 1.5, 3.5, mauve)
    m.panel(-1.1, y, 0.11, 1, 3.2, 0x322c2e)
    m.panel(1.2, y + 0.1, 0.08, 2.5, 3.4, mauve)
    m.panel(1.2, y + 0.4, 0.12, 2, 2.9, room)
  })
}
