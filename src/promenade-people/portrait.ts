import type { Loft, Ring } from './loft'
import { hairPrint } from './atlas'
import { features } from './features'
import { bone, cap, hair as crown, tail } from './rig'
import { fabric as f } from './wardrobe'
import type { Detail } from './model'

export function portrait(loft: Loft, level: Detail, style: number, underCap = false, printed = false) {
  const head = bone.head
  const n = [5, 8, 14][level]
  const hi = level === 2
  if (printed && level) features(loft, style, hi)
  else plainFace(loft, style, level, n)
  hairline(loft, style, hi, underCap, printed && hi ? 24 : n, printed ? crown : head)

  if (level === 1 && printed) {
    loft(tail, f.hair, 6, [
      [-0.198, 0.042, 0.03, -0.043, 0.022],
      [-0.113, 0.065, 0.05, -0.035],
      [0.021, 0.041, 0.043, 0],
    ])
    for (const sign of [-1, 1]) {
      loft(
        head,
        f.brow,
        4,
        [
          [0.66, 0.019, 0.006, 0.126, sign * 0.033],
          [0.671, 0.019, 0.006, 0.126, sign * 0.033],
        ],
        'none',
        head,
        (v) => {
          v.d -= (v.x - sign * 0.033) * sign * 0.45
        },
      )
      loft(
        bone.glasses,
        f.lens,
        5,
        [
          [0.64, 0.023, 0.009, 0.137, sign * 0.035],
          [0.67, 0.037, 0.009, 0.137, sign * 0.035],
        ],
        'both',
        bone.glasses,
        (v) => {
          v.d -= (v.x - sign * 0.035) * sign * 0.35
        },
      )
    }
  }
  if (level === 1 && (underCap || printed)) {
    loft(cap, f.sleeve, 8, [
      [0.686, 0.105, 0.135, 0.031],
      [0.762, 0.1, 0.13, 0.031],
      [0.815, 0.042, 0.05, 0.036],
    ])
    loft(cap, f.trim, 6, [
      [0.692, 0.092, 0.086, 0.14],
      [0.705, 0.09, 0.086, 0.14],
    ])
  }
  if (level === 1 && !printed) {
    for (const sign of [-1, 1]) {
      loft(head, f.brow, 4, [
        [0.65, 0.012, 0.008, 0.122, 0.034 * sign],
        [0.662, 0.017, 0.008, 0.122, 0.034 * sign],
      ])
    }
  }

  if (!hi) return
  if (style === 0) {
    // A soft running cap with a separate curved visor.
    loft(
      cap,
      underCap ? f.sleeve : f.shirt,
      printed ? 16 : 10,
      [
        [0.683, 0.103, 0.132, 0.031, 0, 0.81],
        [0.75, 0.103, 0.134, 0.033],
        [0.786, 0.078, 0.102, 0.036],
        [0.802, 0.033, 0.049, 0.036],
      ],
      'top',
      cap,
      (v, c, s, r) => {
        v.y += c * 0.012
        if (printed && r === 0) v.pigment = f.trim
        if (printed) v.light *= 1 - 0.16 * Math.abs(Math.sin(Math.atan2(s, c) * 4))
      },
    )
    loft(
      cap,
      underCap ? f.trim : f.shirt,
      10,
      [
        [0.699, 0.093, 0.086, 0.139, 0, 0.49],
        [0.709, 0.094, 0.086, 0.139],
      ],
      'both',
      cap,
      (v, c, s) => {
        v.y -= s * s * 0.02 + c * 0.007
      },
    )
  }
  if (style === 1) {
    loft(head, f.hair, printed ? 12 : 9, [
      [0.687, 0.034, 0.04, -0.093],
      [0.721, 0.059, 0.058, -0.09],
      [0.761, 0.049, 0.053, -0.085],
      [0.779, 0.024, 0.024, -0.085],
    ])
  }
  if (style === 3 && printed) {
    loft(
      tail,
      f.hair,
      12,
      [
        [-0.225, 0.026, 0.024, -0.047, 0.036, 0.74],
        [-0.177, 0.058, 0.044, -0.049, 0.027],
        [-0.132, 0.062, 0.046, -0.047, 0.01],
        [-0.079, 0.057, 0.051, -0.027, 0],
        [-0.014, 0.042, 0.042, 0],
        [0.024, 0.035, 0.036, 0.005],
      ],
      'both',
      tail,
      (v, c, s, r) => {
        const lock = Math.sin(16 * s + c * 4 + r * 0.7)
        v.light *= 0.9 + 0.19 * lock
        v.d += 0.005 * c * lock
        if (!r) v.y += 0.018 * lock
      },
    )
    loft(tail, f.trim, 10, [
      [-0.022, 0.049, 0.048, -0.003],
      [-0.005, 0.047, 0.049, 0],
    ])
  } else if (style === 3) {
    loft(head, f.hair, 9, [
      [0.45, 0.045, 0.033, -0.126, 0.039],
      [0.505, 0.068, 0.05, -0.138, 0.011],
      [0.585, 0.062, 0.054, -0.105],
      [0.677, 0.043, 0.04, -0.081],
    ])
    loft(head, f.trim, 8, [
      [0.632, 0.055, 0.054, -0.095],
      [0.648, 0.053, 0.051, -0.09],
    ])
  }

  if (!printed) plainFeatures(loft)
  for (const sign of [-1, 1]) {
    loft(
      bone.glasses,
      f.lens,
      8,
      [
        [0.635, 0.017, 0.006, 0.139, sign * 0.04, 0.58],
        [0.646, 0.028, 0.007, 0.139, sign * 0.04],
        [0.671, 0.034, 0.008, 0.139, sign * 0.04, 1.65],
      ],
      'both',
      bone.glasses,
      (v) => {
        v.d -= (v.x - sign * 0.04) * sign * 0.42
      },
    )
    loft(
      bone.glasses,
      f.frame,
      5,
      [
        [0.659, 0.005, 0.057, 0.071, sign * 0.08],
        [0.668, 0.005, 0.057, 0.071, sign * 0.08],
      ],
      'both',
      bone.glasses,
      (v, c) => {
        v.x -= 0.01 * c * sign
      },
    )
  }
  loft(bone.glasses, f.frame, 5, [
    [0.659, 0.016, 0.004, 0.148],
    [0.665, 0.016, 0.005, 0.148],
  ])
}

