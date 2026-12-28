import { Form, Joint, legX, sides, tilt, type Fit, type Point } from './form'
import { portrait } from './portrait'

const cream = 0xf5ebd9,
  dark = 0x20232b,
  denim = 0x394765
export const ankleY = 0.084,
  ankleZ = 0.086

function leg(g: Form, f: Fit, s: number) {
  const x = s * legX
  const knee = f.hipY - f.length
  const ankle = knee - f.length
  const pants = f.pants,
    skin = f.sport ? f.skin : pants
  const sock = f.sport ? cream : f.market ? 0x933b32 : 0x313947
  const shoe = f.sport ? 0xfaf5e2 : f.market ? 0x733c26 : 0x223653
  const n = g.count(12, 8, 5)
  // Straight bind pose, from ankle to pelvis. Several blended rings wrap
  // around the kneecap so there is no opening even at top dead centre.
  g.joint = s === 1 ? Joint.rightKnee : Joint.leftKnee
  g.other = s === 1 ? Joint.rightHip : Joint.leftHip
  g.loft(
    [x, knee, f.hipZ],
    [
      [-f.length - 0.018, 0.033, 0.039, 0, sock],
      [-f.length + 0.04, 0.033, 0.039, 0, sock],
      [-0.3, 0.039, 0.043, 0.005, sock],
      [-0.296, 0.04, 0.044, 0.005, f.sport ? f.accent : pants],
      [-0.256, 0.046, 0.054, 0.012, skin],
      [-0.172, 0.057, 0.066, 0.013, skin],
      [-0.106, 0.054, 0.062, 0.007, skin],
      [-0.05, 0.049, 0.058, 0, skin, 0.04],
      [-0.018, 0.052, 0.066, -0.01, skin, 0.26],
      [0, 0.055, 0.074, -0.012, skin, 0.5],
      [0.023, 0.054, 0.069, -0.01, skin, 0.79],
      [0.067, 0.057, 0.068, -0.006, skin, 0.98],
      [0.09, 0.062, 0.072, 0, skin, 1],
      [0.095, 0.063, 0.074, 0, f.sport ? f.accent : pants, 1],
      [0.123, 0.069, 0.08, 0, f.sport ? f.accent : pants, 1],
      [0.126, 0.07, 0.081, 0, pants, 1],
      [0.23, 0.084, 0.093, -0.002, pants, 1],
      [0.32, 0.086, 0.099, 0, pants, 1],
      [f.length - 0.008, 0.072, 0.092, 0, pants, 1],
      [f.length + 0.046, 0.044, 0.058, 0, pants, 1],
    ],
    pants,
    0,
    n,
  )
  if (!f.sport && !g.far) {
    g.loft(
      [x, ankle, f.hipZ],
      [
        [0.067, 0.048, 0.052],
        [0.083, 0.049, 0.055],
        [0.21, 0.062, 0.071, 0.01],
        [0.28, 0.059, 0.068, 0.011],
      ],
      pants,
      0,
      n,
    )
    g.loft(
      [x, ankle, f.hipZ],
      [
        [0.057, 0.05, 0.058],
        [0.086, 0.053, 0.058],
      ],
      f.market ? denim : 0xada18c,
      0,
      n,
    )
  }
  g.joint = s === 1 ? Joint.rightAnkle : Joint.leftAnkle
  const sole: Point = [x, ankle - ankleY, f.hipZ - ankleZ]
  const trim = f.sport ? dark : cream
  g.loft(
    sole,
    [
      [0.01, 0.04, 0.125, 0.043, trim],
      [0.017, 0.052, 0.137, 0.04, trim],
      [0.033, 0.052, 0.14, 0.04, trim],
      [0.036, 0.053, 0.14, 0.04],
      [0.06, 0.051, 0.131, 0.044],
      [0.075, 0.046, 0.1, 0.061],
      [0.102, 0.043, 0.062, 0.092],
      [0.108, 0.039, 0.056, 0.092, trim],
      [0.096, 0.034, 0.045, 0.089, dark],
    ],
    shoe,
    0,
    n,
    true,
  )
  if (g.close) {
    for (let i = 0; i < 3; i++) {
      const dz = 0.015 + i * 0.018,
        dy = 0.071 + i * 0.009
      g.line(
        [
          tilt(sole, 0, -0.041, dy - 0.017, dz),
          tilt(sole, 0, 0, dy, dz),
          tilt(sole, 0, 0.041, dy - 0.017, dz),
        ],
        0.004,
        f.sport ? 0x7d8483 : cream,
        4,
      )
    }
  }
}

