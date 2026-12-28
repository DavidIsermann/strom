import { CubicBezierCurve3 } from 'three'
import type { Group, Vector3 } from 'three'
import { section, smooth, tau, tint, v } from './geometry'
import type { Ring, Surface } from './geometry'
import { printUV } from './print'

type Cut = [length: number, width: number, depth: number, back: number]
type ArmPose = { upper: Group; axis: Vector3; form: (profile: Cut) => Ring }

// The edge turns back on itself at the cuff. The same stations and the same
// 24 samples around the armhole are used on the hanger and in the riding pose.
export const sleeveSegments = 24
const cut: Cut[] = [
  [0.126, 0.0555, 0.0585, 0.001],
  [0.144, 0.054, 0.057, 0.001],
  [0.175, 0.052, 0.055, 0.001],
  [0.198, 0.05, 0.053, 0.001],
  [0.213, 0.0489, 0.052, 0.002],
  [0.215, 0.0493, 0.0524, 0.002],
  [0.219, 0.0488, 0.0516, 0.002],
  [0.242, 0.0468, 0.0488, 0.003],
  [0.248, 0.0461, 0.0478, 0.003],
  [0.25, 0.0456, 0.0472, 0.003],
  [0.25, 0.0436, 0.0452, 0.003],
]

export function sleeve(
  fabric: Surface,
  side: number,
  scale: number,
  armhole: (side: number, angle: number) => Vector3,
  pose?: ArmPose,
) {
  const count = sleeveSegments
  const axis = pose?.axis ?? v(-0.49 * side, 0.86, 0.14).normalize()
  const origin = v(0.173 * side * scale, 0.493, 0.004)
  const lateral = axis
    .clone()
    .cross(v(0, 0, 1))
    .normalize()
  const posterior = lateral.clone().cross(axis)
  function relaxed([d, w, h, z]: Cut) {
    return section(
      origin.clone().addScaledVector(axis, -d).addScaledVector(posterior, z),
      lateral.clone().multiplyScalar(w * scale),
      posterior.clone().multiplyScalar(h * Math.sqrt(scale)),
    )
  }
  const rings = cut.map(pose?.form ?? relaxed)
  const spin = pose ? 0 : (side * tau) / 6
  const curves = Array.from({ length: count }, (_, i) => {
    const angle = (i * tau) / count,
      c = Math.cos(angle) * side,
      s = Math.sin(angle)
    const outer = Math.max(0, c) ** 2,
      inner = Math.min(0, c) ** 2
    const front = Math.min(0, s) ** 2,
      rear = Math.max(0, s) ** 2
    const start = armhole(side, angle)
    const end = rings[0](angle + spin)
    const tangent = pose
      ? v(
          (0.116 * outer + 0.079 * front + 0.013 * rear - 0.013 * inner) * scale * side,
          0.025 * outer + 0.011 * front + 0.038 * rear - 0.012 * inner,
          -0.044 * outer - 0.019 * front - 0.018 * rear - 0.021 * inner,
        )
      : v(
          (0.062 * outer + 0.09 * front + 0.009 * rear + 0.066 * inner) * side * scale,
          -0.03 * outer - 0.019 * front - 0.022 * rear - 0.025 * inner,
          0.007 * outer - 0.015 * front - 0.003 * rear - 0.023 * inner,
        )
    if (pose) {
      start.applyQuaternion(pose.upper.quaternion).add(pose.upper.position)
      tangent.applyQuaternion(pose.upper.quaternion)
    }
    const cap = start.clone().add(tangent)
    const along = end.clone().addScaledVector(axis, start.distanceTo(end) * 0.35)
    return new CubicBezierCurve3(start, cap, along, end)
  })
  const shoulder = 10
  // Put the UV split on the inside, never across a sleeve mark. The first
  // ring is rigid on the torso, the cuff moves with the arm bone.
  const angle = (u: number) => (side > 0 ? Math.PI : 0) + u * tau
  fabric.grid(
    count,
    shoulder + rings.length,
    (u, j) => {
      const a = angle(u)
      if (j >= shoulder) {
        const station = j - shoulder
        const p = rings[station](a)
        if (station >= 4) return p
        // Fabric bunches very slightly just above the bonded sleeve cuff.
        const inward = Math.max(0, -side * Math.cos(a))
        const wrinkle = Math.sin(2.6 * station + 3 * Math.sin(a)) * (0.0007 + 0.0014 * inward)
        return p
          .addScaledVector(lateral, Math.cos(a) * wrinkle)
          .addScaledVector(posterior, Math.sin(a) * wrinkle)
      }
      const t = j / shoulder
      if (pose) fabric.skin(0, 1, smooth(t))
      return curves[Math.round(((a - spin + tau) * count) / tau) % count].getPoint(t)
    },
    (u, j) => {
      const inside = Math.max(0, -Math.cos(angle(u)) * side)
      const edge = j - shoulder
      const shade = edge === 4 || edge === 9 ? 0.73 : edge === 10 ? 0.28 : j === 0 ? 0.72 : 1
      return tint(0xffffff, shade * (1 - 0.38 * inside ** 2))
    },
    false,
    false,
    (_, u, j) => {
      const y = j < shoulder ? 268 - (144 * j) / shoulder : 250 - cut[j - shoulder][0] * 1000
      return printUV((0.5 - u) * 284, y, side < 0 ? 'left' : 'right')
    },
  )
}
