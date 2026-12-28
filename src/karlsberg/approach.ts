import { BufferGeometry, Float32BufferAttribute } from 'three'
import type { Ground } from '../am-strom/mesh'
import { sections, spans } from '../havel-course'
import { roadWidth } from '../havelweg/profile'
import type { Circuit } from '../world/course'
import { clamp, mix, seeded, type XYZ } from '../world/path'
import { across, drive, square, type Row } from './drive'
import { level, type Yard } from './masonry'
import { settSize, tile, type Slab } from './surfaces'
import { contact } from './terrace'

type World = (u: number, v: number) => { x: number; z: number }
type Tint = [number, number, number]
const smooth = (n: number) => {
  const t = clamp(n, 0, 1)
  return t * t * (3 - 2 * t)
}
const bed = 0.035
const upstand = 0.085
const quarters = [0, 0.25, 0.5, 0.75, 1]
const samples = quarters.flatMap((s) => quarters.map((t) => [s, t]))

/** Height of the paving. At the mouth it tucks under the asphalt and meets the
 * outer lip of the road's verge strip, like the other side roads. */
export function surfaceLevel(course: Circuit, ground: Ground, world: World, base: number) {
  const profile = roadWidth(sections, spans)
  // Only a few dozen of the 6,147 route segments can reach the mouth.
  const centre = world(-2, 88)
  const near: { from: XYZ; dx: number; dz: number; at: number; length: number }[] = []
  for (let i = 1; i < course.points.length; i++) {
    const from = course.points[i - 1],
      to = course.points[i]
    if (Math.hypot(from.x - centre.x, from.z - centre.z) > 45) continue
    const at = course.distances[i - 1]
    near.push({ from, dx: to.x - from.x, dz: to.z - from.z, at, length: course.distances[i] - at })
  }
  function nearest(x: number, z: number) {
    let separation = Infinity,
      distance = 0
    for (const { from, dx, dz, at, length } of near) {
      const t = clamp(((x - from.x) * dx + (z - from.z) * dz) / (dx * dx + dz * dz), 0, 1)
      const d = Math.hypot(from.x + t * dx - x, from.z + t * dz - z)
      if (d < separation) [separation, distance] = [d, at + t * length]
    }
    return { separation, distance }
  }
  return (u: number, v: number, rise = 0) => {
    const soil = ground(u, v) + bed + rise
    if (v < 78 || !near.length) return soil
    const p = world(u, v)
    const { distance, separation } = nearest(p.x, p.z)
    const depth = separation + profile(distance).left
    if (depth > 4.9) return soil
    const joint = course.position(distance).y - base - 0.065 + 0.028 * smooth((depth - 0.18) / 0.64)
    const edge = ground(u, v) + bed + rise * smooth((depth - 1.6) / 3.3)
    return mix(edge, joint, 1 - smooth((depth - 0.84) / 1.52))
  }
}

