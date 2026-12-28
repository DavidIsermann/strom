import { Color, Vector3 } from 'three'
import { offset, seeded } from '../world/path'
import type { Circuit } from '../world/course'
import { Batch, type Ground } from './batch'
import { Kind } from './material'
import { spray } from './crops'

const clay = new Color(0x756047),
  silt = new Color(0x4e492e),
  straw = new Color(0xa1975c)
const grass = new Color(0x88854f),
  reed = new Color(0x717842),
  bark = new Color(0x685340)
const leaves = [0x627742, 0x647948, 0x526936, 0x72804a, 0x6a814e].map((c) => new Color(c))

// Short dry grassed swales. Both banks are above the terrain datum. The
// dark bed is just proud of the mesh, the two outside lips run into it.
const swales = [
  [19536, 19614, 5.7],
  [19621, 19784, 6.1],
  [19865, 19973, -5.7],
  [20385, 20507, 5.62],
  [20578, 20662, 10.1],
  [20708, 20768, 5.8],
  [20977, 21080, -7.2],
  [21170, 21264, -5.72],
  [21336, 21450, -6.14],
  [21486, 21562, -9.6],
  [21672, 21762, -7.75],
  [21814, 21881, -6.58],
  [22513, 22639, -19.5],
  [23014, 23078, -17.5],
  [23202, 23304, -18.5],
]
const profile: [number, number, Color][] = [
  [-1.12, -0.054, straw],
  [-0.81, 0.11, grass],
  [-0.58, 0.176, grass],
  [-0.23, 0.064, clay],
  [0.085, 0.034, silt],
  [0.36, 0.063, reed],
  [0.72, 0.24, grass],
  [1, 0.154, straw],
  [1.39, -0.06, reed],
]

export function margins(course: Circuit, ground: Ground, soil: Batch, edge: Batch, detail: Batch) {
  const rand = seeded(709)
  for (const [from, to, d] of swales) {
    let prev = 0
    for (let s = from; s <= to; s++) {
      const p = course.at(s)
      const fade = Math.min(1, (s - from) / 4, (to - s) / 4)
      const centre = d + Math.sin(s * 0.13) * 0.11 + Math.sin(s * 0.34) * 0.046
      let row = 0
      for (let j = 0; j < profile.length; j++) {
        const [u, h, c] = profile[j]
        const { x, z } = offset(p, centre + Math.sign(d) * (u + rand() * 0.07))
        const rise = (h + 0.084) * fade - 0.084
        const bank = Math.sign(d) * (j === 3 ? 0.63 : j === 5 ? -0.63 : 0)
        const k = soil.vertex(
          x,
          ground(x, z) + rise,
          z,
          c,
          0.72 + rand() * 0.48,
          x,
          z,
          Kind.Soil,
          -p.dz * bank,
          1,
          p.dx * bank,
        )
        if (!j) row = k
        else if (s > from) soil.face(prev + j - 1, k - 1, k, prev + j)
      }
      prev = row
      if (!fade) continue
      for (let j = 0; j < 6; j++) {
        const far = j % 2 === 0
        const right = centre + Math.sign(d) * ((far ? 0.78 : -0.64) + (rand() - 0.5) * 0.51)
        const { x, z } = offset(p, right, 0, rand() - 0.5)
        const light = 0.89 + rand() * 0.52
        const a = Math.atan2(p.dz, p.dx) + (rand() - 0.5) * 2.1
        const l = 0.34 + rand() * 0.51
        const w = 0.34 + 0.29 * rand() + 0.083 * Math.sin(s * 0.43)
        spray(
          j < 2 ? edge : detail,
          3,
          x,
          ground(x, z) - 0.046,
          z,
          l * Math.cos(a),
          l * Math.sin(a),
          (w + 0.081) * fade,
          rand() < 0.4 ? reed : grass,
          light,
          0.8,
          0.057,
          0.032,
        )
      }
    }
  }
}

function limb(batch: Batch, a: Vector3, b: Vector3, r: number, end: number) {
  const axis = b.clone().sub(a).normalize()
  const lateral = new Vector3(axis.y, -axis.x, 0).normalize()
  const normal = new Vector3()
  for (let i = 0; i <= 6; i++) {
    normal.copy(lateral).applyAxisAngle(axis, (i * Math.PI) / 3)
    const k = batch.vertex(
      a.x + normal.x * r,
      a.y + normal.y * r,
      a.z + normal.z * r,
      bark,
      0.7,
      i * 0.18,
      0,
      Kind.Bark,
      normal.x,
      normal.y,
      normal.z,
    )
    batch.vertex(
      b.x + normal.x * end,
      b.y + normal.y * end,
      b.z + normal.z * end,
      bark,
      1,
      i * 0.18,
      b.distanceTo(a),
      Kind.Bark,
      normal.x,
      normal.y,
      normal.z,
    )
    if (i) batch.face(k - 2, k - 1, k + 1, k)
  }
}

