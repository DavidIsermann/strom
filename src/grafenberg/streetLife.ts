import { DoubleSide, Group, ShapeUtils, Vector2 } from 'three'
import { kind, Part, Sections, streetMaterial } from '../paderborn/life/kit'
import type { Batch, P } from '../messe/geometry'
import type { Circuit } from '../world/course'
import { offset, Path, type Section } from '../world/path'
import type { Field } from './field'
import { profile } from './road'
import data from './streets.json'

const block = 180
const ranges = [28, 85, 255]
const shadows = 38
const steel = 0x626963
const dark = 0x282e2d

/** A single step-through frame in the reserved space between the two stands. */
function bicycle(p: Part) {
  const x = 0.32
  const rim = (v: number, i: number): P => [
    x,
    0.34 + 0.32 * Math.sin((i * Math.PI) / 6),
    v + 0.32 * Math.cos((i * Math.PI) / 6),
  ]
  const rear: P = [x, 0.34, 0.5],
    hub: P = [x, 0.31, 0.06],
    seat: P = [x, 0.89, 0.16]
  const front: P = [x, 0.34, -0.5],
    bar: P = [x, 0.95, -0.36]
  for (const z of [-0.5, 0.5])
    for (let i = 0; i < 12; i++) {
      p.beam(rim(z, i), rim(z, i + 1), 0.032, dark)
      if (i < 6) p.detail(2, () => p.beam(rim(z, i), rim(z, i + 6), 0.006, steel))
    }
  for (const [a, b] of [
    [rear, hub],
    [rear, seat],
    [seat, hub],
    [front, bar],
    [hub, [x, 0.74, -0.41] as P],
  ])
    p.beam(a, b, 0.035, 0x904835)
  p.box(x, 0.89, 0.17, 0.14, 0.05, 0.23, dark)
  p.box(x, 0.95, -0.36, 0.51, 0.035, 0.035, steel)
}

function fitting(p: Part, type: number, along: boolean) {
  switch (type) {
    case 0:
      p.round(
        0,
        0,
        [
          [-0.22, 0.065],
          [0.83, 0.06],
          [0.88, 0.04],
        ],
        dark,
      )
      p.detail(1, () =>
        p.round(
          0,
          0,
          [
            [0.64, 0.064],
            [0.74, 0.064],
          ],
          0xece9df,
        ),
      )
      break
    case 1:
      p.box(0, -0.23, 0.21, 0.064, 1.31, 0.064, steel)
      p.round(
        0,
        0,
        [
          [0.31, 0.16],
          [0.91, 0.195],
        ],
        0x586462,
      )
      p.detail(1, () => {
        p.round(
          0,
          0,
          [
            [0.91, 0.2],
            [0.96, 0.19],
          ],
          dark,
        )
        p.round(
          0,
          0,
          [
            [1.04, 0.21],
            [1.09, 0.13],
          ],
          steel,
        )
      })
      break
    case 2:
      p.box(0, -0.25, 0, 0.12, 1.08, 0.12, steel)
      p.box(0, 0.83, 0, 0.61, 0.7, 0.38, 0xf1bc1c)
      p.detail(1, () => {
        p.box(0, 1.36, -0.2, 0.45, 0.044, 0.037, dark)
        p.box(0, 1.04, -0.195, 0.23, 0.16, 0.015, 0xeeeada)
      })
      break
    case 3:
      for (const x of [-0.45, 0.45]) {
        for (const z of [-0.39, 0.39]) p.beam([x, -0.23, z], [x, 0.77, z], 0.045, steel)
        p.beam([x, 0.75, -0.4], [x, 0.75, 0.4], 0.046, steel)
        p.detail(1, () => p.beam([x, 0.47, -0.4], [x, 0.47, 0.4], 0.035, steel))
      }
      if (Math.round(p.x * 10) % 3) p.detail(1, () => bicycle(p))
      break
    case 4:
      p.round(
        0,
        0,
        [
          [-0.45, 0.068],
          [3.36, 0.059],
        ],
        0x878e88,
      )
      p.box(0, 2.38, -0.15, 0.35, 0.95, 0.21, 0x1e2625)
      p.detail(1, () => p.box(0, 2.32, -0.115, 0.48, 1.07, 0.04, dark))
      for (const [i, tint] of (along
        ? [0x441d16, 0x3f301d, 0x37daa3]
        : [0xe73d27, 0x3f301d, 0x183a2a]
      ).entries()) {
        const h = 3.09 - i * 0.29
        p.box(
          0,
          h,
          -0.265,
          0.18,
          0.18,
          0.03,
          tint,
          along && i === 2 ? kind.go : !along && i === 0 ? kind.stop : 0,
        )
        p.detail(2, () => p.box(0, h + 0.19, -0.32, 0.21, 0.018, 0.14, dark))
      }
      break
  }
}