export function armFit(f: Fit, s: number) {
  const shoulder = tilt(f.hip, -f.lean, s * (f.market ? 0.155 : 0.171), 0.466, 0)
  const grip: Point = [f.grip[0] * s, f.grip[1], f.grip[2]]
  const dy = shoulder[1] - grip[1],
    dz = shoulder[2] - grip[2],
    d = Math.hypot(dy, dz)
  const b = Math.sqrt(Math.max(0.003, 0.316 ** 2 - d * d * 0.25)) / d
  const elbow: Point = [
    s * (f.sport ? 0.214 : 0.231),
    shoulder[1] - 0.5 * dy - b * dz,
    shoulder[2] - 0.5 * dz + b * dy,
  ]
  return { shoulder, grip, elbow }
}

function arm(g: Form, f: Fit, s: number) {
  const jacket = f.main,
    stripe = f.accent
  const { shoulder, grip, elbow } = armFit(f, s)
  const n = g.count(11, 7, 5)
  const sleeve = f.sport ? f.skin : jacket
  const hand = f.sport ? dark : f.skin
  g.joint = Joint.torso
  g.other = Joint.frame
  g.tube(
    shoulder,
    elbow,
    [
      [-0.187, 0.012],
      [-0.141, 0.041],
      [-0.048, 0.059],
      [0.08, 0.063],
      [0.36, 0.056, undefined, 0.12],
      [0.485, 0.052, undefined, 0.2],
      [0.493, 0.053, stripe, 0.2],
      [0.61, 0.051, stripe, 0.25],
      [0.62, 0.05, sleeve, 0.27],
      [0.78, 0.045, sleeve, 0.39],
      [0.993, 0.043, sleeve, 0.51],
      [1.08, 0.031, sleeve, 0.55],
    ],
    jacket,
    n,
  )
  if (s < 0) g.other = Joint.forearm
  g.tube(
    elbow,
    grip,
    [
      [-0.11, 0.029, sleeve, 0.46],
      [0.008, 0.044, sleeve, 0.51],
      [0.23, 0.046, sleeve, 0.66],
      [0.55, 0.036, sleeve, 0.8],
      [0.764, 0.029, sleeve, 0.95],
      [0.783, 0.03, f.sport ? hand : stripe, 0.97],
      [0.866, 0.03, f.sport ? hand : stripe, 1],
      [0.885, 0.028, hand, 1],
      [1, 0.025, hand, 1],
    ],
    sleeve,
    n,
  )
  g.joint = s < 0 ? Joint.forearm : Joint.frame
  g.oval(grip, 0.04, 0.034, 0.052, hand, f.sport ? 0.33 : 0, g.count(10, 6, 5))
  if (g.close) {
    const p: Point = [grip[0] - 0.028 * s, grip[1] - 0.012, grip[2] - 0.013]
    g.oval(p, 0.018, 0.024, 0.041, hand, 0.44, 7)
    if (s < 0) g.joint = Joint.fingers
    for (let i = 0; i < 4; i++) {
      const x = grip[0] + s * (i - 1.5) * 0.017
      g.oval([x, grip[1] - 0.027, grip[2] - 0.041], 0.008, 0.026 - i * 0.0015, 0.01, f.skin, 0.09, 7, 4)
    }
  }
}

function straps(g: Form, f: Fit) {
  const p = (x: number, y: number, z: number) => tilt(f.hip, -f.lean, x, y, z)
  for (const s of sides) {
    const x = s * 0.112
    const strap = [
      p(x, 0.446, 0.14),
      p(x, 0.52, 0.034),
      p(x, 0.514, -0.053),
      p(x, 0.449, -0.107),
      p(x, 0.347, -0.116),
      p(x * 1.35, 0.242, -0.058),
      p(x * 1.35, 0.22, 0.11),
    ]
    g.line(strap, 0.02, dark)
    g.bar(p(x, 0.413, -0.111), p(x, 0.367, -0.12), 0.021, 0xbcc4be)
  }
}

