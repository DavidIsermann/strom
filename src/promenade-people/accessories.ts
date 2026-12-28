import { Vector3 } from 'three'
import { sportsPrint } from './atlas'
import type { Loft, Ring } from './loft'
import { bone, pack, phone, shoulder, watch } from './rig'
import { fabric as f } from './wardrobe'

export function accessories(loft: Loft, style: number, close: boolean, fitted = false) {
  const size = close ? 12 : 6
  // Paper cup with kraft sleeve and a separate rolled rim.
  loft(
    bone.cup,
    f.sole,
    size,
    [
      [-0.058, 0.03, 0.03],
      [0.051, 0.042, 0.042],
    ],
    'base',
  )
  loft(
    bone.cup,
    f.coffee,
    size,
    [
      [0.048, 0.04, 0.04],
      [0.051, 0.04, 0.04],
    ],
    'top',
  )
  loft(
    phone,
    f.frame,
    8,
    [
      [-0.072, 0.036, 0.006],
      [0.072, 0.036, 0.006],
    ],
    'both',
    phone,
    (v, c, s) => {
      v.x *= 1 + 0.38 * c * c
      v.d *= 1 + 0.38 * s * s
    },
  )
  const bag: Ring[] = [
    [0.09, 0.112, 0.061, -0.151, 0, 0.72],
    [0.169, 0.151, 0.093, -0.154],
    [0.376, 0.148, 0.083, -0.138],
    [0.46, 0.095, 0.059, -0.114],
  ]
  if (close) {
    bag.splice(1, 0, [0.109, 0.143, 0.086, -0.152, 0, 0.83])
    bag.splice(-1, 0, [0.407, 0.142, 0.079, -0.127], [0.44, 0.123, 0.07, -0.121])
  }
  loft(pack, f.pack, size, bag, 'both', pack, (v, c, s) => {
    v.x *= 1 + 0.21 * c * c
    v.d += 0.012 * c * s * s
  })
  if (!close) return

  loft(
    pack,
    f.pack,
    10,
    [
      [0.128, 0.09, 0.019, -0.231, 0, 0.69],
      [0.156, 0.108, 0.035, -0.232],
      [0.243, 0.106, 0.035, -0.221],
      [0.264, 0.103, 0.027, -0.217, 0, 0.74],
      [0.27, 0.099, 0.023, -0.214],
    ],
    'both',
    pack,
    (v, c, s, r) => {
      if (r === 3) v.pigment = f.frame
      v.d += 0.029 * s * s
    },
  )
  loft(pack, f.brass, 6, [
    [0.217, 0.013, 0.003, -0.262],
    [0.234, 0.014, 0.003, -0.261],
  ])
  for (const sign of [-1, 1]) {
    if (fitted) {
      harness(loft, style, sign)
      continue
    }
    const x = sign * (style === 3 ? 0.102 : 0.119)
    const depth = style === 2 ? 0.013 : 0
    // Each strap runs from the upper bag over the clavicle to the flank.
    const strap: Ring[] = [
      [0.17, 0.014, 0.018, 0.003, 0.164 * sign, 0.73],
      [0.25, 0.016, 0.012, 0.06 + depth, 0.152 * sign],
      [0.346, 0.024, 0.011, 0.121 + depth, x],
      [0.403, 0.023, 0.011, 0.116 + depth, x * 0.94],
      [0.455, 0.022, 0.011, 0.091 + depth, x],
      [0.498, 0.022, 0.014, 0.057 + depth, x],
      [0.518, 0.023, 0.027, 0.019, x],
      [0.516, 0.023, 0.027, -0.023, x],
      [0.49, 0.023, 0.02, -0.065, x],
      [0.424, 0.024, 0.027, -0.114, x],
    ]
    loft(pack, f.pack, 6, strap, 'none', pack, (v, c, s, r) => {
      // Turn the section as the webbing goes over the shoulder.
      const tilt = [0.2, 0.55, 0.21, -0.2, -0.48, -0.75, -1.25, -1.77, -2.36, -2.9][r]
      const radius = strap[r][2]
      v.d += c * radius * (Math.cos(tilt) - 1)
      v.y -= c * radius * Math.sin(tilt)
      v.light *= 1 - 0.31 * Math.abs(s)
    })
  }
  loft(
    bone.cup,
    f.sole,
    12,
    [
      [0.046, 0.043, 0.043],
      [0.051, 0.045, 0.045],
      [0.055, 0.043, 0.043],
      [0.051, 0.04, 0.04],
    ],
    'none',
  )
  loft(
    bone.cup,
    f.pack,
    12,
    [
      [-0.034, 0.034, 0.034],
      [0.019, 0.041, 0.041],
    ],
    'none',
  )
  loft(phone, f.lens, 8, [
    [-0.063, 0.032, 0.002, -0.006],
    [0.066, 0.032, 0.002, -0.006],
  ])
  loft(phone, f.lens, 6, [
    [0.047, 0.009, 0.003, 0.006, 0.019],
    [0.063, 0.009, 0.003, 0.006, 0.019],
  ])
  loft(watch, f.frame, 10, [
    [-0.066, 0.035, 0.041, 0, -shoulder],
    [-0.043, 0.036, 0.042, 0, -shoulder],
  ])
  loft(watch, f.lens, 8, [
    [-0.074, 0.006, 0.011, 0, -shoulder - 0.034],
    [-0.055, 0.008, 0.02, 0, -shoulder - 0.034],
    [-0.035, 0.006, 0.011, 0, -shoulder - 0.034],
  ])
}