function path(flat: number[]) {
  const points = []
  for (let i = 0; i < flat.length; i += 2) points.push({ x: flat[i] / 10, z: flat[i + 1] / 10, y: 0 })
  return new Path(points, false)
}

function segments(points: number[], spacing: number, visit: (a: Section, b: Section) => void) {
  const sections = path(points).sections(spacing, 1)
  for (let i = 1; i < sections.length; i++) visit(sections[i - 1], sections[i])
}

/** Split the longest edge until the surface can follow the two-metre DGM mesh. */
function patch(batch: Batch, ground: Field['ground'], flat: number[], type: number) {
  const polygon = path(flat).points.map((p) => new Vector2(p.x, p.z))
  const lift = [0.032, 0.104, 0.024, 0.036][type]
  const at = (p: Vector2): P => [p.x, ground(p.x, p.y) + lift, p.y]
  const color = [0x787777, 0xb5b0a2, 0x889352, 0xb4a693][type]
  const material = [kind.matt, kind.slabs, kind.lawn, kind.slabs][type]
  function triangle(a: Vector2, b: Vector2, c: Vector2): void {
    const u = a.distanceToSquared(b),
      v = b.distanceToSquared(c),
      w = c.distanceToSquared(a)
    if (Math.max(u, v, w) > 16) {
      if (v > u && v >= w) return triangle(b, c, a)
      if (w > u) return triangle(c, a, b)
      const mid = a.clone().lerp(b, 0.5)
      triangle(a, mid, c)
      triangle(mid, b, c)
    } else batch.face(at(a), at(c), at(b), null, color, material)
  }
  for (const [a, b, c] of ShapeUtils.triangulateShape(polygon, []))
    triangle(polygon[a], polygon[b], polygon[c])
  if (type === 1)
    for (const [i, p] of polygon.entries()) {
      const a = at(p),
        b = at(polygon[(i + 1) % polygon.length])
      batch.face(a, b, [b[0], b[1] - 0.18, b[2]], [a[0], a[1] - 0.18, a[2]], 0x8e887b)
    }
}

function garage(batch: Batch, ground: Field['ground'], height: number, points: number[]) {
  const ring = path(points).points.map((p) => new Vector2(p.x, p.z))
  const y = ring.map((p) => ground(p.x, p.y))
  const base = Math.min(...y) - 0.25,
    top = Math.max(...y) + height / 10
  const roof = (p: Vector2): P => [p.x, top, p.y]
  for (const [a, b, c] of ShapeUtils.triangulateShape(ring, []))
    batch.face(roof(ring[a]), roof(ring[c]), roof(ring[b]), null, steel)
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length]
    batch.wall([p.x, p.y], [q.x, q.y], base, top - 0.13, 0xb9ac98, kind.stone)
    batch.wall([p.x, p.y], [q.x, q.y], top - 0.13, top, 0x706961)
  })
}

