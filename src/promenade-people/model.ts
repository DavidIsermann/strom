import { BufferAttribute, BufferGeometry } from 'three'
import { createLoft, type Loft, type Print, type Ring } from './loft'
import { bone, hipX, leg, neck, shoulder, sideOffset, soleBack, soleFront, fingers } from './rig'
import { fabric as f } from './wardrobe'
import { sportsPrint } from './atlas'
import { sleeveSides } from './sleeves'
import { accessories } from './accessories'
import { trainer } from './trainer'
import { top } from './garments'
import { sportswear } from './sportswear'
import { portrait } from './portrait'

export type Detail = 0 | 1 | 2
type Cut = 'fan' | 'classic' | 'portrait'

/** Finished cuts, held only by the geometries that wear them. Nothing stays once the last one is gone. */
const cuts = new Map<string, WeakRef<BufferGeometry>>()

/**
 * Dresses a geometry. All wearers of a cut share its arrays, so do not write to them. The attributes
 * belong to each geometry, because `dispose` frees the graphics memory per attribute.
 */
export function tailor(
  detail: Detail,
  style = 0,
  separateHead = false,
  geometry = new BufferGeometry(),
) {
  const key = `${detail}.${style}.${separateHead}`
  let cut = cuts.get(key)?.deref()
  if (!cut) {
    const { loft, build } = createLoft(true)
    body(loft, detail, style, undefined, separateHead)
    cut = build()
    cuts.set(key, new WeakRef(cut))
  }
  for (const [name, { array, itemSize }] of Object.entries(cut.attributes))
    geometry.setAttribute(name, new BufferAttribute(array, itemSize))
  geometry.setIndex(new BufferAttribute(cut.index!.array, 1))
  geometry.userData.cut = cut
  return geometry
}

export function body(
  loft: Loft,
  detail: Detail,
  style: number,
  kit?: { hair: number; print?: Print },
  separateHead = false,
) {
  const slim = detail === 2 && style % 2 === 1
  const hi = detail === 2
  const cut: Cut = kit ? 'fan' : hi && separateHead ? 'portrait' : 'classic'
  const fitted = cut === 'portrait'
  if (fitted) sportswear(loft, style)
  else if (kit || !detail) jersey(loft, detail, style, slim, kit)
  else top(loft, style, hi)
  if (detail && !separateHead) {
    loft(
      bone.spine,
      f.skin,
      hi ? 14 : 6,
      [
        [0.496, 0.074, 0.07, 0.012, 0, 0.76],
        [0.542, slim ? 0.051 : 0.058, 0.062, 0.02, 0, 0.87, 0.12],
        [0.577, slim ? 0.046 : 0.053, 0.059, 0.023, 0, 0.72, 0.42],
        [neck + 0.09, 0.056, 0.062, 0.028, 0, 0.53, 0.98],
      ],
      'none',
      bone.head,
    )
  }
  if (!separateHead) portrait(loft, detail, kit?.hair ?? style, kit?.hair === 0, !kit)
  for (const sign of [-1, 1]) {
    const offset = sign === 1 ? sideOffset : 0
    trousers(loft, detail, offset, sign * hipX, slim, style, cut)
    if (hi && !kit) trainer(loft, bone.foot + offset, sign * hipX)
    else sneaker(loft, detail, offset, sign * hipX)
    const sections = fitted ? sleeveSides : (kit ? [4, 6, 8] : [4, 8, 12])[detail]
    if (!fitted) arms(loft, detail, offset, sign * shoulder, slim, style, !!kit, sections)
    hands(loft, detail, offset, sign * shoulder, slim, cut, sections)
  }
  if (detail && !kit) accessories(loft, style, hi, fitted)
}

