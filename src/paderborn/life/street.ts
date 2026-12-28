import { Group, Mesh, MeshStandardMaterial } from 'three'
import type { P } from '../../messe/geometry'
import type { Circuit } from '../../world/course'
import { seeded } from '../../world/path'
import type { Stage } from '../../world/renderer'
import { kind, Part, Sections, streetMaterial } from './kit'
import type { Level } from './level'
import data from './life.json'
import { ranges, SECTION } from './ranges'
import { createYards, hedge } from './yards'

const wood = 0x8a6242,
  iron = 0x3a4042,
  zinc = 0x969c9b,
  stone = 0xa9a18f,
  paper = 0xe9e5d8,
  paint = 0xe7e4da
const rad = Math.PI / 180

function bench(p: Part, back: number, material: number) {
  const slat = material === 1 ? 0x6b7375 : material === 2 ? stone : wood
  if (material === 2) {
    for (const u of [-0.6, 0.6]) p.box(u, -0.2, 0, 0.22, 0.56, 0.4, stone)
    p.box(0, 0.36, 0, 1.7, 0.1, 0.46, stone)
  } else {
    p.box(0, 0.41, 0, 1.75, 0.045, 0.46, slat)
    for (const u of [-0.66, 0.66]) {
      p.box(u, -0.2, -0.17, 0.05, 0.61, 0.05, iron)
      p.box(u, -0.2, 0.19, 0.05, 0.61, 0.05, iron)
      p.detail(1, () => p.box(u, 0.37, 0, 0.05, 0.04, 0.42, iron))
    }
  }
  if (!back) return
  for (const h of [0.58, 0.74]) p.box(0, h, 0.26 + (h - 0.58) * 0.3, 1.75, 0.11, 0.035, slat)
  p.detail(1, () => {
    for (const u of [-0.66, 0.66]) p.beam([u, 0.38, 0.2], [u, 0.85, 0.33], 0.045, iron)
  })
}

function bin(p: Part) {
  p.box(0, -0.2, 0.17, 0.06, 1.2, 0.06, iron)
  p.round(
    0,
    -0.04,
    [
      [0.38, 0.17],
      [0.9, 0.2],
    ],
    0x4b5450,
    8,
  )
  p.detail(1, () =>
    p.round(
      0,
      -0.04,
      [
        [0.9, 0.22],
        [0.95, 0.2],
        [1.02, 0.05],
      ],
      iron,
      8,
    ),
  )
}

function bollard(p: Part) {
  p.round(
    0,
    0,
    [
      [-0.2, 0.06],
      [0.88, 0.055],
      [0.95, 0.02],
    ],
    iron,
    8,
  )
  p.detail(1, () =>
    p.round(
      0,
      0,
      [
        [0.7, 0.064],
        [0.8, 0.063],
      ],
      paint,
      8,
    ),
  )
}

function picnic(p: Part) {
  p.box(0, 0.7, 0, 1.8, 0.05, 0.7, wood)
  for (const v of [-0.66, 0.66]) p.box(0, 0.42, v, 1.8, 0.045, 0.26, wood)
  for (const u of [-0.6, 0.6])
    for (const s of [-1, 1]) p.beam([u, -0.12, s * 0.7], [u, 0.7, s * 0.2], 0.07, 0x6f4e35)
  p.detail(1, () => {
    for (const u of [-0.6, 0.6]) p.box(u, 0.34, 0, 0.05, 0.08, 1.5, 0x6f4e35)
  })
}

function postBox(p: Part) {
  p.box(0, -0.2, 0, 0.1, 0.75, 0.1, iron)
  p.box(0, 0.52, 0, 0.48, 0.78, 0.36, 0xf0bd12)
  p.detail(1, () => {
    p.box(0, 1.13, -0.185, 0.34, 0.035, 0.02, 0x191b1b)
    p.box(0, 0.74, -0.183, 0.28, 0.2, 0.012, 0xf5f1e2)
  })
}

