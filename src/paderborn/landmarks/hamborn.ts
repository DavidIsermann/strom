import { type Builder, accent, iron, pane, pi, room, slate, stone } from '../../kaiserswerth/fabric'
import { disc, lancet, sashes } from './openings'
import { gilt, shadow } from './paints'
import { shell, wall, type XZ } from './shell'

/** Local shell limestone in broken courses, dressed stone around the openings. */
const rubble = stone(0xc6b79b)
const dressed = 0xb9a888
const plaster = 0xa3998a
const coping = 0xd9d4c8
const wood = 0x4d2b25
const ochre = 0xd6bb80
const roofing = slate(0x474b52)
const cap = slate(0x6a6d70)

/** Survey of the castle. Storeys are read off the photos between court and eaves. */
export const castle = {
  court: 89,
  floors: [91.2, 95.4],
  course: 94.35,
  cornice: 99.1,
  /** Canopy of the portal in the DOM1. */
  canopy: { west: 1331.5, east: 1335.9, north: 6763.9, south: 6769, top: 94.95 },
} as const

const lit = (i: number, j: number) => ((i * 3 + j * 5) % 7 < 3 ? room : pane)

function window(m: Builder, x: number, y: number, w: number, h: number, glazing: number, z = 0) {
  sashes(m, x, y, w, h, dressed, glazing, wood, z)
}

/** Two storeys on a battered plinth, string course and a cornice on corbels. */
function storeys(m: Builder, width: number, axes: [x: number, w: number][], cornice: number, seed = 0) {
  const { court, floors, course } = castle
  m.box(0, court - 3, 0.05, width, 4.5, 0.3, rubble)
  m.box(0, course, 0.08, width, 0.28, 0.3, dressed)
  m.box(0, cornice, 0.16, width, 0.3, 0.5, dressed)
  floors.forEach((y, j) => axes.forEach(([x, w], i) => window(m, x, y, w, 2.05, lit(i + seed, j))))
  m.detail(1, () => {
    for (let x = -width / 2 + 0.35; x < width / 2; x += 0.62)
      m.box(x, cornice - 0.32, 0.14, 0.24, 0.32, 0.28, dressed)
    axes.forEach(([x, w], i) => {
      if (i % 2 === 0) m.panel(x, court + 0.35, 0.22, w * 0.8, 0.6, shadow)
    })
  })
}

/** Dormer with a little gable. Local +z looks away from the ridge. */
function dormer(m: Builder, x: number, z: number, y: number, angle: number, glazing: number) {
  m.at(x, y, z, angle, () => {
    m.box(0, -0.6, -0.9, 1.3, 2, 1.8, roofing)
    m.panel(0, 0.15, 0.02, 0.86, 1.1, wood)
    m.panel(0, 0.23, 0.05, 0.7, 0.94, glazing)
    for (const s of [-1, 1])
      m.face(roofing, [s * 0.95, 1.3, 0.25], [0, 2, 0.25], [0, 2, -2], [s * 0.95, 1.3, -2])
    m.face(wood, [-0.85, 1.34, 0.03], [0.85, 1.34, 0.03], [0, 1.95, 0.03])
  })
}

function weathercock(m: Builder, y: number, h: number) {
  m.round(0, 0, y - 0.1, y + 0.2, 0.17, 0.17, gilt, 8)
  m.box(0, y, 0, 0.08, h, 0.08, iron)
  m.box(0, y + h * 0.62, 0, 0.7, 0.08, 0.08, iron)
  m.box(0, y + h * 0.62, 0, 0.08, 0.08, 0.7, iron)
}

/** Garden turret under a bell shaped cap. The north-west one has a closed drum, the
 * north-east one an open wooden belfry with a clock below it. */