function trousers(
  loft: Loft,
  level: Detail,
  offset: number,
  x: number,
  slim: boolean,
  style: number,
  cut: Cut,
) {
  const street = cut !== 'fan'
  const fitted = cut === 'portrait'
  const thigh = offset + bone.thigh
  const shin = offset + bone.shin
  const n = (street ? [4, 8, 14] : [4, 6, 9])[level]
  const detailed = street && level === 2
  const side = Math.sign(x)
  const hi = level === 2
  const end = style === 2 ? -0.347 : slim ? -0.207 : -0.301
  const w = slim || style === 2 ? 0.079 : 0.087
  // Morph the round thigh into half the waistband. The two inner seams
  // have identical bind positions and move entirely with the pelvis.
  const short: Ring[] = [
    [end, w, w + 0.008, 0.011, x, 0.88],
    [-0.118, 0.093, 0.101, 0.006, x],
    [-0.057, 0.186, 0.125, -0.01, 0, 0.93, 0.43],
    [0.015, 0.187, 0.13, -0.01, 0, 1, 1],
    [0.116, slim ? 0.148 : 0.157, 0.11, 0, 0, 0.75, 1],
  ]
  if (hi)
    short.splice(
      1,
      0,
      [end + 0.016, w + 0.002, w + 0.009, 0.012, x],
      [end + 0.06, w - 0.001, w + 0.013, 0.014, x],
    )
  if (detailed) {
    if (style !== 2) short.splice(1, 0, [end + 0.009, w + 0.002, w + 0.01, 0.011, x, 0.81])
    if (!slim) short.splice(-4, 0, [-0.189, 0.088, 0.104, 0.012, x, 0.94])
    short.splice(-3, 0, [-0.095, 0.094, 0.112, 0, x, 0.97, 0.25])
    short.splice(-1, 0, [0.066, 0.18, 0.124, -0.006, 0, 0.88, 1])
  }
  const seam = short.length - (detailed ? 4 : 3)
  // Printed rings start a quarter turn earlier. Keep the centre seam
  // on the sagittal plane, with the piping on the outside of either leg.
  const sections = fitted ? 16 : hi && !street ? 10 : n
  const print = fitted ? sportsPrint(8, side > 0 ? 0.5 : 0) : undefined
  loft(
    thigh,
    f.trouser,
    sections,
    short,
    style === 2 ? 'none' : 'base',
    bone.pelvis,
    (v, c, s, r) => {
      if (detailed && r < seam && (style !== 2 || r > 0)) {
        const wrinkle = Math.sin(7 * s + 3 * c + r * 0.8)
        v.y += side * s * (r < 3 ? 0.013 : 0.009) + 0.005 * c
        v.d += c * wrinkle * 0.004
        v.light *= 0.94 + 0.086 * wrinkle
        if (s * side > 0.93) v.light *= 0.82
        if (r < 2 && style !== 2) v.light *= 0.71
        if (r === seam - 1) v.blend = 0.17 + 0.07 * c
      } else if (r === seam - 1) v.blend = 0.13 * Math.max(c, 0)
      if (r < seam) return
      const outer = Math.sign(x) * s
      if (outer < 1e-6) v.x = 0
      if (r === seam) {
        v.blend = outer < 1e-6 ? 1 : 0.43 + 0.06 * (1 - outer)
        v.y -= (detailed ? 0.026 : 0.047) * Math.max(0, -outer)
        v.d *= 0.95 + 0.05 * Math.abs(s)
      }
      if (r === seam + 1) v.d += 0.009 * c * Math.abs(s)
      if (detailed) {
        if (r === seam && outer < 0) v.light *= 0.85
        if (outer > 0.94) v.light *= 0.82
        if (c < 0) v.d -= 0.011 * Math.abs(s) * c * c
      }
    },
    (r, j) => {
      const section = fitted ? (j + sections * 0.75) % sections : j
      return r > seam && (x > 0 ? section >= sections / 2 : section < sections / 2)
    },
    print,
  )

  if (style === 2) {
    loft(
      shin,
      f.calf,
      6,
      [
        [-0.888, 0.038, 0.045, -0.003, x],
        [-0.809, 0.044, 0.048, -0.005, x],
      ],
      'none',
    )
    // The top ring matches the thigh. Ease through the knee into a turned cuff.
    loft(
      shin,
      f.calf,
      detailed ? sections : 10,
      [
        [-0.85, 0.064, 0.07, -0.006, x, 0.8],
        [-0.821, 0.064, 0.071, -0.006, x],
        [-0.814, 0.06, 0.067, -0.006, x, 0.85],
        [-0.745, 0.061, 0.072, -0.012, x],
        [-0.599, 0.072, 0.078, -0.014, x],
        [-0.507, 0.068, 0.077, 0.001, x, 0.89, 0.05],
        [-0.477, 0.072, 0.08, 0.004, x, 1, 0.19],
        [-leg, 0.074, 0.08, 0.009, x, 1, 0.5],
        [-0.388, 0.076, 0.084, 0.011, x, 1, 0.9],
        [end, w, w + 0.008, 0.011, x, 0.88, 1],
      ],
      'base',
      thigh,
      (v, c, s, r) => {
        if (r > 3 && r < 7) v.y += 0.022 * s * side - c * 0.01
        if (detailed && r !== 9) {
          v.light *= s * side > 0.93 ? 0.74 : 1
          if (r === 5 || r === 6) {
            const gather = Math.sin(7 * s + c * 4 + r)
            v.d += 0.006 * gather * c
            v.light *= 0.91 + 0.15 * gather
          }
        }
      },
      undefined,
      print,
    )
    return
  }
  const calf: Ring[] = [
    [hi ? -0.762 : -0.878, 0.036, 0.041, -0.004, x, 0.66],
    [-0.605, 0.056, 0.067, -0.017, x],
    [-leg, 0.059, 0.071, 0.006, x, 1, 0.5],
    [end + 0.03, w - 0.008, w, 0.009, x, 0.68, 1],
  ]
  if (level) {
    calf.splice(1, 0, [hi ? -0.74 : -0.78, 0.039, 0.042, -0.008, x])
    calf.splice(-2, 0, [-0.486, 0.053, 0.058, 0.001, x, 1, 0.11])
    calf.splice(-1, 0, [-0.375, 0.063, 0.071, 0.001, x, 1, 0.96])
  }
  if (hi) {
    calf.splice(2, 0, [-0.688, 0.05, 0.056, -0.011, x])
    calf.splice(4, 0, [-0.555, 0.057, 0.063, -0.009, x])
    calf.splice(-2, 0, [-0.413, 0.06, 0.067, 0.008, x, 0.94, 0.76])
  }
  if (detailed) {
    // Separate the patella from the bulge of the quadriceps and carry
    // the inner calf lower than the lateral head.
    calf.splice(-2, 0, [-0.39, 0.06, 0.068, 0.003, x, 1, 0.88])
    calf.splice(-1, 0, [-0.35, 0.067, 0.076, 0.001, x, 1, 0.99])
    if (slim) calf.splice(-1, 0, [-0.27, 0.072, 0.085, 0.007, x, 0.93, 1])
  }
  loft(shin, f.calf, n, calf, 'none', thigh, (v, c, s) => {
    if (!detailed) return
    if (v.y < -0.5 && v.y > -0.736) {
      v.y += 0.015 * s * side
      v.d += 0.004 * c ** 5
      v.x -= 0.004 * side * (1 - c * c)
    }
    if (v.y >= -0.49 && v.y <= -0.39) {
      v.d += 0.007 * Math.max(0, c) ** 4
      v.light *= 0.96 + 0.055 * c
    }
  })
  if (hi) {
    if (detailed)
      loft(
        shin,
        f.sock,
        12,
        [
          [-0.885, 0.036, 0.044, -0.005, x, 0.63],
          [-0.83, 0.036, 0.043, -0.005, x, 0.86],
          [-0.78, 0.04, 0.046, -0.007, x],
          [-0.775, 0.041, 0.047, -0.007, x, 0.69],
          [-0.756, 0.044, 0.048, -0.008, x, 0.82],
          [-0.751, 0.044, 0.048, -0.008, x],
          [-0.744, 0.042, 0.046, -0.008, x],
        ],
        'top',
        shin,
        (v, c, s, r) => {
          if (r === 4 || r === 3) v.pigment = f.trouser
        },
      )
    else
      loft(
        shin,
        f.sock,
        8,
        [
          [-0.867, 0.04, 0.047, -0.006, x, 0.8],
          [-0.766, 0.043, 0.047, -0.008, x],
          [-0.747, 0.045, 0.048, -0.008, x],
        ],
        'top',
      )
  }
}