function rolltop(g: Form, f: Fit) {
  const p = (x: number, y: number, z: number) => tilt(f.hip, -f.lean, x, y, z)
  const bag = 0xc68738
  g.loft(
    p(0, 0.162, 0.133),
    [
      [0, 0.121, 0.046],
      [0.024, 0.142, 0.074],
      [0.269, 0.144, 0.08],
      [0.306, 0.154, 0.067],
      [0.337, 0.148, 0.051],
      [0.347, 0.134, 0.02],
    ],
    bag,
    -f.lean,
    g.count(16, 10, 6),
    true,
  )
  g.tube(
    p(-0.156, 0.485, 0.171),
    p(0.156, 0.485, 0.171),
    [
      [0, 0],
      [0, 0.032],
      [1, 0.032],
      [1, 0],
    ],
    f.accent,
  )
  if (g.far) return
  straps(g, f)
  for (const s of sides) g.bar(p(s * 0.112, 0.424, 0.208), p(s * 0.112, 0.202, 0.208), 0.012, 0x6a462e)
  g.line([p(0, 0.491, 0.201), p(0, 0.389, 0.215), p(0, 0.338, 0.218)], 0.013, dark)
  g.bar(p(-0.113, 0.26, 0.215), p(0.113, 0.26, 0.215), 0.013, cream)
}

// Square insulated box with a chamfered lid. The three staggered stripes are
// the only marking. Every panel owns its vertices to keep the edges crisp.
function deliveryBox(g: Form, f: Fit) {
  const p = (x: number, y: number, z: number) => tilt(f.hip, -f.lean, x, y, z)
  const width = 0.25,
    front = 0.135,
    rear = 0.45
  // Extrude a side view, given as [y, z] from the lower front edge rearwards.
  function prism(outline: [number, number][], x: number, colour: number) {
    outline.forEach(([y, z], i) => {
      const [v, w] = outline[(i + 1) % outline.length]
      // Bottom slightly darker, lid lighter. The scene lights do the rest.
      const light = v === y ? (w > z ? 0.8 : 1) : 0.95
      g.panel([p(-x, y, z), p(x, y, z), p(x, v, w), p(-x, v, w)], colour, light)
    })
    g.panel(
      outline.map(([y, z]) => p(-x, y, z)),
      colour,
      0.92,
    )
    g.panel(outline.map(([y, z]) => p(x, y, z)).reverse(), colour, 0.92)
  }
  const band = (low: number, high: number, out: number): [number, number][] => [
    [low, front - out],
    [low, rear + out],
    [high, rear + out],
    [high, front - out],
  ]
  prism(
    [
      [0.115, front],
      [0.115, rear],
      [0.46, rear],
      [0.57, rear - 0.09],
      [0.57, front],
    ],
    width,
    f.accent,
  )
  if (g.far) return
  prism(band(0.103, 0.14, 0.006), width + 0.006, dark)
  prism(band(0.442, 0.45, 0.004), width + 0.004, dark)
  prism(
    [
      [0.17, 0.098],
      [0.17, front],
      [0.46, front],
      [0.46, 0.098],
    ],
    0.15,
    dark,
  )
  for (let i = 0; i < 3; i++) {
    const low = 0.18 + i * 0.022,
      high = 0.37 + i * 0.022
    const slant = 0.3 * (high - low)
    const a = 0.05 * i,
      b = a + 0.029
    const x = width + 0.005
    // Mirrored to climb towards the direction of travel on either side.
    const side = (s: number): Point[] => [
      p(s * x, low, 0.4 - a),
      p(s * x, low, 0.4 - b),
      p(s * x, high, 0.4 - b - slant),
      p(s * x, high, 0.4 - a - slant),
    ]
    g.panel(side(1), cream)
    g.panel(side(-1).reverse(), cream)
    const z = rear + 0.005,
      left = -0.09
    g.panel(
      [
        p(left + a, low, z),
        p(left + b, low, z),
        p(left + b + slant, high, z),
        p(left + a + slant, high, z),
      ],
      cream,
    )
  }
  straps(g, f)
  g.line(
    [p(-0.06, 0.565, 0.25), p(-0.05, 0.59, 0.25), p(0.05, 0.59, 0.25), p(0.06, 0.565, 0.25)],
    0.009,
    dark,
  )
}