function turret(m: Builder, x: number, z: number, belfry: boolean) {
  const r = 2.9
  const eaves = belfry ? 102.2 : 102.6
  m.at(x, 0, z, 0, () => {
    m.round(0, 0, 85.4, eaves, r, r, rubble, 20)
    m.round(0, 0, 85.4, 90.4, r + 0.15, r + 0.12, rubble, 20)
    for (const y of [94.35, 98.9]) m.round(0, 0, y, y + 0.28, r + 0.14, r + 0.14, dressed, 20)
    m.round(0, 0, eaves - 0.45, eaves, r + 0.1, r + 0.42, dressed, 20)
    const bell: [number, number][] = [
      [r + 0.55, 0],
      [r + 0.05, 0.32],
      [r - 0.12, 0.95],
      [r - 0.35, 1.7],
      [r - 0.95, 2.45],
      [r - 1.65, 2.95],
    ]
    for (let i = 1; i < bell.length; i++)
      m.round(0, 0, eaves + bell[i - 1][1], eaves + bell[i][1], bell[i - 1][0], bell[i][0], cap, 16)
    const y = eaves + 2.95
    const top = y + (belfry ? 2.35 : 2.3)
    if (belfry) {
      m.round(0, 0, y, y + 0.55, 1.12, 1.05, 0x6d3f31, 8, pi / 8)
      m.round(0, 0, y + 0.55, top, 0.82, 0.82, shadow, 8, pi / 8)
      for (let i = 0; i < 8; i++) {
        const a = pi / 8 + (i * pi) / 4
        m.beam([Math.cos(a), y + 0.5, Math.sin(a)], [Math.cos(a), top, Math.sin(a)], 0.2, 0x6d3f31)
      }
      m.detail(1, () => {
        for (const a of [0, -pi / 2, pi / 2, pi])
          m.at(0, 0, 0, a, () => {
            m.box(0, eaves + 0.75, r - 0.55, 1.25, 1.3, 0.9, cap)
            disc(m, 0, eaves + 1.4, r - 0.08, 0.5, 0xe6e2d5, 14)
            m.beam([0, eaves + 1.4, r - 0.05], [0.26, eaves + 1.55, r - 0.05], 0.06, iron, 0.03)
            m.beam([0, eaves + 1.4, r - 0.05], [0, eaves + 1.8, r - 0.05], 0.05, iron, 0.03)
          })
      })
    } else {
      m.round(0, 0, y, top, 1.08, 0.95, cap, 8, pi / 8)
      m.detail(1, () => {
        for (let i = 0; i < 4; i++)
          m.at(0, 0, 0, (i * pi) / 2, () => m.panel(0, y + 0.5, 1, 0.5, 1.2, shadow))
      })
    }
    m.round(0, 0, top, top + 0.16, 1.4, 1.22, cap, 12)
    m.round(0, 0, top + 0.16, top + 0.75, 1.22, 0.8, cap, 12)
    m.round(0, 0, top + 0.75, top + 1.2, 0.8, 0.1, cap, 12)
    weathercock(m, top + 1.2, 2)
    for (let i = 0; i < 8; i++)
      m.at(0, 0, 0, (i * pi) / 4 + pi / 8, () => {
        for (const [j, h] of [91.6, 96, 99.9].entries())
          if ((i + j) % 2 === 0) window(m, 0, h, 0.95, 1.7, lit(i, j), r - 0.1)
      })
  })
}