function sneaker(loft: Loft, level: Detail, offset: number, x: number) {
  const foot = bone.foot + offset
  const depth = (soleFront + soleBack) / 2
  const center = soleFront - depth
  const n = [4, 6, 10][level]
  const lower: Ring[] = [
    [-0.95, 0.054, depth, center, x, 0.61],
    [-0.923, 0.058, 0.122, center + 0.002, x],
  ]
  if (level === 2) {
    lower.splice(1, 0, [-0.941, 0.059, 0.118, center + 0.001, x])
  }
  if (level) loft(foot, f.sole, n, lower, 'base')
  const upper: Ring[] = [
    level ? [-0.924, 0.058, 0.122, center + 0.002, x] : lower[0],
    [-0.887, 0.055, 0.11, 0.052, x],
    [-0.845, 0.047, 0.055, 0.001, x, 0.79],
  ]
  if (level === 2) upper.splice(2, 0, [-0.878, 0.055, 0.081, 0.025, x])
  loft(foot, f.shoe, n, upper, level ? 'top' : 'both', foot, (v, c) => {
    if (level && v.y > -0.923) v.y -= Math.max(0, c) * 0.012
    v.x += 0.065 * Math.max(0, c) * (v.x - x)
  })
  if (level === 2) {
    for (let i = 0; i < 3; i++) {
      loft(foot, f.sole, 4, [
        [-0.88 + i * 0.008, 0.032, 0.008, 0.094 - i * 0.012, x, 0.7],
        [-0.875 + i * 0.008, 0.03, 0.006, 0.094 - i * 0.012, x],
      ])
    }
  }
}