export function rider(g: Form, f: Fit) {
  const n = g.count(18, 11, 7)
  const waist = f.sport ? 0.13 : 0.154
  const shoulders = f.market ? 0.166 : 0.183
  const band = f.sport ? f.accent : f.main
  g.joint = Joint.frame
  g.loft(
    f.hip,
    [
      [-0.105, 0.076, 0.085],
      [-0.081, 0.143, 0.12],
      [-0.019, 0.175, 0.131],
      [0.058, 0.159, 0.119],
      [0.11, 0.13, 0.099],
    ],
    f.pants,
    -0.16,
    n,
  )
  for (const s of sides) leg(g, f, s)
  g.joint = Joint.torso
  const p = (x: number, y: number, z: number) => tilt(f.hip, -f.lean, x, y, z)
  g.loft(
    f.hip,
    [
      [f.market ? -0.061 : 0.021, 0.171, 0.128],
      [0.051, 0.174, 0.133],
      [0.083, 0.168, 0.13],
      [0.142, 0.149, 0.112],
      [0.206, waist, 0.106],
      [0.285, waist + 0.011, 0.113],
      [0.322, waist + 0.017, 0.119],
      [0.326, waist + 0.017, 0.119, 0, band],
      [0.365, shoulders - 0.013, 0.122, 0, band],
      [0.369, shoulders - 0.013, 0.122, 0, f.sport ? cream : f.main],
      [0.382, shoulders - 0.01, 0.123, 0, f.sport ? cream : f.main],
      [0.386, shoulders - 0.01, 0.123],
      [0.42, shoulders, 0.117],
      [0.463, shoulders, 0.104],
      [0.493, shoulders - 0.019, 0.092],
      [0.524, 0.083, 0.073],
      [0.54, 0.064, 0.061],
      [0.539, 0.048, 0.05],
    ],
    f.main,
    -f.lean,
    n,
  )
  if (!g.far) {
    g.line(
      [
        p(0, 0.066, -0.133),
        p(0, 0.206, -0.108),
        p(0, 0.316, -0.119),
        p(0, 0.382, -0.125),
        p(0, 0.46, -0.106),
        p(0, 0.525, -0.074),
      ],
      0.0037,
      f.sport ? cream : dark,
      4,
    )
    g.bar(p(0.058, 0.414, -0.114), p(0.105, 0.417, -0.099), 0.007, cream)
    if (f.sport) {
      g.loft(
        p(0, 0.108, 0.096),
        [
          [0, 0.111, 0.032],
          [0.114, 0.114, 0.044],
          [0.119, 0.114, 0.044, 0, band],
        ],
        f.main,
        -f.lean,
        10,
        true,
      )
    }
  }
  g.bar(p(0, 0.471, 0), [0, f.neck[1] + 0.085, f.neck[2] - 0.029], 0.061, f.skin, 0.052, n)
  if (f.courier) deliveryBox(g, f)
  else if (f.commuter) rolltop(g, f)
  if (f.market) {
    g.loft(
      f.neck,
      [
        [-0.082, 0.096, 0.092],
        [-0.061, 0.12, 0.113],
        [-0.019, 0.106, 0.104],
        [0.009, 0.086, 0.077],
      ],
      f.accent,
      -0.28,
      n,
    )
    g.line(
      [p(0.052, 0.51, 0.061), p(0.102, 0.503, 0.163), p(0.116, 0.439, 0.239), p(0.092, 0.42, 0.3)],
      0.028,
      f.accent,
    )
    g.bar(p(0.116, 0.44, 0.239), p(0.107, 0.434, 0.264), 0.029, cream)
  }
  for (const s of sides) arm(g, f, s)
  g.joint = Joint.head
  portrait(g, f)
}