/** Stair turret in the corner of the court: stone below, two timbered storeys above. */
function stairTurret(m: Builder) {
  const r = 2.15
  m.at(1331.1, 0, 6760.8, 0, () => {
    m.round(0, 0, 85.4, 94.4, r - 0.1, r - 0.1, rubble, 8, pi / 8)
    m.round(0, 0, 94.4, 94.75, r, r + 0.12, wood, 8, pi / 8)
    m.round(0, 0, 94.75, 100.7, r, r, ochre, 8, pi / 8)
    m.round(0, 0, 100.55, 100.85, r + 0.45, r + 0.5, wood, 8, pi / 8)
    m.round(0, 0, 100.85, 104.6, r + 0.5, 0, roofing, 8, pi / 8)
    weathercock(m, 104.5, 1.5)
    const face = r * Math.cos(pi / 8)
    const half = r * Math.sin(pi / 8)
    for (let i = 0; i < 8; i++)
      m.at(0, 0, 0, (i * pi) / 4, () => {
        m.box(-half, 94.7, face, 0.2, 5.9, 0.14, wood)
        for (const y of [96, 97.7, 98.4, 100.2]) m.box(0, y, face, 2 * half, 0.17, 0.12, wood)
        window(m, 0, 91.4, 0.85, 1.9, pane, face - 0.05)
        m.panel(0, 96.1, face + 0.07, 1.06, 1.6, wood)
        m.panel(0, 96.2, face + 0.1, 0.8, 1.4, lit(i, 1))
        m.panel(0, 98.6, face + 0.07, 0.8, 1.05, wood)
        m.panel(0, 98.7, face + 0.1, 0.58, 0.85, pane)
        m.detail(1, () => {
          m.panel(0, 96.2, face + 0.12, 0.07, 1.4, wood)
          m.panel(0, 97.1, face + 0.12, 0.8, 0.07, wood)
          for (const s of [-1, 1])
            m.beam(
              [s * half * 0.9, 94.85, face + 0.03],
              [s * half * 0.3, 96, face + 0.03],
              0.13,
              wood,
              0.06,
            )
        })
      })
  })
}

/** Canopy with its lace of pierced metal on two stout columns, seven steps up to the door. */
function portal(m: Builder) {
  const { west, east, north, south, top } = castle.canopy
  const z = (north + south) / 2
  const depth = east - west
  // Local x runs from south to north, +z into the court.
  m.at(west, 0, z, -pi / 2, () => {
    const w = south - north
    const floor = 90.45
    m.box(0, top - 0.5, depth / 2, w, 0.42, depth, wood)
    m.box(0, top - 0.08, depth / 2, w + 0.12, 0.1, depth + 0.06, roofing)
    m.box(0, top - 0.85, depth / 2 - 0.2, w - 0.7, 0.36, depth - 0.5, 0x3d2620)
    for (const s of [-1, 1]) {
      const x = s * 1.62
      m.box(x, 88, 1.95, 1.1, 2.75, 1.1, dressed)
      m.round(x, 1.95, 90.75, 91, 0.52, 0.44, dressed, 12)
      m.round(x, 1.95, 91, 93.25, 0.4, 0.35, dressed, 14)
      m.round(x, 1.95, 93.25, 93.55, 0.38, 0.54, dressed, 12)
      m.box(x, 93.55, 1.95, 1.05, 0.55, 1.05, dressed)
      m.box(x, 88, 1, 0.45, 3.1, 1.9, dressed)
    }
    m.box(0, 88, 0.75, 2.9, floor - 88, 1.5, 0x8a5446)
    for (let i = 0; i < 8; i++)
      m.box(
        0,
        88,
        1.5 + i * 0.16,
        2.3 + i * 0.13,
        floor - 88 - (i + 1) * 0.17,
        0.16 + i * 0.32,
        0x8a5446,
      )
    lancet(m, 0, floor, 0.16, 3, 3.6, dressed, true, 7)
    lancet(m, 0, floor, 0.22, 2.35, 3.25, plaster, true, 7)
    lancet(m, 0, floor, 0.28, 1.65, 2.85, 0x2c1a12, true, 6)
    lancet(m, 0, floor, 0.33, 1.45, 2.7, 0x53301d, true, 6)
    m.detail(1, () => {
      for (const s of [-1, 1])
        for (const y of [0.2, 1.05]) m.panel(s * 0.36, floor + y, 0.37, 0.5, 0.7, 0x67402a)
      m.panel(0, floor, 0.37, 0.05, 2, 0x2c1a12)
      for (let i = -15; i <= 15; i++) disc(m, (i * w) / 31, top - 0.27, depth + 0.02, 0.11, 0xd7d8d2, 6)
      for (const s of [-1, 1])
        m.at((s * w) / 2, 0, depth / 2, (-s * pi) / 2, () => {
          for (let i = -13; i <= 13; i++) disc(m, (i * depth) / 27, top - 0.27, 0.02, 0.11, 0xd7d8d2, 6)
        })
    })
  })
}