function arms(
  loft: Loft,
  level: Detail,
  offset: number,
  x: number,
  slim: boolean,
  style: number,
  jersey: boolean,
  n: number,
) {
  const upper = bone.arm + offset
  const fore = bone.elbow + offset
  const sign = Math.sign(x)
  const detailed = !jersey && level === 2
  const hi = level === 2
  const edge = style === 2 ? 0.224 : slim ? 0.356 : 0.299
  const sleeve: Ring[] = [
    [edge, 0.06, 0.067, 0, x, 0.9],
    [0.443, 0.07, 0.084, -0.008, x - sign * 0.004],
    [0.497, 0.031, 0.053, -0.003, x - sign * 0.029],
  ]
  if (hi) {
    sleeve.splice(1, 0, [edge + 0.02, 0.062, 0.07, 0, x], [edge + 0.058, 0.065, 0.076, -0.004, x])
    sleeve.splice(-1, 0, [0.478, 0.057, 0.075, -0.006, x - sign * 0.012])
  }
  if ((jersey && level) || level === 1) {
    // Let the rounded sleeve head turn with a raised arm. Blending into a
    // stationary shoulder would pinch the fabric when the elbow is overhead.
    sleeve.splice(
      hi ? -2 : -1,
      hi ? 2 : 1,
      [0.465, 0.069, 0.084, -0.003, x - sign * 0.004],
      [0.493, 0.059, 0.071, -0.003, x - sign * 0.015],
      [0.506, 0.033, 0.046, -0.003, x - sign * 0.028],
    )
  }
  if (detailed) {
    sleeve.splice(
      0,
      sleeve.length,
      [edge, 0.057, 0.065, 0, x, 0.69],
      [edge + 0.008, 0.059, 0.067, 0, x, 0.91],
      [edge + 0.014, 0.06, 0.068, 0, x],
      [edge + 0.032, 0.06, 0.071, -0.002, x],
      [edge + 0.054, 0.063, 0.074, -0.003, x],
      [0.427, 0.069, 0.081, -0.004, x],
      [0.455, 0.069, 0.082, -0.005, x - sign * 0.003, 1, 0.1],
      [0.478, 0.061, 0.075, -0.004, x - sign * 0.008, 1, 0.39],
      [0.495, 0.052, 0.064, -0.005, x - sign * 0.019, 1, 0.65],
      [0.505, 0.041, 0.051, -0.003, x - sign * 0.028, 1, 0.81],
      [0.51, 0.028, 0.031, 0, x - sign * 0.039, 1, 0.94],
    )
    if (style === 2)
      sleeve.splice(
        5,
        0,
        [0.31, 0.063, 0.072, -0.002, x, 0.84],
        [0.326, 0.068, 0.079, 0, x],
        [0.355, 0.065, 0.075, 0, x, 0.88],
      )
  }
  if (style !== 3)
    loft(upper, f.sleeve, n, sleeve, 'both', bone.spine, (v, c, s, r) => {
      if (detailed) {
        const fold = Math.sin(s * 5 + c * 9 + r * 0.6)
        const outward = sign * s
        if (r < 5) {
          v.y += (r === 4 ? 0.003 : 0.009) * outward + c * 0.004
          if (r <= 1) v.pigment = f.trim
          v.d += 0.003 * c * fold
          v.light *= 0.99 + 0.064 * fold
        } else v.y -= 0.004 * outward
        v.light *= 0.94 + 0.13 * outward
        return
      }
      if (hi && r >= sleeve.length - 2) {
        v.y -= 0.016 * s * sign + c * 0.004
        if (!jersey) v.blend = r === sleeve.length - 1 ? 0.86 : 0.27
      }
      if (hi && r === 0) v.pigment = f.trim
    })
  const arm: Ring[] = [
    [-0.081, 0.027, 0.033, 0, x, 0.96],
    [0.17, 0.045, 0.051, -0.012, x, 1, 0.5],
    [edge + 0.026, 0.052, 0.062, 0, x, 0.73, 1],
  ]
  if (level) {
    arm.splice(1, 0, [0.08, 0.045, 0.048, 0.003, x], [0.13, 0.043, 0.047, 0, x, 1, 0.06])
    arm.splice(-1, 0, [0.218, 0.044, 0.055, -0.008, x, 1, 0.95])
  }
  if (hi) {
    arm.splice(1, 0, [-0.014, 0.032, 0.039, 0.001, x])
    arm.splice(4, 0, [0.153, 0.041, 0.046, -0.006, x, 1, 0.22])
  }
  if (hi && edge > 0.26) arm.splice(-1, 0, [0.268, 0.051, 0.063, 0, x, 1, 1])
  if (style === 3) {
    // Sleeveless cut. Continue the biceps into the deltoid without a cuff.
    arm.pop()
    arm.push(
      [0.327, 0.054, 0.064, 0, x, 1, 1],
      [0.388, 0.053, 0.067, -0.006, x, 1, 1],
      [0.437, 0.064, 0.08, -0.008, x - sign * 0.004, 1, 1],
      [0.474, 0.053, 0.067, -0.006, x - sign * 0.015, 1, 1],
      [0.49, 0.034, 0.055, -0.004, x - sign * 0.025, 1, 1],
    )
  }
  if (detailed) {
    arm.splice(1, 0, [-0.071, 0.027, 0.033, 0, x, 0.96])
    arm.splice(2, 0, [-0.055, 0.028, 0.034, 0, x, 0.99])
    arm.splice(4, 0, [0.038, 0.04, 0.045, 0.001, x])
    arm.splice(9, 0, [0.189, 0.044, 0.052, -0.011, x, 1, 0.75])
    if (style === 3) {
      // Carry the deltoid into the neckline. The middle ring follows the
      // humerus, then the weights transfer to the collarbone on the spine.
      arm.splice(
        -3,
        3,
        [0.426, 0.064, 0.078, -0.006, x - sign * 0.003, 1, 0.92],
        [0.45, 0.067, 0.079, -0.005, x - sign * 0.008, 1, 0.77],
        [0.474, 0.063, 0.073, -0.004, x - sign * 0.017, 1, 0.52],
        [0.49, 0.054, 0.063, -0.003, x - sign * 0.029, 1, 0.28],
        [0.501, 0.043, 0.054, -0.002, x - sign * 0.042, 1, 0.12],
        [0.505, 0.03, 0.044, 0, x - sign * 0.059, 1, 0],
      )
    }
  }
  loft(fore, f.skin, n, arm, style === 3 ? 'top' : 'none', upper, (v, c, s, r) => {
    if (!jersey && !detailed && v.y > 0) v.pigment = f.lowerSleeve
    if (!detailed) return
    const radius = slim ? 0.91 : 1
    v.x = x + (v.x - x) * radius
    v.d *= radius
    v.light *= 0.97 + 0.066 * sign * s
    if (style === 3 && v.y > 0.4) {
      v.joint = bone.spine
      v.y -= 0.007 * sign * s
    }
    if (v.y > 0.08 && v.y < 0.24) {
      v.y -= 0.009 * c
      v.d += 0.004 * c
    }
    if (style === 2 && v.y > -0.015) {
      v.x = x + (v.x - x) * 1.31
      v.d *= 1.24
      v.pigment = r <= 4 ? f.trim : f.sleeve
      v.light *= 0.91 + 0.11 * Math.sin(6 * c + 11 * s + 0.63 * r)
    }
  })
}

