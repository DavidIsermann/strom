import type { TreeLayout } from '../trees/progression'
import { BufferGeometry, Float32BufferAttribute, Line3, Vector3 } from 'three'
import { canopy, sprayEdge, type Limb } from '../trees/forms'
import { barkTile, leafTile, profile, size, type Tile } from './atlas'
import type { Model } from './growth'

export type Level = 'near' | 'middle' | 'far'
export const shrubScale = 2.8

// Reduced outlines per leaf tile as right, left and top in the plane of the
// close-up blade. They were fitted to the painted foliage. Two triangles keep
// 93 to 96 % of its opaque area, a single one 72 to 77 %.
type Corner = [u: number, v: number]
const outer: [right: Corner, left: Corner, top: Corner][] = [
  [
    [1, 0.5],
    [0, 0.23],
    [0.3, 1],
  ],
  [
    [1, 0.41],
    [0, 0.24],
    [0.4, 1],
  ],
  [
    [1, 0.5],
    [0, 0.43],
    [0.44, 1],
  ],
  [
    [1, 0.44],
    [0, 0.4],
    [0.44, 1],
  ],
]
const inner: [right: Corner, left: Corner][] = [
  [
    [1, 1],
    [0, 0.63],
  ],
  [
    [1, 0.68],
    [0, 0.94],
  ],
  [
    [1, 0.86],
    [0, 0.86],
  ],
  [
    [1, 0.86],
    [0, 0.86],
  ],
]