function board(p: Part, map: number) {
  for (const u of [-0.56, 0.56]) p.box(u, -0.3, 0, 0.09, 2.2, 0.09, wood)
  p.box(0, 0.85, 0, 1.06, 0.92, 0.05, 0x59524a)
  p.box(0, 0.9, -0.028, 0.98, 0.82, 0.012, map ? 0xb9c79a : paper)
  p.detail(1, () => {
    p.box(0, 1.9, 0, 1.35, 0.05, 0.3, 0x5d432f)
    // Coloured areas instead of invented text.
    if (map) {
      p.face(
        [-0.44, 1.2, -0.036],
        [-0.1, 1.46, -0.036],
        [0.2, 1.4, -0.036],
        [0.44, 1.62, -0.036],
        0x7fa04f,
      )
      p.box(-0.25, 0.98, -0.036, 0.3, 0.16, 0.004, 0x7ba9c4)
      p.box(0.2, 1.05, -0.036, 0.42, 0.02, 0.004, 0xb2402e)
    } else {
      p.box(-0.22, 1.3, -0.036, 0.42, 0.34, 0.004, 0x8b9c74)
      for (let i = 0; i < 6; i++) p.box(0.24, 1.0 + i * 0.1, -0.036, 0.38, 0.03, 0.004, 0x8d8a82)
    }
  })
}

const frames = [0x27506a, 0x8c2f2a, 0x26292b, 0x4f6d4c, 0xc9c5b8, 0x3a3d63]

/** A parked bike leaning on its hoop. */
function bike(p: Part, color: number, flip: number) {
  const at = (v: number, h: number): P => [0.09 + h * 0.06, h, v * flip]
  const wheel = (v: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n,
        b = ((i + 1) * 2 * Math.PI) / n
      p.beam(
        at(v + 0.32 * Math.cos(a), 0.34 + 0.32 * Math.sin(a)),
        at(v + 0.32 * Math.cos(b), 0.34 + 0.32 * Math.sin(b)),
        0.026,
        0x1d1f20,
      )
    }
  }
  p.detail(1, () => {
    wheel(-0.52, 12)
    wheel(0.52, 12)
    for (const [a, b, w] of [
      [at(0.52, 0.34), at(0.2, 0.86), 0.028],
      [at(0.52, 0.34), at(0.08, 0.3), 0.024],
      [at(0.08, 0.3), at(0.22, 0.92), 0.032],
      [at(0.08, 0.3), at(-0.34, 0.82), 0.036],
      [at(0.18, 0.78), at(-0.36, 0.86), 0.032],
      [at(-0.52, 0.34), at(-0.35, 0.98), 0.03],
    ] as const)
      p.beam(a, b, w, color)
  })
  p.detail(2, () => {
    const [x, , v] = at(0.24, 0.93)
    p.box(x, 0.93, v, 0.11, 0.045, 0.23, 0x222425)
    const [hx, , hv] = at(-0.34, 1)
    p.box(hx, 0.97, hv, 0.5, 0.025, 0.025, 0x2b2e2f)
    for (const v of [-0.52, 0.52])
      for (const a of [0.3, 1.35, 2.4]) {
        const [c, s] = [0.3 * Math.cos(a), 0.3 * Math.sin(a)]
        p.beam(at(v - c, 0.34 - s), at(v + c, 0.34 + s), 0.006, zinc)
      }
  })
}

/** Every hoop stands on its own ground, long rows run up to nine metres along a slope. */
function stands(p: Part, hoops: number, level: Level, random: () => number) {
  for (let i = 0; i < hoops; i++) {
    const [x, , z] = p.point((i - (hoops - 1) / 2) * 0.9, 0, 0)
    const ends = [-0.8, 0, 0.8].map((v) => {
      const q = new Part(p.batch, x, 0, z, p.yaw).point(0, 0, v)
      return level(q[0], q[2])
    })
    const hoop = new Part(p.batch, x, Math.max(...ends), z, p.yaw)
    for (const v of [-0.36, 0.36]) hoop.beam([0, -0.3, v], [0, 0.82, v], 0.05, zinc)
    hoop.beam([0, 0.8, -0.38], [0, 0.8, 0.38], 0.05, zinc)
    // Estimated: nearly every second place is taken.
    if (random() < 0.45)
      bike(hoop, frames[Math.floor(random() * frames.length)], random() < 0.5 ? 1 : -1)
  }
}