// Both ends of the webbing turn into the bag. Keep the strap flat by
// rolling each section with its tangent, even under the arm and at the top.
function harness(loft: Loft, style: number, sign: number) {
  const slim = style % 2 === 1
  const side = style === 2 ? 11 : slim ? -15 : 0
  const chest = style === 2 ? 10 : slim ? 12 : 0
  const shoulderX = style === 2 ? 117 : slim ? 101 : 109
  // x, height, forward, half-width, outward normal hint (mm).
  const path = [
    [117, 149, -146, 11, 1, 0, -0.6],
    [149 + side, 168, -74, 12, 1, 0, -0.32],
    [163 + side, 191, -16, 12, 1, 0, 0],
    [161 + side, 214, 21, 12, 1, 0, 0.33],
    [152 + side, 242, 59 + chest * 0.3, 12, 0.91, 0, 0.58],
    [147 + side, 257, 72 + chest * 0.3, 14, 0.86, 0, 0.64],
    [146 + side, 260, 75 + chest * 0.3, 15, 0.86, 0, 0.64],
    [143 + side, 268, 82 + chest * 0.3, 15, 0.82, 0, 0.67],
    [140 + side, 273, 85 + chest * 0.3, 15, 0.82, 0, 0.67],
    [131 + side, 296, 99 + chest * 0.33, 18, 0.75, 0, 0.82],
    [shoulderX + 6, 333, 116 + chest, 20, 0.62, 0, 1],
    [shoulderX - 2, 369, 121 + chest * 0.64, 20, 0.51, 0, 1],
    [shoulderX - 5, 407, 113 + chest * 0.57, 20, 0.41, 0.13, 1],
    [shoulderX - 5, 444, 100 + chest * 0.23, 20, 0.36, 0.25, 1],
    [shoulderX - 3, 472, 82, 20, 0.34, 0.65, 1],
    [shoulderX, 495, 57, 20, 0.34, 1, 0.65],
    [shoulderX + 1, 508, 28, 20, 0.29, 1, 0.26],
    [shoulderX + 1, 510, -4, 20, 0.27, 1, 0],
    [shoulderX - 1, 507, -33, 20, 0.27, 1, -0.38],
    [shoulderX - 5, 496, -61, 20, 0.24, 0.86, -0.7],
    [shoulderX - 10, 476, -85, 20, 0.22, 0.52, -1],
    [shoulderX - 16, 445, -112, 20, 0.19, 0.3, -1],
    [shoulderX - 19, 425, -126, 20, 0.1, 0.2, -1],
  ]
  const points = path.map(([x, y, d]) => new Vector3(x, y, -d))
  const frames = path.map(([, , , w, nx, ny, nd], i) => {
    const tangent = new Vector3()
      .subVectors(points[Math.min(i + 1, path.length - 1)], points[Math.max(i - 1, 0)])
      .normalize()
    const across = new Vector3(nx, ny, -nd).cross(tangent).normalize()
    const normal = new Vector3().crossVectors(tangent, across)
    return { across: across.multiplyScalar(w), normal: normal.multiplyScalar(i < 6 ? 3 : i < 8 ? 9 : 7) }
  })
  const at = new Vector3()
  loft(
    pack,
    f.pack,
    8,
    path.map(() => [0, 0, 0]),
    'none',
    pack,
    (v, c, s, r) => {
      const { across, normal } = frames[r]
      at.copy(points[r])
        .addScaledVector(across, sign * s * (1 + 0.49 * c * c))
        .addScaledVector(normal, c * (1 + 0.39 * s * s))
      v.x = (sign * at.x) / 1000
      v.y = at.y / 1000
      v.d = -at.z / 1000
      v.light = 0.99 - 0.39 * s ** 8
      if (r === 6 || r === 7) v.pigment = f.frame
    },
    undefined,
    sportsPrint(5),
  )
}