/** South gable with its white steps, the face the rider comes upon. */
function steppedGable(m: Builder) {
  wall(m, [1320.6, 6773.75], [1331.8, 6773.25], (n) => {
    const half = n / 2
    storeys(
      m,
      n,
      [-3.45, -1.5, 1.05, 3.1].map((x) => [x, 1.1]),
      99.2,
    )
    m.face(rubble, [-half, 99.3, 0.02], [half, 99.3, 0.02], [0, 106.7, 0.02])
    const steps = 8
    for (let i = 0; i < steps; i++) {
      const outer = half + 0.12 - (i * (half - 0.55)) / (steps - 1)
      const w = 1.25
      const y = 99.5 + i * 0.98
      if (i === steps - 1) m.box(0, y, -0.05, 1.5, 1.15, 0.6, coping)
      else for (const s of [-1, 1]) m.box(s * (outer - w / 2), y, -0.05, w, 1.12, 0.6, coping)
    }
    for (const s of [-1, 1])
      m.beam([s * (half - 1.1), 99.9, 0.1], [s * 0.3, 106.3, 0.1], 0.32, coping, 0.4)
    m.panel(0, 99.5, 0.1, 6.5, 2.25, coping)
    m.box(0, 101.75, 0.14, 6.7, 0.2, 0.3, coping)
    ;[-2.55, -0.85, 0.85, 2.55].forEach((x, i) => window(m, x, 99.75, 0.95, 1.8, lit(i, 2), 0.1))
    for (const s of [-1, 1]) {
      disc(m, s * 0.95, 103.65, 0.12, 0.66, coping, 16)
      disc(m, s * 0.95, 103.65, 0.16, 0.48, accent(pane, 'archGlass'), 14)
    }
  })
}

/** Narrow gable above the court with corner stones, a ball and a rider of stone. */
function courtGable(m: Builder) {
  wall(m, [1337.4, 6760.35], [1342.5, 6760.15], (n) => {
    const half = n / 2
    m.box(0, 86, -0.2, n, 13.4, 0.4, rubble)
    m.face(rubble, [-half, 99.4, 0], [half, 99.4, 0], [0, 105.2, 0])
    for (const s of [-1, 1]) {
      m.beam([s * half, 99.3, -0.05], [0, 105.3, -0.05], 0.3, dressed, 0.6)
      m.box(s * (half - 0.05), 98.9, 0, 0.7, 0.7, 0.7, dressed)
      m.box(s * (half - 0.25), 89, 0.03, 0.5, 9.9, 0.1, dressed)
    }
    m.box(0, 105, -0.05, 0.7, 0.8, 0.7, dressed)
    m.round(0, -0.05, 105.8, 106.4, 0.2, 0.42, dressed, 8)
    m.round(0, -0.05, 106.4, 106.9, 0.42, 0.12, dressed, 8)
    m.box(0, 106.9, -0.05, 0.06, 0.8, 0.06, iron)
    for (const y of [castle.course, 98.9]) m.box(0, y, 0.08, n, 0.26, 0.26, dressed)
    for (const [y, w, h] of [
      [91.2, 0.95, 2.1],
      [95.4, 0.95, 2.05],
      [99.7, 0.8, 1.7],
    ])
      for (const s of [-1, 1]) window(m, s * (w / 2 + 0.16), y, w, h, lit(s + 1, Math.round(y)))
    disc(m, 0, 103.05, 0.08, 0.5, dressed, 12)
    disc(m, 0, 103.05, 0.12, 0.32, shadow, 10)
    m.panel(0, 88.6, 0.1, 1.5, 1.9, dressed)
    m.panel(0, 88.6, 0.14, 1.15, 1.7, shadow)
  })
}

