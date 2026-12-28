import { Vector3 } from 'three'
import type { Plant } from './index'

export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export const forms = ['plane', 'plane', 'poplar', 'bush'] as const
export const fork = 0.235

export interface Limb {
  path: Vector3[]
  radii: number[]
  sides: number
}

export interface Spray {
  base: Vector3
  tip: Vector3
  width: number
  roll: number
  light: number
  tile: number
  // Main shoots stay attached to the simplified branch. Side shoots can
  // fold back onto their parent as the fine branch disappears.
  anchor: Vector3
  lateral?: boolean
  diamond?: boolean
}

export interface TreeForm {
  kind: Plant['kind']
  height: number
  width: number
  limbs: Limb[]
  sprays: Spray[]
}

// Dimensions in metres. All three LODs grow from this same skeleton.
export function grow(variant: number): TreeForm {
  const rand = random(7847 + variant * 17159)
  const kind = forms[variant]!
  const plane = kind === 'plane'
  const bush = kind === 'bush'
  const height = plane ? 15 : bush ? 2.2 : 20
  const limbs: Limb[] = []
  const sprays: Spray[] = []
  const offset = (p: Vector3, angle: number, reach: number, rise: number) =>
    new Vector3(p.x + Math.cos(angle) * reach, p.y + rise, p.z + Math.sin(angle) * reach)
  const limb = (path: Vector3[], radii: number[], sides: number) => limbs.push({ path, radii, sides })

  // Stagger buds along the last piece of wood. Alternate the sides of the
  // shoot, with the largest blade at the tip and smaller, lower side growth.
  function shoots(
    from: Vector3,
    base: Vector3,
    bearing: number,
    slope: number,
    size: number,
    count: number,
    anchor: Vector3,
    broad = false,
  ) {
    const roll = (rand() - 0.5) * 2.5
    const light = 0.89 + 0.24 * rand()
    for (let k = 0; k < count; k++) {
      const start = k ? base.clone().lerp(from, 0.16 + rand() * 0.54) : base
      const angle = bearing + (k === 0 ? 0 : (k % 2 ? 1 : -1) * (0.96 + rand() * 1.12))
      const pitch = slope + (k ? rand() * 1.32 - 0.88 : 0)
      const length = size * (k ? 0.72 + 0.23 * rand() : 1 + 0.16 * rand())
      const tip = offset(start, angle, Math.cos(pitch) * length, Math.sin(pitch) * length)
      if (plane) {
        // Lower peripheral branches and round over the tallest shoots.
        const radius = Math.hypot(tip.x, tip.z)
        const cap = 13.65 - Math.max(0, radius - 2) * 0.48
        tip.y = Math.max(4.55, tip.y - 0.5 * Math.max(0, tip.y - cap))
      }
      sprays.push({
        base: start,
        tip,
        width: length * (0.94 + rand() * 0.36),
        roll: Math.sin(roll + k * 2.4) * (plane && pitch < 0.52 ? 0.73 : 1.52),
        light: light * (0.94 + rand() * 0.13),
        tile: plane ? (rand() < 0.5 ? 0 : 1) : 2,
        anchor,
        lateral: k > 0,
        // A second triangle rounds the tip of a broad main shoot.
        diamond: k === 0 && (broad || (plane && count === 3)),
      })
    }
  }

  const root = new Vector3()
  if (plane) {
    const lean = variant === 0 ? 1 : -0.78
    const crotch = new Vector3(0.19 * lean, height * fork, -0.07)
    const neck = offset(crotch, 1.3, 0.09, 0.48)
    const crown = offset(neck, 2.2, 0.18, 0.72)
    limb(
      [
        root,
        new Vector3(0, 0.22, 0),
        new Vector3(-0.02, 0.68, 0.015),
        new Vector3(-0.06 * lean, 1.58, 0.04),
        new Vector3(0.09 * lean, 2.83, -0.04),
        crotch,
        neck,
        crown,
      ],
      [0.64, 0.46, 0.375, 0.34, 0.33, 0.403, 0.328, 0.212],
      16,
    )

    // Two low forks, a staggered pair and a continuation of the trunk.
    // Avoid a common whorl, or five equally high branches in a vase.
    for (let i = 0; i < 5; i++) {
      const leader = i === 4
      const start = [crotch, crotch, neck, crown, crown][i]!
      const a = [0, 3.06, 1.47, 4.65, 2.74][i]! + rand() * 0.57 + variant * 0.71
      const reach = leader ? 0.94 : 2.96 + rand() * 0.76 - i * 0.09
      const rise = leader ? 6.52 : 5 + rand() * 1.02 - 0.085 * i
      const twist = (i % 2 ? 1 : -1) * (0.31 + rand() * 0.36)
      const path = [
        start,
        offset(start, a + twist, 0.26, 0.32 + rand() * 0.27),
        offset(start, a + twist * 0.72, reach * 0.32, rise * 0.24),
        offset(start, a + twist * 0.45, reach * 0.57, rise * (0.39 + rand() * 0.11)),
        offset(start, a - twist * 0.18, reach * 0.71, rise * 0.62),
        offset(start, a - twist * 0.31, reach * 0.94, rise * 0.81),
        offset(start, a, reach, rise),
      ]
      limb(path, [0.262, 0.228, 0.18, 0.153, 0.115, 0.081, 0.055], 6)
      for (let j = 0; j < 5; j++) {
        const joint = path[Math.min(j + 3, 6)]!
        const dir = leader ? j * 2.4 : a + [0.66, -0.94, 1.27, -0.6, 0.28][j]! * lean
        const reach = (leader ? 1.39 : 2.22 - j * 0.33) + rand() * 0.67
        const up = leader ? 1.38 : 0.61 + j * 0.28 + rand() * 0.92
        const elbow = offset(joint, dir + twist * 0.7, reach * 0.6, up * (0.32 + rand() * 0.3))
        const end = offset(joint, dir, reach, up)
        limb([joint, elbow, end], [j < 2 ? 0.092 : 0.064, 0.046, 0.019], 4)
        const pitch = (leader ? 0.63 : j * 0.18) + rand() * 0.48 - 0.15
        const size = 2.1 + rand() * 0.25
        // Pair of woody forks, then shorter growth along the branch. Keep
        // the lower shoots hanging and let the upper ones break the skyline.
        const side = offset(elbow, dir - 1.74, 0.89, 0.23 + rand() * 0.65)
        const outer = offset(end, dir + 0.47, 0.72, rand() * 0.86)
        limb([elbow, side], [0.038, 0.009], 3)
        limb([end, outer], [0.022, 0.006], 3)
        const mid = joint.clone().lerp(end, 0.56)
        shoots(elbow, side, dir - 1.23, pitch, size, 3, mid)
        shoots(end, outer, dir + 0.48, pitch - 0.34, size * 0.88, 3, end)
        shoots(elbow, end, dir - 0.58, pitch + 0.16, size, 2, end)
        shoots(joint, elbow, dir + 2.36, pitch + 0.24, size, 2, mid)
      }
    }
  } else if (!bush) {
    const trunk = [root]
    const radii = [0.47]
    for (let i = 1; i <= 10; i++) {
      const y = i === 1 ? 0.38 : (i - 1) * 2
      trunk.push(new Vector3(0.02 * i, y, Math.sin(i * 0.72) * 0.095))
      radii.push(0.3 - 0.026 * i)
    }
    limb(trunk, radii, 10)
    for (let i = 0; i < 34; i++) {
      const level = i / 34
      const a = i * 2.4 + rand() * 0.36
      const joint = 1 + level * 8
      const n = Math.floor(joint)
      const p = trunk[n]!.clone().lerp(trunk[n + 1]!, joint - n)
      const reach = (1.52 - level ** 3) * (0.71 + 0.36 * rand())
      const elbow = offset(p, a + 0.16, reach * 0.75, 1.26)
      const tip = offset(p, a, reach, 2.1 + rand() * 0.74)
      limb([p, elbow, tip], [0.077, 0.046, 0.012], 4)
      shoots(p, elbow, a, 0.95, 1.51, 3, p.clone().lerp(tip, 0.56), true)
      shoots(elbow, tip, a + 0.94, 1.21, 1.52, 3, tip)
      shoots(elbow, tip, a - 1.03, 1.13, 1.47, 2, tip)
    }
  } else {
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4
      const length = 0.33 + rand() * 0.94
      const p = offset(root, a, 0.18, 0)
      const joint = offset(p, a, length * 0.52, 0.42)
      const tip = offset(p, a, length, 1.41 - length * 0.62 + rand() * 0.43)
      limb([p, joint, tip], [0.035, 0.021, 0.006], 3)
      shoots(p, joint, a, 0.26, 0.87, 3, joint)
      shoots(p, joint, a - 1, 0.47, 0.82, 3, joint)
      shoots(joint, tip, a, 0.86, 0.85, 3, tip)
      shoots(joint, tip, a + 1, 0.46, 0.83, 3, tip)
      shoots(joint, tip, a - 1, 0.67, 0.81, 3, tip)
    }
  }

  // Rescale above the fork only. Many joints share a Vector3 with a child
  // branch, so transform each point once.
  const points = new Set(limbs.flatMap((l) => l.path))
  for (const { base, tip, anchor } of sprays) {
    points.add(base).add(tip)
    points.add(anchor)
  }
  const fixed = plane ? height * fork : 0
  const scale = (height - fixed) / (Math.max(...sprays.map((s) => s.tip.y)) - fixed)
  for (const p of points) if (p.y > fixed) p.y = fixed + (p.y - fixed) * scale
  return { kind, height, limbs, sprays, width: plane ? 16.25 : bush ? 5.3 : 6.4 }
}