/** Yellow disc with a green ring and a green H, as at every bus stop in Germany. */
function flag(p: Part, u: number, v: number) {
  const green = 0x10713a,
    yellow = 0xf4c712
  p.box(u, -0.3, v, 0.06, 2.92, 0.06, zinc)
  const n = 16
  for (const side of [-1, 1]) {
    const rim = (i: number, r: number, off: number): P => {
      const a = (side * i * 2 * Math.PI) / n
      return [u + side * off, 2.36 + r * Math.sin(a), v - 0.27 + r * Math.cos(a)]
    }
    for (let i = 0; i < n; i++)
      p.face(rim(0, 0, 0.034), rim(i + 1, 0.23, 0.034), rim(i, 0.23, 0.034), null, green)
    for (let i = 0; i < n; i++)
      p.face(rim(0, 0, 0.037), rim(i + 1, 0.19, 0.037), rim(i, 0.19, 0.037), null, yellow)
    p.detail(1, () => {
      for (const k of [-1, 1])
        p.box(u + side * 0.04, 2.27, v - 0.27 + k * 0.065, 0.006, 0.19, 0.036, green)
      p.box(u + side * 0.04, 2.345, v - 0.27, 0.006, 0.036, 0.12, green)
    })
  }
  p.detail(1, () => {
    p.box(u, 1.15, v - 0.03, 0.34, 0.52, 0.05, zinc)
    p.box(u, 1.18, v - 0.058, 0.29, 0.46, 0.01, paper)
  })
}

function stop(p: Part, shelter: number, glass: Part | undefined) {
  if (!shelter || !glass) return flag(p, 0, 0.15)
  for (const u of [-1.7, 0, 1.7]) p.box(u, -0.3, 0.6, 0.07, 2.66, 0.07, iron)
  for (const u of [-1.7, 1.7]) p.box(u, -0.3, -0.5, 0.07, 2.62, 0.07, iron)
  p.box(0, 2.32, 0.03, 3.7, 0.11, 1.42, 0x4b5152)
  p.box(-0.2, 0.44, 0.38, 2.3, 0.05, 0.36, wood)
  p.detail(1, () => {
    for (const u of [-1.2, 0.8]) p.box(u, 0, 0.42, 0.06, 0.44, 0.06, iron)
    for (const h of [0.22, 2.1]) p.box(0, h, 0.6, 3.4, 0.05, 0.04, iron)
    p.box(1.28, 0.95, 0.545, 0.62, 0.9, 0.03, paper)
  })
  glass.box(0, 0.27, 0.6, 3.3, 1.83, 0.016, 0xffffff)
  for (const u of [-1.7, 1.7]) glass.box(u, 0.27, 0.05, 0.016, 1.83, 1, 0xffffff)
  flag(p, 1.95, -0.45)
}

function gate(p: Part, width: number) {
  p.box(-width / 2, -0.4, 0, 0.16, 1.45, 0.16, 0xc9c6bb)
  p.box(width / 2, -0.4, 0, 0.09, 1.36, 0.09, 0xc9c6bb)
  const n = 7
  for (let i = 0; i < n; i++) {
    const w = width / n
    p.box(-width / 2 + (i + 0.5) * w, 0.94, 0, w, 0.09, 0.07, i % 2 ? paint : 0xb3322b)
  }
}

