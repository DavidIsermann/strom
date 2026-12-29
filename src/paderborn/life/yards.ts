import { BufferGeometry, Float32BufferAttribute, Mesh, type Group, type Material } from 'three'
import type { Circuit } from '../../world/course'
import { offset, seeded, type XYZ } from '../../world/path'
import { EDGE } from '../lanes'
import { kind, type Sections } from './kit'
import type { Level } from './level'
import data from './life.json'

/** Steps of front_gardens.py across the road and the height above the terrain. */
const CELL = 0.5
export const LIFT = 0.035
type Band = { from: number; to: number; right: number; near: number; far: number; green: boolean }

/** Paving and planting between the pavement and the houses, one entry per surveyed patch. */
export function bands() {
  const out: Band[] = []
  for (const [side, start, ...v] of data.yards) {
    let s = start
    for (let i = 0; i < v.length; i += 4) {
      const [n, a, b, d] = v.slice(i, i + 4)
      for (const [near, far, green] of [
        [0, a, false],
        [a, b, true],
        [b, d, false],
      ] as const)
        if (far > near)
          out.push({
            from: s,
            to: s + n,
            right: side,
            near: EDGE + near * CELL,
            far: EDGE + far * CELL,
            green,
          })
      s += n
    }
  }
  return out
}

/** Tells whether a place beside the loop lies on one of the patches. */
export function covered() {
  const depth = new Map<number, number>()
  for (const { from, to, right, far } of bands())
    for (let s = from; s < to; s++) {
      const key = right * (s + 1)
      depth.set(key, Math.max(depth.get(key) ?? 0, far))
    }
  return (station: number, lateral: number) => {
    const reach = depth.get(Math.sign(lateral) * (Math.floor(station) + 1))
    return reach !== undefined && Math.abs(lateral) > EDGE && Math.abs(lateral) < reach
  }
}

const slabs = [
  [0.27, 0.26, 0.235],
  [0.215, 0.21, 0.2],
  [0.26, 0.2, 0.175],
]
const soil = [0.115, 0.15, 0.055]
const stone = [0.34, 0.33, 0.3]

/** Sections of the loop that follow the drawn ground and never cast a shadow. */
export function createYards(
  root: Group,
  material: Material,
  course: Circuit,
  level: Level,
  length: number,
  range: number,
) {
  type Patch = { xyz: number[]; tint: number[]; surface: number[] }
  const sections = new Map<number, Patch>()
  function patch(b: Band, near: number, far: number, tint: number[], id: number, lift: number) {
    const cell = Math.floor(b.from / length)
    const to = sections.get(cell) ?? { xyz: [], tint: [], surface: [] }
    sections.set(cell, to)
    const rows = Math.max(1, Math.ceil((b.to - b.from) / 1.5)),
      columns = Math.max(1, Math.ceil((far - near) / 1.5))
    const at = (i: number, j: number) => {
      const s = b.from + ((b.to - b.from) * i) / rows,
        r = near + ((far - near) * j) / columns
      const { x, z } = offset(course.at(s, 3.8), b.right * r)
      return { p: [x, level(x, z) + lift, z], uv: [s, r, id] }
    }
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < columns; j++) {
        const quad = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
        const [p, q, , o] = quad.map((c) => c.p)
        // The inside of a tight bend folds over.
        const area = (q[0] - p[0]) * (o[2] - p[2]) - (q[2] - p[2]) * (o[0] - p[0])
        if (area * b.right < 0.02 * (far - near)) continue
        for (const k of b.right > 0 ? [0, 3, 2, 0, 2, 1] : [0, 1, 2, 0, 2, 3]) {
          to.xyz.push(...quad[k].p)
          to.tint.push(...tint)
          to.surface.push(...quad[k].uv)
        }
      }
  }
  const random = seeded(4711)
  let paving = slabs[0],
    last: Band | undefined
  for (const b of bands()) {
    // One frontage keeps its paving until the houses step back or a new stretch begins.
    if (!last || last.right !== b.right || b.from > last.to || Math.abs(b.far - last.far) > 4)
      paving = slabs[Math.floor(random() * slabs.length)]
    last = b
    if (!b.green) {
      patch(b, b.near, b.far, paving, kind.slabs, 0)
      continue
    }
    patch(b, b.near + 0.09, b.far, soil, kind.lawn, 0)
    patch(b, b.near, b.near + 0.09, stone, kind.matt, 0.02)
  }
  const meshes = Array.from(sections, ([i, { xyz, tint, surface }]) => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(xyz, 3))
    geometry.setAttribute('color', new Float32BufferAttribute(tint, 3))
    geometry.setAttribute('surface', new Float32BufferAttribute(surface, 3))
    geometry.computeVertexNormals()
    geometry.computeBoundingSphere()
    const mesh = new Mesh(geometry, material)
    mesh.name = 'Vorplätze · ' + i
    mesh.receiveShadow = true
    root.add(mesh)
    return mesh
  })
  return {
    update(x: number, z: number) {
      for (const mesh of meshes) {
        const { center, radius } = mesh.geometry.boundingSphere!
        mesh.visible = Math.hypot(center.x - x, center.z - z) - radius < range
      }
    },
    dispose() {
      for (const mesh of meshes) mesh.geometry.dispose()
    },
  }
}