/** Coped gable ends of the north wing. */
function eastGable(m: Builder) {
  wall(m, [1350.5, 6759.4], [1350, 6748.7], (n) => {
    storeys(
      m,
      n,
      [-3.6, -0.4, 2.4].map((x) => [x, x === -0.4 ? 1.7 : 1.1]),
      98.9,
      2,
    )
    const ridge = 0.8
    m.beam([-n / 2, 100.2, 0], [ridge, 106.45, 0], 0.34, dressed, 0.6)
    m.beam([n / 2, 101.8, 0], [ridge, 106.45, 0], 0.34, dressed, 0.6)
    ;[-1.7, 0.8, 3.3].forEach((x, i) => window(m, x, 99.6, 0.95, 1.7, lit(i, 4)))
    window(m, ridge, 103, 0.8, 1.35, pane)
    m.box(ridge, 106.2, 0, 0.7, 0.9, 0.7, dressed)
    m.round(ridge, 0, 107.1, 107.7, 0.4, 0.12, dressed, 8)
  })
}

function westFront(m: Builder) {
  const a: XZ = [1319, 6751.2],
    b: XZ = [1320.3, 6773.6]
  wall(m, a, b, (n) => {
    const axes = [-9.4, -6.6, -3.6, -0.4, 3.6, 7.9]
    castle.floors.forEach((y, j) =>
      axes.forEach((x, i) => window(m, x, y, i === 4 && !j ? 2 : 1.1, 2.05, lit(i, j), 0.35)),
    )
    m.box(0, 99.3, 0.2, n, 0.3, 0.7, dressed)
    // Balconies with iron rails above the bays.
    for (const [x, w] of [
      [-9.4, 2],
      [-6.6, 2.4],
      [3.6, 3.8],
    ]) {
      m.box(x, 94.2, 0.95, w, 0.35, 1.4, dressed)
      m.box(x, 95.45, 1.6, w, 0.07, 0.07, iron)
      m.detail(1, () => {
        for (let u = -w / 2; u <= w / 2 + 0.01; u += w / 12) m.box(x + u, 94.5, 1.6, 0.05, 1, 0.05, iron)
      })
    }
  })
}

export function hamborn(m: Builder) {
  shell(m, 'hamborn', {
    wall: rubble,
    roof: roofing,
    parts: { a220: { roof: 0x8f8a80 }, '9180': { roof: 0x8f8a80 } },
  })
  steppedGable(m)
  wall(m, [1331.8, 6773.1], [1331.4, 6762.6], (n) => {
    const { floors, court, course } = castle
    m.box(0, court - 3, 0.05, n, 4.4, 0.25, rubble)
    m.box(0, course, 0.08, n, 0.28, 0.3, dressed)
    m.box(0, 98.9, 0.16, n, 0.3, 0.5, dressed)
    m.panel(1.4, 95.1, 0.05, 3.7, 3.8, plaster)
    for (const x of [-3.7, -2.55])
      for (const y of floors) window(m, x, y, 0.85, 2, lit(Math.round(-x), Math.round(y)))
    for (const k of [-1, 0, 1]) window(m, 1.4 + k * 0.95, floors[1], 0.72, 1.95, room, 0.06)
    window(m, 4.5, floors[1], 0.8, 2, pane)
    window(m, 4.5, floors[0], 0.8, 2, room)
    m.detail(1, () => {
      for (let x = -n / 2 + 0.35; x < n / 2; x += 0.62) m.box(x, 98.58, 0.14, 0.24, 0.32, 0.28, dressed)
    })
  })
  portal(m)
  wall(m, [1332.9, 6760.2], [1337.4, 6760], (n) =>
    storeys(
      m,
      n,
      [
        [-0.7, 1],
        [1.2, 1],
      ],
      99.1,
      1,
    ),
  )
  wall(m, [1342.5, 6759.8], [1350.4, 6759.4], (n) =>
    storeys(
      m,
      n,
      [
        [-2.3, 1.15],
        [0.6, 1.15],
        [2.9, 1.15],
      ],
      99.1,
      4,
    ),
  )
  courtGable(m)
  eastGable(m)
  westFront(m)
  dormer(m, 1330.4, 6767, 100.9, -pi / 2, room)
  dormer(m, 1335.1, 6758.9, 101.2, 0, pane)
  dormer(m, 1345.8, 6758.5, 101.2, 0, room)
  stairTurret(m)
  turret(m, 1318.5, 6747.3, false)
  turret(m, 1350.2, 6745.9, true)
}