// Small groups of pollards and thorn thickets. Large landward gaps between
// groups leave the church and the works on the opposite bank in view.
const sites = [
  [19571, 13, 1.4],
  [19573, 14, 1.9],
  [19577, 15, 2.1],
  [19582, 16, 1.5],
  [19697, 24, 1.6],
  [19700, 25, 2.2],
  [19703, 27, 1.8],
  [19752, 26, 6.5],
  [19764, 25, 4.8],
  [19766, 24, 1.9],
  [20113, -26, 1.6],
  [20116, -24, 2.2],
  [20119, -23, 1.4],
  [20223, -20, 1.7],
  [20263, -19, 7.1],
  [20272, -24, 5.1],
  [20285, -24, 6.3],
  [20284, -12, 1.5],
  [20287, -13, 2.2],
  [20290, -14, 2.4],
  [20294, -15, 1.5],
  [20596, 17, 1.6],
  [20599, 18, 2.2],
  [20603, 21, 5.5],
  [20607, 23, 1.9],
  [20611, 24, 1.7],
  [20878, 15, 1.6],
  [20880, 14, 2.3],
  [20884, 14, 1.7],
  [21250, -12, 5.6],
  [21257, -13, 2.3],
  [21260, -13, 2.1],
  [21262, -13, 1.4],
  [21578, -12, 1.8],
  [21580, -12, 2.3],
  [21583, -11, 2],
  [21585, -11, 1.5],
  [21695, -28, 6.4],
  [21704, -28, 5.1],
  [21710, -31, 5.8],
  [21842, -17, 1.4],
  [21845, -17, 2.1],
  [21849, -17, 2.2],
  [21852, -18, 1.9],
  [21857, -19, 6.6],
  [21868, -22, 5.8],
  [22185, -28, 2.3],
  [22188, -28, 2.9],
  [22191, -29, 2.2],
  [22501, -27, 1.4],
  [22504, -26, 2.3],
  [22507, -26, 1.8],
  [22647, -26, 1.7],
  [22651, -24, 2.3],
  [22655, -24, 1.8],
  [23384, -17, 1.4],
  [23387, -17, 2.2],
  [23391, -16, 1.8],
  [23760, -12, 1.6],
  [23764, -12, 1.8],
  [23767, -13, 1.3],
]
export function pollards(course: Circuit, ground: Ground, solid: Batch, foliage: Batch) {
  const rand = seeded(7941)
  for (const [s, d, h] of sites) {
    const { x, z } = offset(course.at(s), d)
    const base = ground(x, z)
    const tree = h > 4
    const trunk = new Vector3(x, base - 0.17, z)
    const fork = new Vector3(x + rand() * 0.31, base + h * (tree ? 0.32 : 0.08), z - 0.136)
    if (tree) limb(solid, trunk, fork, h * 0.046, h * 0.036)
    for (let i = 0; i < 10; i++) {
      const a = i * 2.399
      const u = x + 0.67 * Math.cos(a),
        v = z + 0.67 * Math.sin(a)
      spray(
        foliage,
        3,
        u,
        ground(u, v) - 0.05,
        v,
        Math.cos(a),
        Math.sin(a),
        0.31 + 0.3 * rand(),
        grass,
        1,
        0.46,
      )
    }
    const color = leaves[Math.floor(rand() * leaves.length)]
    for (let i = 0; i < (tree ? 11 : 6); i++) {
      const a = i * 2.399 + rand() * 0.18
      const r = h * Math.sqrt(rand()) * (tree ? 0.32 : 0.49)
      const b = new Vector3(
        x + Math.cos(a) * r,
        base + h * (0.68 + rand() * 0.18) - 0.49 * r,
        z + Math.sin(a) * r,
      )
      if (tree) limb(solid, fork, b, 0.092, 0.032)
      const span = h * (tree ? 0.31 : 0.46)
      for (let j = 0; j < (tree ? 13 : 7); j++) {
        const heading = j * 2.4 + a,
          t = rand() * 6.28
        const u = Math.cos(t) * span * 0.57,
          v = Math.sin(t) * span * 0.57
        const w = span * (0.46 + 0.33 * rand())
        const y = b.y + span * (rand() - 0.92)
        const start = tree ? y : j < 4 ? base - 0.31 : Math.max(base - 0.105, y - 0.33)
        const height = tree ? w * 1.79 : w * 2.26
        spray(
          foliage,
          2,
          b.x + u,
          start,
          b.z + v,
          w * Math.cos(heading),
          w * Math.sin(heading),
          height,
          color,
          (0.72 + rand() * 0.37) * (0.87 + (0.22 * (y - base)) / h),
          0.68,
          u * 0.41,
          v * 0.41,
          0.59,
        )
      }
    }
  }
}