function plainFace(loft: Loft, style: number, level: Detail, n: number) {
  const head = bone.head
  const hi = level === 2
  const slim = style % 2 === 1
  const face: Ring[] = [
    [level ? 0.553 : 0.466, 0.039, 0.051, level ? 0.075 : 0.043, 0, 0.76],
    [0.628, 0.079, 0.093, 0.041],
    [0.707, 0.078, 0.095, 0.033],
    [0.75, 0.053, 0.064, 0.028, 0, 0.78],
  ]
  if (hi) {
    face.splice(
      1,
      0,
      [0.569, slim ? 0.048 : 0.055, 0.066, 0.068],
      [0.59, slim ? 0.059 : 0.068, 0.082, 0.053, 0, 0.93],
    )
    face.splice(
      4,
      0,
      [0.649, 0.081, 0.095, 0.039],
      [0.668, 0.079, 0.093, 0.036, 0, 0.84],
      [0.684, 0.082, 0.099, 0.036],
    )
  }
  loft(head, f.skin, n, face, 'base', head, (v, c, _s, r) => {
    if (hi && r < 3) v.pigment = f.jaw
    v.y += Math.max(0, -c) * Math.max(0, 0.62 - v.y) * 0.56
    v.d += 0.019 * Math.max(c, 0) * (1 - c)
  })
}