const foliage = [0x47572f, 0x3a4c2b, 0x4d5c33, 0x41522d]
/** Half width and height of the clipped profile, as shares of 0.35 m and of the hedge. */
const profile = [
  [0.8, -0.2],
  [1, 0.45],
  [0.88, 0.9],
  [0.35, 1],
] as const

/** A clipped hedge. Its outline wavers a little, twigs break the edge from close up. */
export function hedge(
  sections: Sections,
  level: Level,
  high: number,
  line: [number, number][],
  seed: number,
) {
  const random = seeded(seed)
  const color = foliage[Math.floor(random() * foliage.length)]
  const rings: { station: number; ring: XYZ[]; out: [number, number] }[] = []
  line.forEach(([x, z], i) => {
    const [bx, bz] = line[Math.min(i + 1, line.length - 1)],
      [ax, az] = line[Math.max(i - 1, 0)]
    const flat = Math.hypot(bx - ax, bz - az) || 1
    const nx = -(bz - az) / flat,
      nz = (bx - ax) / flat
    const add = (x: number, z: number, nx: number, nz: number, end: number) => {
      const y = level(x, z)
      const wide = 0.35 * end,
        top = high * (0.94 + 0.1 * random())
      const point = (side: number, [r, h]: readonly [number, number]): XYZ => {
        const w = side * wide * r * (0.88 + 0.24 * random())
        return {
          x: x + nx * w,
          y: y + top * h * (h > 0 ? 0.7 + 0.3 * Math.min(1, end) : 1),
          z: z + nz * w,
        }
      }
      const ring = [
        ...profile.map((p) => point(-1, p)),
        ...[...profile].reverse().map((p) => point(1, p)),
      ]
      rings.push({ station: level.locate(x, z).distance, ring, out: [nx, nz] })
    }
    add(x, z, nx, nz, i === 0 || i === line.length - 1 ? 0.7 : 1)
    if (i === line.length - 1) return
    const length = Math.hypot(bx - x, bz - z)
    const n = Math.max(1, Math.round(length / 1.2))
    for (let k = 1; k < n; k++)
      add(x + ((bx - x) * k) / n, z + ((bz - z) * k) / n, -(bz - z) / length, (bx - x) / length, 1)
  })
  const batch = sections.at(rings[0].station)
  const p = ({ x, y, z }: XYZ): [number, number, number] => [x, y, z]
  for (let i = 1; i < rings.length; i++) {
    const a = rings[i - 1].ring,
      b = rings[i].ring
    for (let k = 1; k < a.length; k++)
      batch.face(p(a[k - 1]), p(a[k]), p(b[k]), p(b[k - 1]), color, kind.leaf)
  }
  for (const [ring, turn] of [
    [rings[0].ring, 1],
    [rings.at(-1)!.ring, -1],
  ] as const)
    for (let k = 0; k < 3; k++) {
      const quad = [ring[k], ring[7 - k], ring[6 - k], ring[k + 1]].map(p)
      if (turn < 0) quad.reverse()
      batch.face(quad[0], quad[1], quad[2], quad[3], color, kind.leaf)
    }
  // Loose twigs along the shoulders, only in the nearest level.
  const old = batch.level
  batch.level = 2
  for (let i = 1; i < rings.length; i++)
    for (let k = 0; k < 22; k++) {
      const t = random(),
        side = random() < 0.5 ? 0 : 1
      const [a, b] = [rings[i - 1], rings[i]].map(
        (r) => r.ring[side ? 5 - (k % 3) + (k % 3 === 2 ? 1 : 0) : 1 + (k % 3)],
      )
      const x = a.x + (b.x - a.x) * t,
        y = a.y + (b.y - a.y) * t,
        z = a.z + (b.z - a.z) * t
      const turn = random() * 6.28,
        size = 0.022 + 0.028 * random()
      const c = Math.cos(turn) * size,
        s = Math.sin(turn) * size
      const tip: [number, number, number] = [x + s * 1.5, y + size * (0.2 + 0.7 * random()), z - c * 1.5]
      batch.face([x - c, y - 0.02, z - s], [x + c, y - 0.01, z + s], tip, null, color, kind.leaf)
      batch.face([x + c, y - 0.01, z + s], [x - c, y - 0.02, z - s], tip, null, color, kind.leaf)
    }
  batch.level = old
}