/** Signal head towards the traffic. The loop always has a green light. */
function signal(p: Part, go: boolean) {
  p.round(
    0,
    0,
    [
      [-0.4, 0.07],
      [3.3, 0.055],
    ],
    zinc,
    6,
  )
  p.box(0, 2.42, -0.16, 0.3, 0.9, 0.2, 0x1f2523)
  p.detail(1, () => p.box(0, 2.36, -0.13, 0.46, 1.02, 0.03, 0x262c2a))
  const lamps = [
    [2.96, go ? 0x3d1714 : 0xff3a24, go ? 0 : kind.stop],
    [2.7, 0x3b2f12, 0],
    [2.44, go ? 0x2cf08c : 0x0f3322, go ? kind.go : 0],
  ] as const
  for (const [h, color, id] of lamps) p.box(0, h, -0.265, 0.17, 0.17, 0.012, color, id)
  p.detail(2, () => {
    for (const [h] of lamps) p.box(0, h + 0.18, -0.33, 0.2, 0.015, 0.14, 0x1f2523)
    p.box(0, 0.98, -0.1, 0.12, 0.2, 0.1, 0xe2b21a)
  })
}

function table(p: Part, parasol: number) {
  p.round(
    0,
    0,
    [
      [0.7, 0.36],
      [0.735, 0.36],
    ],
    0xb7aa91,
    10,
  )
  p.round(
    0,
    0,
    [
      [0, 0.2],
      [0.05, 0.03],
      [0.7, 0.03],
    ],
    iron,
    6,
  )
  for (const s of [-1, 1]) {
    p.box(0, 0.43, s * 0.68, 0.42, 0.04, 0.4, 0x9b7b56)
    p.box(0, 0.55, s * 0.88, 0.42, 0.32, 0.03, 0x9b7b56)
    p.detail(1, () => {
      for (const u of [-0.18, 0.18])
        for (const v of [0.5, 0.86]) p.box(u, 0, s * v, 0.025, v > 0.7 ? 0.86 : 0.43, 0.025, iron)
    })
  }
  if (!parasol) return
  p.round(
    0,
    0,
    [
      [0.7, 0.022],
      [2.3, 0.022],
    ],
    paint,
    6,
  )
  p.round(
    0,
    0,
    [
      [2.08, 0.95],
      [2.42, 0.03],
    ],
    0xece3cd,
    8,
  )
  // Seen from below as well.
  p.round(
    0,
    0,
    [
      [2.07, 0.001],
      [2.08, 0.95],
    ],
    0xd4c9b0,
    8,
  )
}

const mesh = 0x4d5a50
function fence(p: (i: number, u?: number) => Part, segments: number, high: number, material: number) {
  const color = material === 1 ? 0x84684a : mesh
  for (let i = 0; i < segments; i++) {
    const a = p(i),
      b = p(i + 1)
    const rail = (h: number, w: number) => a.batch.beam(a.point(0, h, 0), b.point(0, h, 0), w, color)
    a.box(0, -0.35, 0, 0.07, high + 0.4, 0.07, color)
    if (i === segments - 1) b.box(0, -0.35, 0, 0.07, high + 0.4, 0.07, color)
    rail(high - 0.06, 0.045)
    rail(0.22, 0.045)
    const span = Math.hypot(b.x - a.x, b.z - a.z)
    const slat = (d: number, w: number) => {
      const t = d / span
      const x = a.x + (b.x - a.x) * t,
        z = a.z + (b.z - a.z) * t,
        y = a.y + (b.y - a.y) * t
      new Part(a.batch, x, y, z, a.yaw).box(0, 0.1, 0, w, high - 0.12, 0.018, color)
    }
    if (material === 1) for (let d = 0.12; d < span; d += 0.24) slat(d, 0.13)
    else {
      a.detail(1, () => {
        for (const f of [0.4, 0.6, 0.8]) rail(high * f, 0.012)
      })
      // Close mesh only from close up.
      a.detail(2, () => {
        for (let d = 0.2; d < span; d += 0.2) slat(d, 0.012)
      })
    }
  }
}