export function streetLife(course: Circuit, { ground }: Field) {
  const root = new Group()
  root.name = 'Grafenberg · Straßenraum'
  const cells = new Sections(block)
  const at = (x: number, z: number) => cells.at(course.project({ x, z }).distance)
  for (const [type, dx, dz, yaw] of data.furniture) {
    const x = dx / 10,
      z = dz / 10
    const lane = course.at(course.project({ x, z }).distance)
    const along = Math.abs(lane.dx * Math.sin(yaw) + lane.dz * Math.cos(yaw)) > 0.72
    fitting(new Part(cells.at(lane.distance), x, ground(x, z) + 0.05, z, yaw), type, along)
  }
  for (const [height, ...points] of data.garages)
    garage(at(points[0] / 10, points[1] / 10), ground, height, points)
  for (const [type, ...points] of data.plots)
    patch(at(points[0] / 10, points[1] / 10), ground, points, type)
  for (const [from, to, side, end, green] of data.yards) {
    const n = Math.ceil((end - 3.75) / 2)
    for (let s = from; s < to; s += 3) {
      const a = course.at(s, 3.8),
        b = course.at(s + 3, 3.8)
      const point = (p: typeof a, i: number): P => {
        const { x, z } = offset(p, side * (3.75 + ((end - 3.75) * i) / n))
        return [x, ground(x, z) + 0.029, z]
      }
      for (let i = 0; i < n; i++)
        cells
          .at(s)
          .face(
            point(a, i),
            point(a, i + 1),
            point(b, i + 1),
            point(b, i),
            green ? 0x87964e : 0xb1a696,
            green ? kind.lawn : kind.slabs,
          )
    }
  }
  for (const points of data.hedges) {
    const batch = at(points[0] / 10, points[1] / 10)
    segments(points, 1.4, (a, b) => {
      const h = ground(a.x, a.z),
        k = ground(b.x, b.z)
      const high = 1.15 + 0.042 * Math.sin(a.distance * 1.4)
      const ends = [-0.36, 0.36].map((r) => {
        const u = offset(a, r),
          v = offset(b, r)
        const p: P = [u.x, h + high, u.z],
          q: P = [v.x, k + high, v.z]
        batch.face([u.x, h - 0.18, u.z], [v.x, k - 0.18, v.z], q, p, 0x546537, kind.leaf)
        return [p, q]
      })
      batch.face(ends[0][0], ends[0][1], ends[1][1], ends[1][0], 0x748344, kind.leaf)
    })
  }
  // The mapped axes carry a 1435 mm gauge. Keep the flange groove and rail
  // head flush at crossings, including where tracks pass under the bike.
  for (const line of data.rails) {
    const rows = path(line)
      .sections(1.8, 1)
      .map((p) => {
        const { distance } = course.project(p)
        const lane = course.at(distance, 3.8)
        const section = profile(distance)
        const rail = (r: number): P => {
          const { x, z } = offset(p, r)
          const side = (z - lane.z) * lane.dx - (x - lane.x) * lane.dz
          const edge = section[side < 0 ? 1 : 2] / 10
          // Start the descent to the side street outside the lane. An abrupt
          // change in height would bury the last part of a crossing rail.
          const slope = Math.min(1, Math.max(0, (Math.abs(side) - edge - 0.65) / 1.8))
          return [x, ground(x, z) + 0.106 - slope * 0.04, z]
        }
        return {
          distance,
          rails: [-0.7175, 0.7175].map((r) => [rail(r - 0.078), rail(r), rail(r + 0.065)]),
        }
      })
    for (let i = 1; i < rows.length; i++) {
      const batch = cells.at(rows[i].distance)
      for (const [j, [a, b, c]] of rows[i - 1].rails.entries()) {
        const [u, v, w] = rows[i].rails[j]
        batch.face(a, b, v, u, 0x363532)
        batch.face(b, c, w, v, 0xa9a59b)
      }
    }
  }
  const { material, setDusk } = streetMaterial()
  material.name = root.name
  material.side = DoubleSide
  const sections = cells.build(root, material, root.name, ranges, shadows)
  return {
    root,
    update: sections.update,
    setDusk,
    dispose() {
      root.removeFromParent()
      sections.dispose()
      material.dispose()
      root.clear()
    },
  }
}
