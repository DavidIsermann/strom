import type { TreeLayout } from './progression'
import { BufferGeometry, CatmullRomCurve3, Line3, Float32BufferAttribute, Vector3 } from 'three'
import { atlasSize, bark, shoots, silhouettes, type Tile } from './atlas'
import { random, canopy, sprayEdge, fork, type Limb, type TreeForm } from './forms'

export const levels = { near: 1, middle: 2, far: 4 }
export type Level = keyof typeof levels
export const shrubDistanceScale = 2.5

export function geometry(form: TreeForm, variant: number, level: Level, layout?: TreeLayout) {
  const pos: number[] = []
  const normals: number[] = []
  const colors: number[] = []
  const uv: number[] = []
  const detail: number[] = []
  const indices: number[] = []
  const plane = form.kind === 'plane'
  const near = level === 'near'

  function vertex(
    p: Vector3,
    n: Vector3,
    shade: number,
    tile: Tile,
    u: number,
    v: number,
    sway: number,
  ) {
    const y = p.y / form.height
    pos.push(p.x / form.height, y, p.z / form.height)
    normals.push(n.x, n.y, n.z)
    const open = sway < 0 ? 0 : Math.max(-0.5, shade - 0.84)
    colors.push(shade * (1 + open * 0.42), shade, shade * (1 - open * 0.48))
    uv.push((tile[0] + tile[2] * u) / atlasSize, 1 - (tile[1] + tile[3] * (1 - v)) / atlasSize)
    // A tent function lifts the fork of smaller trees, keeping roots and top fixed.
    const lift = level === 'far' ? 1 : Math.min(y / fork, (1 - y) / (1 - fork))
    detail.push(plane ? lift : 0, sway, levels[level], form.kind === 'bush' ? shrubDistanceScale : 1)
  }

  function wood({ path, radii, sides }: Limb, branch: number) {
    const trunk = sides >= 10
    if (!near && plane && sides === 3) return
    const twig = plane && sides === 3
    let sampled: number[] | undefined
    if (near && sides === 6) {
      // Round the two most visible bends without moving the child joints.
      const curve = new CatmullRomCurve3(path)
      const knots = [0, 1, 1.5, 2, 2.5, 3, 4, 5, 6]
      sampled = knots
      path = knots.map((t) => curve.getPoint(t / 6))
      radii = knots.map((t) => (radii[Math.floor(t)]! + radii[Math.ceil(t)]!) * 0.5)
    }
    const segments = near ? sides : trunk ? 6 : 3
    // Keep every scaffold fork used by a child branch in the middle mesh.
    const rings =
      near || form.kind === 'bush'
        ? path.map((_, i) => i)
        : trunk
          ? [0, 1, plane ? 5 : 6, path.length - 1]
          : sides === 6
            ? [0, 3, 4, 5, 6]
            : [0, path.length - 1]
    layout?.wood.set(branch, {
      start: pos.length / 3,
      sides: segments,
      knots: sampled ?? rings,
      count: twig ? segments + 2 : rings.length * (segments + 1),
    })
    const tile = bark[plane ? 0 : 1]!
    const dir = new Vector3()
    let right = new Vector3(1, 0, 0)
    const span = trunk ? 1 : Math.min(1, radii[0]! * 2.3)
    const offset = (1 - span) * ((branch * 0.618) % 1)
    let length = 0
    for (let k = 0; k < rings.length; k++) {
      const i = rings[k]!
      const point = path[i]!
      if (k) length += point.distanceTo(path[rings[k - 1]!]!)
      dir.subVectors(path[Math.min(path.length - 1, i + 1)]!, path[Math.max(0, i - 1)]!).normalize()
      if (trunk && k === 0) dir.set(0, 1, 0)
      const forward = right.clone().cross(dir).normalize()
      right = dir.clone().cross(forward)
      const index = pos.length / 3
      // Taper the smallest woody forks to a single vertex under the leaves.
      if (twig && k > 0) {
        vertex(point, dir, 0.55, tile, offset + span * 0.5, 0.85, -1)
        break
      }
      for (let s = 0; s <= segments; s++) {
        const angle = (2 * Math.PI * s) / segments
        const n = right.clone().multiplyScalar(Math.cos(angle)).addScaledVector(forward, Math.sin(angle))
        const ridge = 0.8 * Math.sin(angle * 5 + point.y * 0.7) + 0.38 * Math.sin(angle * 3 - 0.71)
        const roots = trunk ? Math.max(0, 1 - point.y) : 0
        const r = radii[i]! * (1 + ridge * (0.055 + roots * 0.26))
        const p = point.clone().addScaledVector(n, r)
        // Darken the foot, the crease around each branch collar and the
        // small interior wood which lies outside the moving shadow map.
        const shade =
          (0.98 + ridge * 0.08) *
          (1 - roots * 0.71) *
          (trunk ? 1 : k === 0 ? 0.56 : sides === 6 ? 0.96 : 0.64)
        const u = offset + span * (variant === 1 ? 1 - s / segments : s / segments)
        const v = trunk
          ? point.y / path.at(-1)!.y
          : sides === 6
            ? length / 8.5
            : 0.28 + 0.21 * (branch % 2) + length / 9
        vertex(p, n, shade, tile, 0.03 + 0.94 * u, 0.03 + 0.94 * Math.min(v, 1), -1)
        if (s < segments && k < rings.length - 1) {
          const a = index + s
          const b = a + segments + 1
          if (twig) indices.push(a, index + segments + 1, a + 1)
          else indices.push(a, b, a + 1, b, b + 1, a + 1)
        }
      }
    }
  }

  // The same main stem in both meshes. On approach the short lateral
  // sprays unfold in different planes around it, so a limb seen edge-on
  // still reads as a group of small leaves.
  function foliage(sample: ReturnType<typeof canopy>) {
    const normal = new Vector3()
    const stem = new Line3()
    const rand = random(83 + variant)
    for (const [i, spray] of form.sprays.entries()) {
      const { anchor, base, tip, light, roll, tile, lateral } = spray

      const bush = form.kind === 'bush'
      const full = spray.diamond
      const start = pos.length / 3
      const count = full ? 4 : 3
      const buds: number[] = []
      layout?.leaves.set(spray, { start, count, buds })
      const right = sprayEdge(base, tip, roll)
      const direction = tip.clone().sub(base)
      const up = direction.clone().normalize().cross(right)
      const span = spray.width * (plane ? (full ? 1.23 : 1.415) : bush ? 1.42 : 1.36)
      function corner(p: Vector3, u: number, v: number, t = tile) {
        p.y = Math.min(form.height, Math.max(plane ? 3.9 : 0.04, p.y))
        const exposure = sample(p, base, normal)
        vertex(p, normal, light * exposure * (0.78 + 0.31 * v), shoots[t], u, v, v * v)
      }
      const top = full ? 0.51 : 0.96
      const drop = span * -0.068
      const basis = base.clone().addScaledVector(direction, top).addScaledVector(up, drop)
      const reach = span * 0.5 * (near ? (plane ? 0.91 : 0.904) : 1)
      const a = basis.clone().addScaledVector(right, reach)
      const b = basis.clone().addScaledVector(right, -reach)
      const origin =
        near || bush
          ? base.clone()
          : lateral
            ? stem.closestPointToPoint(base, true, new Vector3())
            : anchor.clone()
      corner(origin, 0.5, 0)
      const shoulder = full ? 0.7 : 0.988
      corner(a, 1, shoulder)
      corner(b, 0, shoulder)
      if (!lateral) {
        stem.start.copy(origin)
        stem.end.lerpVectors(a, b, 0.5)
      }
      let end = a.clone().lerp(b, 0.5)
      if (full) {
        end = base
          .clone()
          .addScaledVector(direction, 1.016)
          .addScaledVector(up, 0.023 * span)
        corner(end, 0.5, 1)
        indices.push(start, start + 2, start + 3, start, start + 3, start + 1)
      } else indices.push(start, start + 2, start + 1)

      if (!near) continue
      const extensions = full || lateral ? 2 : 3
      for (let j = 0; j < extensions; j++) {
        const joint = 0.169 + (0.25 * j + rand() * 0.145)
        const sign = (j + i) % 2 ? 1 : -1
        const reach = (plane ? 0.34 : 0.373) * (0.76 + rand() * 0.41)
        const parent = origin.clone().lerp(end, joint)
        const bud = parent
          .clone()
          .addScaledVector(direction, reach * (0.49 + rand() * 0.45))
          .addScaledVector(right, (rand() - 0.5) * 0.49 * span * reach)
          .addScaledVector(up, sign * reach * span * (0.32 + 0.34 * rand()))
        const twist = roll + sign * (0.86 + 1.17 * rand())
        const edge = sprayEdge(parent, bud, twist).multiplyScalar(0.167 * span * (0.76 + 0.48 * rand()))
        const budStart = pos.length / 3
        const t = plane ? (rand() < 0.5 ? 0 : 1) : 2
        buds.push(joint)
        corner(parent, 0.5, 0, t)
        corner(bud.clone().add(edge), 1, 0.988, t)
        corner(bud.sub(edge), 0, 0.988, t)
        indices.push(budStart, budStart + 2, budStart + 1)
      }
    }
  }

  if (level === 'far') {
    for (let i = 0; i < 4; i++) {
      const side = (i % 2) - 0.5
      const top = i >= 2
      const p = new Vector3(side * form.width, top ? form.height : 0, 0)
      const normal = new Vector3(side * 1.65, top ? 0.81 : -0.66, 0.42).normalize()
      vertex(p, normal, top ? 0.96 : 0.67, silhouettes[variant]!, i % 2, top ? 1 : 0, 0)
    }
    indices.push(0, 1, 2, 2, 1, 3)
  } else {
    form.limbs.forEach(wood)
    const sample = canopy(form)
    foliage(sample)
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geo.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setAttribute('detail', new Float32BufferAttribute(detail, 4))
  geo.setIndex(indices)
  geo.computeBoundingSphere()
  return geo
}