const masonry = [0xb4aa97, 0x8a6242, 0x7d8482, 0xa89f8b, 0x91503d]
function wall(p: (i: number) => Part, segments: number, high: number, material: number) {
  const color = masonry[material]
  const bond = material === 4 ? kind.brick : material === 1 || material === 2 ? kind.matt : kind.stone
  const half = 0.15
  let along = 0
  for (let i = 0; i < segments; i++) {
    const a = p(i),
      b = p(i + 1)
    const span = Math.hypot(b.x - a.x, b.z - a.z)
    const block = (r: number, low: number, top: number, tint: number, id: number = kind.matt) => {
      // The front looks along -v, so both faces run parallel to the line.
      const corner = (q: Part, side: number, h: number): P => {
        return [q.x + (-(b.z - a.z) / span) * side * r, q.y + h, q.z + ((b.x - a.x) / span) * side * r]
      }
      const batch = a.batch
      batch.face(
        corner(a, 1, low),
        corner(b, 1, low),
        corner(b, 1, top),
        corner(a, 1, top),
        tint,
        id,
        along,
      )
      batch.face(
        corner(b, -1, low),
        corner(a, -1, low),
        corner(a, -1, top),
        corner(b, -1, top),
        tint,
        id,
        -along - span,
      )
      batch.face(corner(a, 1, top), corner(b, 1, top), corner(b, -1, top), corner(a, -1, top), tint)
      if (i === 0)
        batch.face(corner(a, -1, low), corner(a, 1, low), corner(a, 1, top), corner(a, -1, top), tint)
      if (i === segments - 1)
        batch.face(corner(b, 1, low), corner(b, -1, low), corner(b, -1, top), corner(b, 1, top), tint)
    }
    block(half, -0.5, high - 0.07, color, bond)
    block(half + 0.035, high - 0.07, high, 0xc2baa8)
    along += span
  }
}

function rail(p: (i: number) => Part, segments: number, high: number) {
  for (let i = 0; i < segments; i++) {
    const a = p(i),
      b = p(i + 1)
    a.box(0, -0.4, 0, 0.1, high + 0.36, 0.08, zinc)
    for (const h of [high - 0.08, high - 0.24])
      a.batch.beam(a.point(0, h, 0), b.point(0, h, 0), 0.13, 0xb2b7b5)
  }
}