function hairline(loft: Loft, style: number, hi: boolean, underCap: boolean, n: number, head: number) {
  const hair: Ring[] = [
    [0.663, 0.085, 0.107, 0.03, 0, 0.66],
    [0.744, 0.088, 0.109, 0.027],
    [0.791, 0.031, 0.039, 0.032],
  ]
  if (hi) {
    hair.splice(1, 0, [0.682, 0.091, 0.11, 0.028, 0, 0.86])
    hair.splice(-1, 0, [0.776, 0.072, 0.084, 0.028, style === 0 ? 0.006 : -0.006])
  }
  const detailed = n > 16
  if (detailed) {
    hair.splice(2, 0, [0.707, 0.093, 0.115, 0.029])
    hair.splice(-2, 0, [0.761, 0.083, 0.098, 0.03])
    hair.splice(-1, 0, [0.785, 0.055, 0.065, 0.032])
  }
  loft(
    head,
    f.hair,
    n,
    hair,
    'both',
    head,
    (v, c, s, r) => {
      const fringe = style === 1 ? 0.049 : style === 2 ? 0.056 : 0.038
      const lock = Math.sin(s * 14 + 2.4 * c + style - r * 0.53)
      if (hi) {
        v.light *= 0.91 + lock * 0.19
        v.d += 0.0025 * lock * c
        v.x += 0.003 * lock * s
      }
      if (!detailed && (r === 0 || (r === 1 && hi))) {
        v.y += (c > 0 ? fringe : 0.052) * c + 0.013 * c * s
        if (c < 0 && style === 3) v.y += 0.038 * c
        if (r === 0 && c < -0.2 && hi) {
          v.x *= 0.89
          v.d += 0.016 * Math.abs(c)
        }
        if (c > 0.42) v.y += 0.009 * Math.cos(7 * s + style)
        if (c > 0 && c < 0.4) v.y -= 0.036 * Math.abs(s)
        if (style === 0 && c > 0.5) v.y -= 0.008 * s
      }
      if (r > 1 && hi) {
        v.y += s * 0.009 + 0.003 * Math.cos(7 * s + style)
        if (style === 0) {
          v.d += 0.012 * c
          v.y += 0.009 * c
          v.x += 0.009
        }
        if (style === 2) v.y -= 0.009 + 0.005 * s
      }
      if (detailed) {
        v.x *= r < 3 ? 1.03 : 0.99
        v.d += (r < 3 ? 0.003 : -0.002) * c
        v.light *= 1.11
        if (r >= 4) {
          v.y -= 0.004 + 0.005 * s
          v.x -= 0.002 * s
        }
      }
      if (detailed && r < 4) {
        const edge =
          0.653 +
          0.052 * c +
          0.009 * c * s +
          (style === 3 && c < 0 ? 0.043 * c : 0) +
          (c > 0.4 ? (fringe - 0.045) * c + 0.006 * Math.cos(8 * s + style) : 0) -
          (c > 0 && c < 0.4 ? 0.026 * Math.abs(s) : 0)
        v.y = [edge, edge + 0.009, edge * 0.52 + 0.358, 0.738 + 0.006 * c][r]
        if (style === 2) v.y -= Math.min(0.012, Math.max(0, 0.009 * c))
        if (r === 0) {
          v.x *= 0.96
          v.d -= 0.007 * c
          v.y += 0.0025 * Math.sin(31 * s + style)
          v.light *= 0.75
        }
        if (c < -0.25 && r < 2) {
          v.x *= r === 0 ? 0.87 : 0.96
          v.d += (r === 0 ? 0.018 : 0.007) * Math.abs(c)
        }
      }
      if (underCap && v.y > 0.665) {
        v.x *= 0.92
        v.d = 0.03 + (v.d - 0.03) * 0.9
        v.y = 0.665 + (v.y - 0.665) * 0.82
      }
    },
    undefined,
    detailed ? hairPrint : undefined,
  )
}

function plainFeatures(loft: Loft) {
  const head = bone.head
  // Bridge, tip and underside of nose. A thin warm crease suggests closed lips.
  loft(head, f.skin, 6, [
    [0.618, 0.012, 0.008, 0.136, 0, 0.68],
    [0.625, 0.016, 0.016, 0.14],
    [0.633, 0.011, 0.015, 0.14],
    [0.675, 0.009, 0.009, 0.127],
  ])
  loft(
    head,
    f.lip,
    8,
    [
      [0.587, 0.015, 0.004, 0.134, 0, 0.68],
      [0.592, 0.024, 0.004, 0.134],
      [0.594, 0.011, 0.003, 0.134],
    ],
    'both',
    head,
    (v) => {
      v.y += 0.004 * (v.x / 0.024) ** 2
      v.d -= 0.003 * (v.x / 0.024) ** 2
    },
  )
  for (const sign of [-1, 1]) {
    const centre = 0.034 * sign
    loft(head, f.skin, 6, [
      [0.604, 0.009, 0.011, 0.02, sign * 0.079, 0.8],
      [0.635, 0.014, 0.018, 0.016, sign * 0.081],
      [0.66, 0.011, 0.013, 0.01, sign * 0.081],
    ])
    loft(
      head,
      f.eye,
      6,
      [
        [0.651, 0.009, 0.004, 0.126, centre],
        [0.655, 0.015, 0.005, 0.126, centre],
        [0.659, 0.01, 0.005, 0.126, centre],
      ],
      'both',
      head,
      (v) => {
        v.d -= (v.x - centre) * sign * 0.42
        v.y += (v.x - centre) * sign * 0.1
      },
    )
    loft(
      head,
      f.iris,
      5,
      [
        [0.651, 0.004, 0.003, 0.131, centre],
        [0.657, 0.006, 0.003, 0.131, centre],
        [0.661, 0.005, 0.003, 0.13, centre],
      ],
      'both',
      head,
      (v) => {
        v.d -= (v.x - centre) * sign * 0.42
      },
    )
    loft(
      head,
      f.brow,
      5,
      [
        [0.659, 0.014, 0.003, 0.129, centre],
        [0.661, 0.013, 0.002, 0.128, centre],
      ],
      'both',
      head,
      (v) => {
        v.d -= (v.x - centre) * sign * 0.44
        v.y -= 0.003 * ((v.x - centre) / 0.014) ** 2
      },
    )
    loft(
      head,
      f.brow,
      6,
      [
        [0.67, 0.019, 0.004, 0.127, centre],
        [0.675, 0.021, 0.005, 0.126, centre],
      ],
      'both',
      head,
      (v) => {
        v.d -= (v.x - centre) * sign * 0.55
        v.y += 0.004 - Math.abs(v.x - centre) * 0.16
      },
    )
  }
}