export function geometry(model: Model, variant: number, level: Level, layout?: TreeLayout) {
  const pos: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    detail: number[] = [],
    colours: number[] = [],
    indices: number[] = []
  const near = level === 'near'
  const bush = model.species === 'S'
  const scale = 1 / model.height
  const bark = barkTile(model)
  // Where the straightened middle branch passes a joint it no longer has.
  const joints = new Map<Vector3, Vector3>()

  function vertex(
    p: Vector3,
    n: Vector3,
    shade: number,
    tile: Tile,
    u: number,
    v: number,
    sway: number,
  ) {
    pos.push(p.x * scale, p.y * scale, p.z * scale)
    normals.push(n.x, n.y, n.z)
    const sun = sway < 0 ? 0 : Math.max(-0.32, shade - 0.84)
    colours.push(shade * (1 + 0.4 * sun), shade, shade * (1 - 0.46 * sun))
    uv.push((tile[0] + u * tile[2]) / size, 1 - (tile[1] + (1 - v) * tile[3]) / size)
    detail.push(sway, near ? 0 : level === 'middle' ? 1 : 2, bush ? shrubScale : 1)
  }

  function wood({ path, radii, sides }: Limb, index: number) {
    const trunk = sides === 14
    if (!near && !bush && !trunk && sides !== 5) return
    const rings = near || bush ? path.map((_, i) => i) : trunk ? [0, 1, 3, 5, 7, 9, 11, 13] : [0, 2, 4]
    const segments = near ? sides : trunk ? 5 : 3
    layout?.wood.set(index, {
      start: pos.length / 3,
      sides: segments,
      knots: rings,
      count: rings.length * (segments + 1),
    })
    if (!near && !bush && !trunk)
      joints.set(path[3], new Line3(path[2], path[4]).closestPointToPoint(path[3], true, new Vector3()))
    let across = new Vector3(1, 0, 0)
    const dir = new Vector3()
    let length = 0
    const uSpan = trunk ? 1 : Math.min(0.95, radii[0] * 2.8)
    const origin = (1 - uSpan) * ((index * 0.618) % 1)
    for (let i = 0; i < rings.length; i++) {
      const k = rings[i],
        p = path[k]
      if (i) length += p.distanceTo(path[rings[i - 1]])
      dir.subVectors(path[Math.min(k + 1, path.length - 1)], path[Math.max(0, k - 1)]).normalize()
      if (Math.abs(dir.dot(across)) > 0.998) across.set(0, 0, 1)
      const forward = across.clone().cross(dir).normalize()
      across = dir.clone().cross(forward)
      const start = pos.length / 3
      for (let j = 0; j <= segments; j++) {
        const a = (2 * Math.PI * j) / segments
        const n = across.clone().multiplyScalar(Math.cos(a)).addScaledVector(forward, Math.sin(a))
        const furrow = Math.sin(5 * a + p.y * 0.63) * 0.71 + Math.sin(3 * a - 0.36) * 0.38
        const root = trunk ? Math.max(0, Math.min(1, 1 - p.y)) : 0
        const r = radii[k] * (1 + furrow * (0.071 + root * 0.18))
        const point = p.clone().addScaledVector(n, r)
        const shade =
          (1 - root * 0.71) *
          (sides === 6 ? 0.43 : trunk ? 0.93 : i === 0 ? 0.54 : sides > 3 ? 0.85 : 0.66) *
          (1 + furrow * 0.13)
        const h = trunk
          ? 0.05 +
            0.45 * Math.min(1, Math.max(0, p.y) / 3.4) +
            (0.47 * Math.max(0, p.y - 3.4)) / (model.height - 3.4)
          : sides === 6
            ? 0.04 + length * 0.16
            : Math.min(0.97, (bush ? 0.21 : (path[0].y / model.height) * 0.63 + 0.23) + length * 0.031)
        vertex(point, n, shade, bark, 0.025 + 0.95 * (origin + (uSpan * j) / segments), h, -1)
        if (j < segments && i < rings.length - 1) {
          const left = start + j,
            right = left + segments + 1
          indices.push(left, right, left + 1, right, right + 1, left + 1)
        }
      }
      if (near && !bush && sides === 4 && k === path.length - 1) {
        // A visible, uneven end grain on a broken branch.
        indices.push(start, start + 1, start + 2, start, start + 2, start + 3)
      }
    }
  }

  if (level === 'far') {
    for (let i = 0; i < 4; i++) {
      const side = (i % 2) - 0.5,
        top = i >= 2
      const p = new Vector3(side * model.width, top ? model.height : 0, 0)
      const n = new Vector3(side * 1.5, top ? 0.72 : -0.52, 0.5).normalize()
      vertex(p, n, top ? 1 : 0.64, profile(variant), i % 2, top ? 1 : 0, 0)
    }
    indices.push(0, 1, 2, 2, 1, 3)
  } else {
    model.limbs.forEach(wood)
    const sample = canopy(model)
    const normal = new Vector3()
    const ends = new Set(model.limbs.map(({ path }) => path[path.length - 1]))
    const stem = new Line3()
    const reduced = !near && !bush
    const merged = !near && bush
    for (const spray of model.sprays) {
      if (merged && spray.lateral) continue
      const { tip, roll, tile, light } = spray
      const base = merged ? spray.anchor : spray.base
      const across = sprayEdge(base, tip, roll)
      const up = tip.clone().sub(base).normalize().cross(across)
      const width = spray.width * (merged ? 1.35 : 1)
      const first = pos.length / 3
      const image = leafTile(bush ? 2 : tile)
      // Fewer samples of the dark interior would otherwise dim the whole panel.
      const gain = reduced ? 1.02 : merged ? 0.96 : 1
      const point = (u: number, v: number, curl: number, size = 1) => {
        const p = base
          .clone()
          .lerp(tip, v * size)
          .addScaledVector(across, width * size * (u - 0.5))
          .addScaledVector(up, width * curl)
        p.y = Math.max(bush ? 0.03 : 2.55, Math.min(p.y, model.height))
        return p
      }
      const place = (p: Vector3, u: number, v: number) => {
        const ao = sample(p, base, normal)
        vertex(p, normal, ao * light * (0.77 + 0.34 * v) * gain, image, u, v, v * v)
      }
      const blade = (u: number, v: number, curl: number) => place(point(u, v, curl), u, v)
      if (reduced) {
        // Every shoot of the close-up survives in its own plane, so the crown
        // keeps its gaps and its skyline. The outermost one of each twig gets
        // a second triangle for its tip.
        const full = !spray.lateral && ends.has(base)
        layout?.leaves.set(spray, { start: first, count: full ? 4 : 3 })
        const [right, left] = (full ? outer : inner)[tile]
        const size = full ? 1.06 : 1.16
        const a = point(...right, -0.06, size),
          b = point(...left, -0.06, size)
        if (!spray.lateral) {
          // The painted stem replaces the thin wood back to the branch.
          stem.start.copy(joints.get(spray.anchor) ?? spray.anchor)
          stem.end.lerpVectors(a, b, 0.5)
          place(stem.start, 0.5, 0)
        } else place(stem.closestPointToPoint(base, true, new Vector3()), 0.5, 0)
        place(a, ...right)
        place(b, ...left)
        if (full) {
          const top = outer[tile][2]
          place(point(...top, 0.02, size), ...top)
          indices.push(first, first + 2, first + 3, first, first + 3, first + 1)
        } else indices.push(first, first + 2, first + 1)
        continue
      }
      layout?.leaves.set(spray, { start: first, count: near ? 6 : 5 })
      blade(0.5, 0, 0)
      blade(0, 0.39, -0.13)
      blade(1, 0.39, -0.17)
      if (near) {
        blade(0.03, 0.94, -0.21)
        blade(0.97, 0.94, -0.12)
        blade(0.5, 1, 0.12)
        indices.push(
          first,
          first + 1,
          first + 5,
          first + 1,
          first + 3,
          first + 5,
          first,
          first + 5,
          first + 2,
          first + 2,
          first + 5,
          first + 4,
        )
      } else {
        blade(0.03, 1, -0.12)
        blade(0.97, 1, 0.05)
        indices.push(
          first,
          first + 1,
          first + 3,
          first,
          first + 3,
          first + 2,
          first + 2,
          first + 3,
          first + 4,
        )
      }
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geo.setAttribute('color', new Float32BufferAttribute(colours, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setAttribute('detail', new Float32BufferAttribute(detail, 3))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  return geo
}