/** Everything that stands beside the loop and never moves. */
export function createStreet(course: Circuit, level: Level): Stage {
  const root = new Group()
  root.name = 'Paderborn · Straßenmöbel'
  const sections = new Sections(SECTION),
    panes = new Sections(1e9)
  const random = seeded(8517)
  const part = (row: readonly unknown[]) => {
    const [x, z, yaw] = row as number[]
    const at = { x: x / 10, z: z / 10 }
    const { distance } = level.locate(at.x, at.z)
    return new Part(sections.at(distance), at.x, level(at.x, at.z), at.z, yaw * rad)
  }
  for (const row of data.bench) bench(part(row), row[3], row[4])
  for (const row of data.bin) bin(part(row))
  for (const row of data.bollard) bollard(part(row))
  for (const row of data.picnic) picnic(part(row))
  for (const row of data.post) postBox(part(row))
  for (const row of data.board) board(part(row), row[3])
  for (const row of data.stands) stands(part(row), row[3], level, random)
  for (const row of data.gate) gate(part(row), row[3] / 10)
  for (const row of data.tables) table(part(row), row[3])
  for (const row of data.stop) {
    const p = part(row)
    stop(p, row[3] as number, row[3] ? new Part(panes.at(0), p.x, p.y, p.z, p.yaw) : undefined)
  }
  for (const row of data.signals) {
    const p = part(row)
    const { distance, separation } = level.locate(p.x, p.z)
    const { dx, dz } = course.at(distance)
    const along = Math.abs(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) > 0.7
    signal(p, along && separation < 7)
  }
  for (const [x, z, yaw, from, to, zebra, on] of data.crossings) {
    const p = part([x, z, yaw])
    // Follow the crossfall on side streets. On the loop the road is level from side to side.
    const base = level.locate(p.x, p.z).distance
    const flat = (u: number, v: number): P => {
      const [px, , pz] = p.point(u, 0, v)
      const y = on ? course.at(base - v).y : level(px, pz)
      return [px, y + 0.012, pz]
    }
    const patch = (u0: number, u1: number, v0: number, v1: number) =>
      p.batch.face(flat(u0, v1), flat(u1, v1), flat(u1, v0), flat(u0, v0), paint)
    const [a, b] = [from / 10, to / 10]
    if (zebra) {
      const n = Math.max(3, Math.floor((b - a + 0.5) / 1))
      const inset = (b - a - (n - 0.5)) / 2
      for (let i = 0; i < n; i++)
        for (const v of [-2, -0.67, 0.67]) patch(a + inset + i, a + inset + i + 0.5, v, v + 1.334)
    } else
      for (const v of [-2, 1.88])
        for (let u = a + 0.25; u < b - 0.4; u += 0.7) patch(u, u + 0.45, v, v + 0.12)
  }
  for (const row of data.barriers) {
    const [type, material, high] = row
    const points: [number, number][] = []
    for (let i = 3; i < row.length; i += 2) points.push([row[i] / 10, row[i + 1] / 10])
    for (let i = 1; i < points.length; i++) {
      const [ax, az] = points[i - 1],
        [bx, bz] = points[i]
      const length = Math.hypot(bx - ax, bz - az)
      const n = Math.max(1, Math.round(length / 2.5))
      const batch = sections.at(level.locate((ax + bx) / 2, (az + bz) / 2).distance)
      const yaw = Math.atan2(-(bz - az), bx - ax)
      const at = (k: number) => {
        const x = ax + ((bx - ax) * k) / n,
          z = az + ((bz - az) * k) / n
        return new Part(batch, x, level(x, z), z, yaw)
      }
      if (type === 0) fence(at, n, high / 10, material)
      else if (type === 3) rail(at, n, high / 10)
      // The terrain grid cannot hold a step. Of a retaining wall only the coping shows.
      else wall(at, n, type === 2 ? Math.min(0.5, high / 10) : high / 10, material)
    }
  }
  data.hedges.forEach(([high, ...p], i) => {
    const line = Array.from({ length: p.length / 2 }, (_, k): [number, number] => [
      p[2 * k] / 10,
      p[2 * k + 1] / 10,
    ])
    hedge(sections, level, high / 10, line, 900 + i)
  })
  const { material, setDusk } = streetMaterial()
  const cells = sections.build(root, material, 'Möbel', ranges.street, ranges.streetShadow)
  const yards = createYards(root, material, course, level, SECTION, ranges.yards)
  const pane = new MeshStandardMaterial({
    color: 0xa9bfc4,
    transparent: true,
    opacity: 0.24,
    roughness: 0.12,
    depthWrite: false,
  })
  pane.name = 'Paderborn · Glas der Wartehallen'
  const glass = panes.build(root, pane, 'Glas', [0, 0, Infinity], -1)
  const halls = data.stop.filter((s) => s[3]).map(([x, z]) => [Number(x) / 10, Number(z) / 10])
  const glazing = root.children.at(-1) as Mesh
  function update(x: number, z: number) {
    cells.update(x, z)
    yards.update(x, z)
    glazing.visible = halls.some(([u, v]) => Math.hypot(u - x, v - z) < ranges.shelterGlass)
  }
  update(course.points[0].x, course.points[0].z)
  return {
    root,
    update,
    setDusk,
    dispose() {
      root.removeFromParent()
      cells.dispose()
      yards.dispose()
      glass.dispose()
      material.dispose()
      pane.dispose()
      root.clear()
    },
  }
}