function hands(
  loft: Loft,
  level: Detail,
  offset: number,
  x: number,
  slim: boolean,
  cut: Cut,
  n: number,
) {
  const detailed = cut !== 'fan' && level === 2
  const fitted = cut === 'portrait'
  const hand = bone.hand + offset
  const fore = bone.elbow + offset
  const sign = Math.sign(x)
  const hi = level === 2
  if (!level) {
    loft(
      hand,
      f.skin,
      3,
      [
        [-0.232, 0.02, 0.032, 0, x - sign * 0.015],
        [-0.074, 0.034, 0.039, 0, x],
      ],
      'base',
    )
    return
  }
  const palm: Ring[] = [
    [-0.237, 0.014, 0.023, 0.009, x - sign * 0.019, 0.8],
    [-0.157, 0.026, 0.044, 0, x],
    [-0.081, 0.027, 0.033, 0, x, 0.96, 1],
  ]
  if (hi) {
    palm[0] = [-0.174, 0.022, 0.041, 0, x]
    if (detailed) {
      palm.splice(-1, 0, [-0.14, 0.025, 0.043, 0.002, x])
      palm[palm.length - 1] = [-0.081, slim ? 0.02457 : 0.027, slim ? 0.03003 : 0.033, 0, x, 0.96, 1]
    }
    palm.splice(-1, 0, [-0.117, 0.026, 0.04, 0.003, x])
    for (let digit = 0; digit < 4; digit++) {
      const d = 0.027 - digit * 0.018
      const length = [0.068, 0.072, 0.066, 0.055][digit]
      loft(
        fingers + (sign > 0 ? 1 : 0),
        f.skin,
        detailed ? 6 : 4,
        [
          [-0.164 - length, 0.008, 0.0075, d, x - sign * 0.012, 0.8],
          [-0.197, 0.012, 0.012, d, x],
          [-0.155, 0.014, 0.012, d, x],
        ],
        'base',
      )
    }
    loft(hand, f.skin, 6, [
      [-0.175, 0.01, 0.011, 0.04, x - sign * 0.035],
      [-0.142, 0.016, 0.017, 0.04, x - sign * 0.018],
      [-0.116, 0.012, 0.013, 0.023, x],
    ])
  }
  if (fitted) {
    palm[0] = [-0.181, 0.012, 0.033, 0.001, x - sign * 0.005, 0.73]
    palm.splice(1, 0, [-0.17, 0.019, 0.04, 0, x - sign * 0.002, 0.94])
    palm[2] = [-0.155, 0.023, 0.042, 0.001, x]
    palm[4][6] = 0.19
  }
  loft(hand, f.skin, n, palm, 'base', fore, (v, c, s, r) => {
    if (!fitted || r === palm.length - 1) return
    v.x = x + (v.x - x) * (slim ? 0.93 : 1)
    v.d *= slim ? 0.95 : 1
    v.y += 0.003 * c * c - 0.002 * s * sign
    if (r < 3) v.light *= 1 - 0.12 * Math.max(0, -s * sign)
  })
}