// Irregular patches on the recently reworked dike and the cropped sward
// in the wooden paddock. Distances leave the gate, shelter and drives open.
const patches = [
  [19510, 19616, 3.83, 11, 0],
  [19622, 19793, 3.82, 15, 0],
  [19661, 19786, 15, 34, 0],
  [19648, 19771, -3.91, -8.12, 0],
  [19869, 19966, -3.8, -7, 0],
  [20218, 20299, -6.8, -20.4, 1],
  [20382, 20504, 3.78, 6.1, 0],
  [20567, 20656, 3.82, 17, 0],
  [20662, 20714, 3.9, 10.5, 0],
  [21684, 21748, -8, -24, 1],
  [21822, 21892, -10, -27, 1],
]
const pasture = new Color(0x788749)
const poppy = new Color(0xc03322),
  cornflower = new Color(0x586cc6)
export function pastureEdges(course: Circuit, ground: Ground, soil: Batch, detail: Batch) {
  const rand = seeded(16179)
  for (const [a, b, start, end, meadow] of patches) {
    const n = Math.max(4, Math.ceil(Math.abs(end - start) / 1.59))
    const rgb = meadow ? pasture : straw
    // Flowers add their own vertices to the soil batch between two knots.
    // Store the actual row indices rather than assuming contiguous indices.
    let previous: number[] = []
    for (let s = a; s <= b; s++) {
      const row: number[] = []
      const p = course.at(s)
      const fade = Math.min(1, (s - a) / 8, (b - s) / 8)
      for (let j = 0; j <= n; j++) {
        const d = start + ((end - start) * j) / n
        const { x, z } = offset(p, d)
        const edge = Math.min(1, j * 0.61, (n - j) * 0.37) * fade
        const tuft = Math.sin(s * 0.37 - d * 0.58) + Math.sin(s * 0.17 + d)
        const y = ground(x, z)
        const amount = edge * (0.75 + tuft * 0.12 + rand() * 0.16)
        const worn = meadow && Math.abs(s - 20229) < 4 && d > -10
        const k = soil.vertex(
          x,
          y - 0.025 + edge * 0.091,
          z,
          worn ? clay : rgb,
          0.78 + rand() * 0.33,
          x,
          z,
          Kind.Meadow + amount * (meadow ? 1 : 0.69),
        )
        row.push(k)
        if (s > a && j > 0) soil.face(row[j - 1], previous[j - 1], previous[j], k)
        if (edge < 0.4 || worn || rand() > (meadow ? 0.46 : 0.71) + tuft * 0.21) continue
        const angle = rand() * 6.28,
          radius = Math.min(Math.abs(d) - 3.62, 0.47 + rand() * 0.57)
        const h = meadow ? 0.2 + rand() * 0.19 : 0.23 + rand() * 0.34
        const root = 0.086 + 0.031 * Math.cos(angle)
        spray(
          detail,
          3,
          x,
          y - root,
          z,
          radius * Math.cos(angle),
          radius * Math.sin(angle),
          h + root,
          rand() > 0.37 ? grass : straw,
          1.08 + rand() * 0.25,
          h,
          0.07,
          0.02,
        )
        if (!meadow && Math.sin(s * 0.48) > 0.74 && tuft > 0.31 && rand() < 0.38) {
          const color = rand() < 0.61 ? poppy : cornflower
          for (let t = 0; t < 3; t++) {
            const cx = x + 0.26 * (rand() - 0.5),
              cz = z + 0.28 * (rand() - 0.5)
            const cy = y + h * (0.78 + rand() * 0.33)
            const id = soil.vertex(cx, cy, cz, color, 0.47)
            for (let l = 0; l <= 5; l++) {
              const az = l * Math.PI * 0.4
              const tip = soil.vertex(
                cx + 0.037 * Math.cos(az),
                cy + 0.019 + 0.013 * rand(),
                cz + 0.037 * Math.sin(az),
                color,
                1.25,
              )
              if (l) soil.face(id, tip, tip - 1)
            }
          }
        }
      }
      previous = row
    }
  }
}