export function sprayEdge(start: Vector3, tip: Vector3, roll: number) {
  const axis = tip.clone().sub(start).normalize()
  return new Vector3(axis.z, 0, -axis.x).normalize().applyAxisAngle(axis, roll)
}

// Bake the local density and its gradient once per template. The open side
// of a cluster bends the shading normal outwards, including on the underside.
export function canopy(form: TreeForm) {
  const scale = form.kind === 'plane' ? 1 : form.kind === 'bush' ? 0.32 : 0.7
  const samples = form.sprays.map(({ base, tip }) => base.clone().lerp(tip, 0.64))
  const radius2 = (2.65 * scale) ** 2
  const center = form.height * (form.kind === 'plane' ? 0.66 : 0.5)
  const radial = new Vector3()
  const local = new Vector3()
  return (point: Vector3, origin: Vector3, normal: Vector3) => {
    let density = 0
    normal.set(0, 0, 0)
    for (const q of samples) {
      const d2 = point.distanceToSquared(q)
      if (d2 >= radius2) continue
      const w = (1 - d2 / radius2) ** 2
      density += w * (q.y < point.y ? 0.45 : 1)
      normal.x += (point.x - q.x) * w
      normal.y += (point.y - q.y) * w
      normal.z += (point.z - q.z) * w
    }
    radial.set(point.x, point.y - center, point.z).normalize()
    local.subVectors(point, origin).normalize()
    normal.normalize().addScaledVector(radial, 0.86).addScaledVector(local, 0.65)
    normal.y += 0.49
    normal.normalize()
    return 0.34 + 0.8 / (1 + density * 0.19)
  }
}