function jersey(loft: Loft, detail: Detail, style: number, slim: boolean, kit?: { print?: Print }) {
  const n = [kit ? 6 : 5, 8, 16][detail]
  const hi = detail === 2
  const waist = slim ? 0.138 : 0.156
  // Dropped shirt hem, tapered waist, rib cage and sloping shoulders.
  const hem = kit ? 0.025 : style === 2 ? 0.073 : slim ? 0.101 : 0.083
  const cut = style === 2 ? 0.012 : 0
  const shirt: Ring[] = [
    [hem, waist + 0.021 + cut, 0.128 + cut, -0.003, 0, 0.8],
    [0.18, waist + cut, 0.11 + cut],
    [0.37, 0.175 + cut, slim ? 0.132 : 0.127, slim ? 0.014 : 0.009],
    [0.455, 0.212, 0.103, -0.005],
    [0.524, 0.094, 0.085, 0.011, 0, 0.84],
  ]
  if (hi) {
    shirt.splice(
      1,
      0,
      [hem + 0.013, waist + 0.023 + cut, 0.13 + cut, -0.003],
      [0.136, waist + 0.012 + cut, 0.125 + cut, -0.001, 0, 0.9],
    )
    shirt.splice(
      4,
      0,
      [0.255, waist + 0.01 + cut, 0.117 + cut, 0.005],
      [0.334, slim ? 0.164 : 0.173 + cut, slim ? 0.135 : 0.128, slim ? 0.016 : 0.012],
    )
    shirt.splice(-1, 0, [0.491, style === 3 ? 0.157 : 0.181, 0.093, -0.003])
    // A woven band across the chest aligns with the contour of the rib cage.
    shirt.splice(
      7,
      0,
      [0.374, 0.177 + cut, slim ? 0.131 : 0.126, slim ? 0.013 : 0.008],
      [0.405, 0.192 + cut * 0.55, 0.118, 0.002],
      [0.408, 0.193 + cut * 0.55, 0.117, 0.001],
    )
  } else if (!detail) shirt.splice(2, 1)
  for (let i = 0; i < (hi ? 3 : 1); i++) shirt[i][6] = i === 2 ? 0.45 : 0.88
  loft(
    bone.spine,
    f.shirt,
    n,
    shirt,
    hi ? 'base' : 'both',
    bone.pelvis,
    (v, c, s, r) => {
      if (kit && (r === 0 || (hi && r === 1))) {
        // The long hem must clear both halves of the rotating waistband.
        v.x = (0.193 + 0.003 * r) * s
        v.d = (0.148 + 0.003 * r) * c - 0.008
        v.blend = 1
      }
      if (kit && v.y > 0.06 && v.y < 0.3) v.x *= slim ? 1.12 : 1.055
      if (kit && v.y > 0.45) v.x *= 0.91
      v.y += Math.abs(s) * (r === shirt.length - 2 ? 0.009 : 0)
      if (style === 3 && r >= 6) v.x *= 0.92

      if (hi && r > 1 && r < 6) {
        const wrinkle = Math.sin(s * 10 + c * 3 + 0.8 * r)
        v.d += 0.003 * wrinkle * c
        v.light *= 0.99 + wrinkle * 0.048
      }
      if (hi && r < 3) v.y += 0.004 * s + 0.003 * Math.sin(s * 5 + c)
      if (hi && r === shirt.length - 1) v.y -= Math.max(0, c) ** 3 * (slim ? 0.031 : 0.016)
    },
    undefined,
    kit?.print,
  )
  if (hi) {
    loft(
      bone.spine,
      f.trim,
      12,
      [
        [0.524, 0.094, 0.085, 0.011, 0, 0.84],
        [0.532, 0.086, 0.078, 0.013],
        [0.533, 0.072, 0.072, 0.016, 0, 0.74],
      ],
      'top',
      bone.spine,
      (v, c) => {
        v.y -= Math.max(0, c) ** 3 * (slim ? 0.031 : 0.016)
      },
    )
  }
}
