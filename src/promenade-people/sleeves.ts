import { sportsPrint } from './atlas'
import type { Loft, Ring, Shape } from './loft'
import { bone } from './rig'
import { smooth } from './gait'
import { fabric as f } from './wardrobe'

export type Stitch = { x: number; y: number; d: number }
export const sleeveSides = 24

const bezier = (a: number, b: number, c: number, d: number, t: number) =>
  (1 - t) ** 3 * a + 3 * (1 - t) * t * ((1 - t) * b + t * c) + t ** 3 * d

export function sleeves(loft: Loft, style: number, x: number, offset: number, socket: Stitch[]) {
  const sign = Math.sign(x)
  const shell = style === 2
  const tank = style === 3
  const slim = style % 2 === 1
  const scale = slim ? 0.91 : 1
  const upper = bone.arm + offset
  const fore = bone.elbow + offset

  // From the wrist through the two heads of the forearm to the biceps.
  // Elbow rings follow the fold on the inside and the ulna on the outside.
  const arm: Ring[] = [
    [-0.081, 0.027, 0.033, 0, x, 0.96],
    [-0.053, 0.028, 0.034, 0, x],
    [-0.032, 0.029, 0.035, 0.001, x],
    [-0.003, 0.032, 0.038, 0.002, x],
    [0.03, 0.036, 0.042, 0.002, x],
    [0.064, 0.041, 0.046, 0.002, x],
    [0.093, 0.043, 0.049, 0.001, x],
    [0.117, 0.043, 0.048, -0.002, x, 1, 0.035],
    [0.137, 0.042, 0.046, -0.006, x, 1, 0.13],
    [0.146, 0.041, 0.045, -0.008, x, 1, 0.2],
    [0.154, 0.04, 0.045, -0.009, x, 1, 0.29],
    [0.162, 0.04, 0.046, -0.01, x, 1, 0.39],
    [0.169, 0.04, 0.047, -0.011, x, 1, 0.5],
    [0.177, 0.0405, 0.048, -0.011, x, 1, 0.61],
    [0.184, 0.041, 0.049, -0.011, x, 1, 0.71],
    [0.192, 0.041, 0.049, -0.01, x, 1, 0.8],
    [0.201, 0.041, 0.05, -0.009, x, 1, 0.87],
    [0.222, 0.042, 0.052, -0.007, x, 1, 0.966],
    [0.247, 0.045, 0.055, -0.004, x, 1, 1],
  ]
  const sleeveY = style === 1 ? 0.303 : 0.277
  if (shell) {
    arm.push([0.272, 0.048, 0.057, -0.002, x, 1, 1], [0.293, 0.05, 0.058, -0.002, x, 1, 1])
    arm.splice(
      3,
      0,
      [-0.031, 0.035, 0.042, 0.001, x, 0.6],
      [-0.027, 0.036, 0.043, 0.001, x],
      [-0.01, 0.037, 0.044, 0.001, x],
      [-0.007, 0.036, 0.043, 0.001, x, 0.68],
    )
  } else if (tank) {
    arm.push([0.271, 0.048, 0.058, -0.001, x, 1, 1], [0.292, 0.05, 0.06, 0, x, 1, 1])
  } else {
    if (style === 1) arm.push([0.268, 0.048, 0.057, -0.002, x, 1, 1])
    arm.push(
      [sleeveY - 0.012, 0.048, 0.056, 0, x, 0.96, 1],
      [sleeveY + 0.001, 0.049, 0.057, 0, x, 0.62, 1],
    )
  }
  const cap = arm.length
  // A short sleeve turns under at its edge. The windbreaker and singlet
  // continue from the elbow without a second cylinder through the joint.
  if (!shell && !tank) {
    arm.push(
      [sleeveY, 0.053, 0.062, 0, x, 0.56, 1],
      [sleeveY, 0.057, 0.065, 0, x, 0.76, 1],
      [sleeveY + 0.003, 0.058, 0.066, 0, x, 1, 1],
      [sleeveY + 0.012, 0.058, 0.066, 0, x, 0.94, 1],
      [sleeveY + 0.015, 0.057, 0.065, 0, x, 0.76, 1],
      [sleeveY + 0.019, 0.058, 0.066, 0, x, 1, 1],
    )
  }
  const cuff = shell ? 3 : cap
  const start = arm.length
  const progression = [0, 0.17, 0.33, 0.48, 0.62, 0.75, 0.86, 0.93, 0.97, 1]
  for (const t of progression) arm.push([t, 0, 0])
  const shape: Shape = (v, c, s, r) => {
    const outward = s * sign
    const inside = Math.max(0, -outward)
    const outer = Math.max(0, outward)
    if (r < start) {
      const size = scale * (shell && r >= 7 ? 1.22 : 1)
      v.x = x + (v.x - x) * size
      v.d *= size
      const belly = Math.max(0, 1 - ((v.y - 0.085) / 0.09) ** 2)
      const flex = Math.max(0, 1 - ((v.y - 0.17) / 0.067) ** 2)
      const muscle = Math.max(0, 1 - ((v.y - 0.296) / 0.084) ** 2)
      v.x += sign * (0.003 * belly + 0.002 * flex * outward - 0.003 * muscle)
      v.y += 0.014 * belly * outward - 0.005 * c * flex
      v.d +=
        0.003 * belly * c * outward +
        0.003 * flex * c ** 3 +
        0.005 * muscle * c * (c > 0 ? 1 - outward : 0.5)
      v.light *= 1 - 0.15 * inside ** 2 - 0.15 * flex * Math.max(0, c) ** 4
      if (shell && r >= cuff) {
        v.pigment = r < 7 ? f.trim : f.sleeve
        const fold = Math.sin(6 * c + 5 * outward + 63 * v.y)
        if (r >= 7) {
          v.d += 0.0035 * fold * c
          v.x += 0.003 * fold * s
          v.light *= 0.95 + 0.12 * fold
        }
      }
      if (!shell && !tank && r >= cap - 2)
        v.y += (0.012 * outward + 0.003 * c) * (r === cap - 2 ? 0.6 : 1)
      if (!shell && !tank && r >= cuff) {
        v.pigment = r < cap + 2 ? f.trim : r === cap + 2 ? f.accent : f.sleeve
      }
      return
    }
    // Cubic sections approach the armhole from the outside of the
    // deltoid. The seam itself is fully attached to the spine.
    const t = progression[r - start]
    const step = Math.round((Math.acos(-outward) * (sleeveSides / 2)) / Math.PI)
    const stitch = socket[c < 0 ? (sleeveSides - step) % sleeveSides : step]
    const w = (tank ? 53 : shell ? 63 : 58) * scale
    const depth = (tank ? 64 : shell ? 74 : 68) * scale
    const y0 = (style === 1 ? 340 : 320) + 19 * outward
    const x0 = 1000 * Math.abs(x) + w * outward - 2
    const d0 = depth * c - 2
    const end = Math.abs(stitch.x)
    const bicep = tank ? 0.8 : 1
    v.x =
      (sign * bezier(x0, x0 + 9 * outer + 6 * inside, end + 31 + 42 * outer - 27 * inside, end, t)) /
      1000
    v.y =
      bezier(
        y0,
        y0 + 64 + 22 * outer - 52 * inside,
        stitch.y - 28 + 18 * outer + 24 * inside,
        stitch.y,
        t,
      ) / 1000
    v.d = bezier(d0, d0 + 16 * c * bicep, stitch.d + 2 * c, stitch.d, t) / 1000
    v.joint = bone.spine
    v.blend = 1 - smooth(t)
    v.pigment = tank ? f.skin : f.sleeve
    v.light = (1 - 0.31 * inside ** 2) * (r === arm.length - 1 ? 0.69 : 1)
    if (!tank) {
      const fold = Math.sin(17 * t + 4 * c - 3 * outward) * Math.sin(Math.PI * t) * (inside + 0.14)
      v.x += s * 0.004 * fold
      v.d += c * 0.005 * fold
      v.light *= 0.99 + 0.13 * fold
    } else {
      const deltoid = Math.sin(Math.PI * t) * outer
      v.x += sign * 0.005 * deltoid
      v.d += c * 0.006 * deltoid
      v.light *= 1 - 0.09 * inside + 0.06 * deltoid
    }
    if (tank && r >= arm.length - 3) v.pigment = f.trim
    if (tank && r === arm.length - 2) v.pigment = f.accent
  }
  if (tank) {
    loft(fore, f.skin, sleeveSides, arm, 'none', upper, shape)
    return
  }
  // Split texture charts at the turned cuff, retaining identical positions
  // and joint weights on its skin and cloth edges.
  loft(fore, f.skin, sleeveSides, arm.slice(0, cuff + 1), 'none', upper, shape)
  loft(
    fore,
    f.sleeve,
    sleeveSides,
    arm.slice(cuff),
    'none',
    upper,
    (v, c, s, r) => shape(v, c, s, r + cuff),
    undefined,
    sportsPrint(6),
  )
}