/** Granite setts, their gutters and kerbs in one indexed buffer. */
export function pavement(surface: ReturnType<typeof surfaceLevel>, slabs: readonly Slab[]) {
  const position: number[] = [],
    color: number[] = [],
    uv: number[] = [],
    index: number[] = []
  const random = seeded(4693113)
  function vertex(u: number, v: number, y: number, a: number, b: number, tint: Tint) {
    position.push(u, y, v)
    uv.push(a, b)
    color.push(...tint)
    return position.length / 3 - 1
  }

  // Lift a cell where the metre grid of the survey bulges between its corners.
  function settle(...cell: number[]) {
    let missing = 0
    for (const [s, t] of samples) {
      // Same diagonal as the two triangles of the cell.
      const weight = s > t ? [1 - s, s - t, t, 0] : [1 - t, 0, s, t - s]
      const at = (axis: number) =>
        cell.reduce((sum, k, i) => sum + weight[i] * position[3 * k + axis], 0)
      missing = Math.max(missing, surface(at(0), at(2)) - bed + 0.014 - at(1))
    }
    if (missing > 0) for (const k of cell) position[3 * k + 1] += missing
  }

  // Broad stains, polished wheel tracks and damp moss along the banks.
  function patina(u: number, v: number, rim: number, track = 0): Tint {
    const stain =
      Math.sin(u * 0.61 + 1.7 * Math.sin(v * 0.23)) * Math.sin(v * 0.47 - 0.8 * Math.sin(u * 0.31))
    const light = 0.96 + 0.1 * stain + 0.11 * track
    const moss = 1 - smooth(rim / 1.25)
    return [light * (1 - 0.47 * moss), light * (1 - 0.34 * moss), light * (1 - 0.56 * moss)]
  }

  function bay(rows: Row[], inset: number, cells: number, scale: number, shade = 1, tracks = false) {
    let before = -1
    for (const row of rows) {
      const width = Math.hypot(row.right[0] - row.left[0], row.right[1] - row.left[1])
      const start = position.length / 3
      for (let i = 0; i <= cells; i++) {
        const metres = inset + ((width - 2 * inset) * i) / cells
        const [u, v] = across(row, metres / width)
        const rut = tracks ? Math.exp(-(((Math.abs(metres - width / 2) - 1.05) / 0.38) ** 2)) : 0
        const tint = patina(u, v, inset ? 9 : Math.min(metres, width - metres), rut)
        vertex(u, v, surface(u, v), u / scale, v / scale, tint.map((n) => n * shade) as Tint)
      }
      if (before >= 0)
        for (let i = 0; i < cells; i++) {
          const a = before + i,
            b = start + i
          // Rows run towards the tower, columns to the right of its portal.
          index.push(a, a + 1, b + 1, a, b + 1, b)
          settle(a, a + 1, b + 1, b)
        }
      before = start
    }
  }

  // One granite block per row. Its texture is a single sett from the shared
  // tile, so the kerb needs neither another map nor another draw call.
  function blocks(rows: Row[], side: -1 | 1, profile: [number, number, number][], tint: Tint) {
    const at = (row: Row, inward: number) => {
      const width = Math.hypot(row.right[0] - row.left[0], row.right[1] - row.left[1])
      return across(row, side < 0 ? inward / width : 1 - inward / width)
    }
    for (let i = 1; i < rows.length; i++) {
      const [x, y, w, h] = slabs[Math.floor(random() * slabs.length)]
      const grey = 0.86 + 0.27 * random()
      for (let k = 1; k < profile.length; k++) {
        const quad = [
          [rows[i - 1], profile[k - 1], x, y],
          [rows[i - 1], profile[k], x + w, y],
          [rows[i], profile[k], x + w, y + h],
          [rows[i], profile[k - 1], x, y + h],
        ] as const
        const [a, b, c, d] = quad.map(([row, [inward, rise, lift], s, t]) => {
          const [u, v] = at(row, inward)
          return vertex(u, v, surface(u, v, rise) + lift, s, t, tint.map((n) => n * grey) as Tint)
        })
        if (side < 0) index.push(a, b, c, a, c, d)
        else index.push(a, c, b, a, d, c)
      }
    }
  }

  const border: [number, number, number][] = [
    // inward, raised kerb (fades at the road), constant offset
    [-0.24, 0, -0.19],
    [-0.02, upstand, 0],
    [0.14, upstand, 0],
    [0.16, 0, 0.004],
  ]
  const gutter: [number, number, number][] = [
    [0.16, 0, 0.003],
    [0.5, 0, 0.003],
  ]
  bay(drive, 0.48, 10, settSize, 1, true)
  for (const side of [-1, 1] as const) {
    blocks(drive, side, border, [1.24, 1.25, 1.27])
    blocks(drive, side, gutter, [0.94, 0.96, 0.99])
  }
  bay(square, 0, 36, settSize)
  // The square runs out below the turf instead of ending in a hard step.
  const edge: [number, number, number][] = [
    [-0.55, 0, -0.16],
    [0.02, 0, 0.002],
  ]
  for (const side of [-1, 1] as const) blocks(square, side, edge, [0.45, 0.48, 0.34])

  // Small mosaic paving behind the chain, up to the foot of the sandstone.
  const strip = (v: number, right: number): Row => ({ left: [-17.4, v], right: [right, v] })
  bay(
    [22.6, 21.3, 20, 18.7, 17.4].map((v) => strip(v, 27)),
    0,
    30,
    settSize / 2.4,
    1.17,
  )
  bay(
    [17.4, 16.1, 14.8, 13.5, 12.3].map((v) => strip(v, 13.4)),
    0,
    21,
    settSize / 2.4,
    1.17,
  )
  // Kerb between the two, seen as one pale line below the staircase.
  const line = Array.from({ length: 46 }, (_, i): Row => ({
    left: [-17.4 + i, 22.74],
    right: [-17.4 + i, 0],
  }))
  blocks(
    line,
    -1,
    [
      [0, 0, 0.012],
      [0.015, upstand, 0],
      [0.16, upstand, 0],
      [0.2, 0, 0.012],
    ],
    [1.3, 1.29, 1.27],
  )

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(color, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return { geometry, counts: [0, 0, index.length] }
}

/** Upright pieces keep clear of the carriageway and the walkers' line. */
export const signs = {
  stops: [
    [-7.6, 78.3],
    [5.3, 62],
  ],
  entry: [6.7, 84.2],
} as const

function roundel(yard: Yard, u: number, v: number, y: number, r: number, color: number, z: number) {
  const f = yard.trim.shift(u, 0, v)
  const p = (i: number) => f.p(r * Math.cos((i * Math.PI) / 8), y + r * Math.sin((i * Math.PI) / 8), z)
  for (let i = 0; i < 16; i++) f.block.tri(f.p(0, y, z), p(i), p(i + 1), color)
}

export function furniture(yard: Yard) {
  const { trim: t, shade } = yard
  level(yard, 2)
  // Neutral stop signs (StVO 224) on the yellow masts typical for Berlin.
  for (const [u, v] of signs.stops) {
    const y = t.floor(u, v)
    t.rod([u, y - 0.25, v], [u, y + 2.78, v], 0.034, 0xf0b81f, 6)
    t.box(u, y + 2.52, v + 0.05, 0.46, 0.46, 0.022, 0xf3efe2)
    for (const z of [0.066, 0.034]) {
      const out = z > 0.05 ? 0.005 : -0.005
      roundel(yard, u, v, y + 2.52, 0.205, 0x1f6b45, z)
      roundel(yard, u, v, y + 2.52, 0.172, 0xf6c92c, z + out)
      for (const x of [-0.062, 0.062]) t.panel(u + x, y + 2.52, v + z + 2 * out, 0.036, 0.2, 0x1f6b45)
      t.panel(u, y + 2.52, v + z + 2 * out, 0.1, 0.036, 0x1f6b45)
    }
    contact(shade, u, v, 0.55, 0.55)
  }
  // No entry except for scheduled buses, facing the Havelchaussee.
  const [u, v] = signs.entry,
    y = t.floor(u, v)
  t.rod([u, y - 0.25, v], [u, y + 2.86, v], 0.03, 0x9b9f9e, 6)
  roundel(yard, u, v, y + 2.55, 0.3, 0xb52a25, 0.045)
  roundel(yard, u, v, y + 2.55, 0.205, 0xf4f1e8, 0.052)
  roundel(yard, u, v, y + 2.55, 0.3, 0x8c9090, 0.036)
  t.panel(u, y + 2.1, v + 0.045, 0.42, 0.234, 0xffffff, tile.transit)
  contact(shade, u, v, 0.5, 0.5)

  // Weathered paling around the lawn on the north-western side of the podium.
  const line = [
    [13.6, 12.95],
    [19.27, 12.69],
    [21.74, 13.15],
    [25.75, 15.24],
    [29.32, 17.73],
  ]
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1],
      [c, d] = line[i]
    const n = Math.ceil(Math.hypot(c - a, d - b) / 0.17)
    const angle = Math.atan2(d - b, c - a)
    for (let k = 0; k < n; k++) {
      const x = mix(a, c, (k + 0.5) / n),
        z = mix(b, d, (k + 0.5) / n)
      const f = t.shift(x, t.floor(x, z), z, angle)
      f.panel(
        0,
        0.52 + 0.02 * Math.sin(k * 5),
        0,
        0.085,
        0.98,
        k % 4 ? 0x9a856a : 0x857258,
        undefined,
        0.62,
      )
      if (k % 12 === 0) f.box(0, 0.45, -0.08, 0.1, 1.2, 0.1, 0x6f5f4a)
    }
    const rail = (h: number) =>
      t.rod([a, t.floor(a, b) + h, b], [c, t.floor(c, d) + h, d], 0.035, 0x7b6a52)
    rail(0.25)
    rail(0.8)
  }
}
