import { brick, slate, lime, iron, type Builder } from '../kaiserswerth/fabric'
import { plank, post } from './surfaces'

const clay = brick(0x99583e),
  floor = brick(0x704433)
const timber = post(0x593e2f),
  cill = plank(0x634536),
  slateGrey = slate(0x4a4b49)
const gutter = 0x5e6362,
  shadow = 0x312c26
function crate(m: Builder, x: number, y: number, z: number, full: boolean) {
  m.box(x, y + 0.094, z, 1.04, 0.52, 0.814, 0x64513c)
  for (const a of [-1, 1]) {
    m.box(x + 0.434 * a, y, z, 0.097, 0.097, 0.84, cill)
    m.detail(1, () => {
      for (let j = 0; j < 4; j++) {
        m.box(x, y + 0.11 + j * 0.137, z + 0.422 * a, 1.094, 0.12, 0.038, plank(0xb28a58))
        m.box(x + 0.542 * a, y + 0.11 + j * 0.137, z, 0.053, 0.12, 0.855, plank(0x8e6e44))
      }
      for (const b of [-1, 1])
        m.box(x + 0.477 * b, y + 0.1, z + 0.444 * a, 0.073, 0.557, 0.052, post(0x886543))
    })
  }
  if (full)
    m.detail(2, () => {
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 4; j++) {
          const colour = [0x903124, 0xb45b2a, 0x857a2f][(j + 2 * i) % 3]
          m.round(
            x + (i - 2) * 0.178,
            z + (j - 1.5) * 0.177,
            0.6 + y,
            0.683 + y,
            0.091,
            0.054,
            colour,
            5,
          )
        }
    })
}

function roof(m: Builder, w: number, d: number, h: number, rise: number, red: boolean, gable: number) {
  const tile = red ? slate(0x954d34) : slateGrey
  // Recess the gable and run the actual roof planes past both walls.
  const over = 0.38
  for (const s of [-1, 1]) {
    const x = (s * w) / 2,
      z = s * (d / 2 + over)
    m.face(gable, [x, h, -d / 2], [x, h, d / 2], [x, h + rise, 0])
    m.face(
      tile,
      [-w / 2 - over, h - (over * 2 * rise) / d, z],
      [w / 2 + over, h - (over * 2 * rise) / d, z],
      [w / 2 + over, h + rise, 0],
      [-w / 2 - over, h + rise, 0],
    )
    m.detail(1, () => {
      const y = h - (over * 2 * rise) / d
      m.box(0, y - 0.139, z, w + 0.76, 0.139, 0.11, cill)
      m.box(0, y - 0.123, z + s * 0.092, w + 0.8, 0.094, 0.113, gutter)
      m.round(x - 0.19 * s, s * (d / 2 + 0.065), -0.32, y - 0.2, 0.063, 0.06, gutter, 7)
      m.beam([x - 0.19 * s, y - 0.2, s * (d / 2 + 0.065)], [x - 0.19 * s, y - 0.084, z], 0.105, gutter)
      for (const end of [-1, 1]) {
        const u = (w / 2 + over) * end
        m.beam([u, y - 0.05, z], [u, h + rise - 0.04, 0], 0.112, cill, 0.146)
      }
      for (let i = 0; i < Math.floor(w); i++) {
        const a = i - w * 0.5 + 0.5
        m.beam([a, h - 0.201, s * (d / 2 - 0.022)], [a, y - 0.1, z], 0.104, timber, 0.127)
      }
    })
  }
  m.box(0, h + rise - 0.062, 0, w + 0.85, 0.132, 0.193, tile)
}

function hinged(m: Builder, x: number, w: number, h: number, paint: number) {
  m.box(x, 0.01, 0, w + 0.2, h + 0.1, 0.08, shadow)
  for (const d of [-1, 1]) {
    const a = x + d * (w * 0.25 + 0.016)
    m.box(a, 0.062, 0.047, w * 0.5 - 0.041, h - 0.06, 0.06, post(paint))
    m.detail(1, () => {
      for (const y of [0.28, h - 0.32]) m.box(a, y, 0.089, w * 0.5 - 0.071, 0.145, 0.05, plank(paint))
      m.beam(
        [x + d * (w * 0.5 - 0.086), 0.38, 0.096],
        [x + d * 0.081, h - 0.29, 0.096],
        0.057,
        plank(paint),
        0.118,
      )
      m.box(x + 0.082 * d, h * 0.43, 0.105, 0.055, 0.23, 0.041, iron)
    })
    m.detail(2, () => {
      for (let j = 1; j < 8; j++)
        m.box(x + (d * j * w) / 16, 0.074, 0.08, 0.012, h - 0.073, 0.008, shadow)
      for (const y of [0.33, h - 0.27]) m.box(x + d * w * 0.43, y, 0.122, w * 0.183, 0.06, 0.021, iron)
    })
  }
}

/** Long open sorting bay with a tiled overhang, stacked palox crates and
 * the darker rear wall visible between the knee braces. +Z faces the lane. */
export function orchard(m: Builder) {
  m.box(0, -0.55, 0, 10.48, 0.67, 5.75, 0x706459)
  m.box(-2, 0.1, -0.95, 6.42, 3.06, 3.68, clay)
  m.box(3.21, 0.1, 0, 3.96, 3.06, 5.55, clay)
  m.box(0, 2.964, 2.7, 10.45, 0.232, 0.208, cill)
  m.box(0, 3.06, 0, 10.39, 0.102, 5.51, shadow)
  roof(m, 10.42, 5.56, 3.16, 1.75, true, plank(0x685043))
  m.at(3.16, 0.11, 2.79, 0, () => hinged(m, 0, 2.81, 2.48, 0x41574a))
  for (const x of [-5.063, -1.92, 1.206]) {
    m.box(x, 0.1, 2.685, 0.205, 2.89, 0.206, timber)
    m.box(x, 0.095, 2.685, 0.345, 0.42, 0.346, 0x887968)
    for (const s of [-1, 1])
      if (Math.abs(x + s * 0.9) < 5.19)
        m.beam([x, 2.14, 2.68], [x + s * 0.91, 3, 2.68], 0.157, timber, 0.16)
  }
  m.detail(1, () => {
    m.panel(-2.01, 0.14, 0.903, 6.05, 2.92, 0x493729)
    for (const [x, z, n] of [
      [-4.3, 1.59, 2],
      [-3.04, 1.61, 2],
      [-0.92, 2.25, 1],
      [0.37, 2.08, 1],
      [-3.81, 2.68, 1],
    ]) {
      for (let i = 0; i < n; i++) crate(m, x, 0.131 + i * 0.676, z, i + 1 === n)
    }
    for (const x of [-5.22, 5.22])
      m.at(x, 0, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2, () => {
        m.panel(0, 3.39, 0, 1.15, 0.66, shadow)
        for (let j = 0; j < 5; j++) m.box(0, 3.42 + j * 0.133, 0.037, 1.145, 0.077, 0.115, cill)
      })
  })
}

export function stable(m: Builder) {
  m.box(0, -0.75, 0, 15.2, 4.27, 7.36, clay)
  m.box(0, -0.76, 0, 15.25, 1.38, 7.395, floor)
  m.box(0, 3.23, 0, 15.23, 0.177, 7.401, lime)
  roof(m, 15.2, 7.36, 3.52, 2.59, false, clay)
  m.at(-2.3, 0.002, 3.696, 0, () => hinged(m, 0, 3.84, 3.09, 0x40504a))
  for (const x of [-6.18, 1.38, 3.57, 5.83]) {
    m.box(x, 1.179, 3.693, 1.36, 1.42, 0.082, lime)
    m.panel(x, 1.273, 3.738, 1.15, 1.214, 0x384343)
    m.detail(1, () => {
      m.box(x, 1.15, 3.79, 1.55, 0.09, 0.19, 0xa29680)
      for (const dx of [-0.29, 0, 0.29]) m.box(x + dx, 1.271, 3.754, 0.04, 1.231, 0.051, 0x8a8880)
      for (const y of [1.681, 2.084]) m.box(x, y, 3.754, 1.179, 0.039, 0.037, 0x8a8880)
      for (let j = -4; j <= 4; j++) m.box(x + j * 0.158, 2.61, 3.707, 0.119, 0.242, 0.07, floor)
    })
  }
  for (const d of [-1, 1])
    m.at(d * 7.61, 0, 0, (-d * Math.PI) / 2, () => {
      m.box(0, 3.59, 0, 1.59, 1.523, 0.06, lime)
      m.at(0, 3.64, 0.045, 0, () => hinged(m, 0, 1.26, 1.24, 0x496153))
      m.box(0, 5.358, 0.529, 0.125, 0.129, 1.4, cill)
      m.detail(1, () => m.round(0, 1.068, 5.094, 5.388, 0.062, 0.063, iron, 7))
    })
  // Open cart shed, attached at the right end.
  m.box(9.92, -0.53, 0, 4.6, 0.59, 6.4, 0x716859)
  for (const z of [-3, 0, 3]) {
    m.box(11.9, 0.05, z, 0.197, 2.41, 0.2, timber)
    m.beam([7.47, 3.027, z], [12.28, 2.32, z], 0.174, cill, 0.22)
  }
  m.face(slateGrey, [7.55, 3.16, -3.48], [12.38, 2.43, -3.48], [12.38, 2.43, 3.48], [7.55, 3.16, 3.48])
  m.box(9.63, 0.028, -3.01, 4.27, 2.324, 0.138, plank(0x655346))
  m.detail(1, () => {
    for (const x of [8.47, 9.79, 11.115]) for (const y of [0.064, 0.74]) crate(m, x, y, 0.43, false)
  })
}

export function shelter(m: Builder) {
  m.box(0, -0.49, -1.85, 7.25, 3.24, 0.175, plank(0x665344))
  for (const x of [-3.53, 0, 3.53]) {
    m.box(x, -0.56, 1.73, 0.178, 3.33, 0.19, timber)
    if (x) m.box(x, -0.46, 0, 0.15, 3.24, 3.72, post(0x705543))
    for (const d of [-1, 1])
      if (Math.abs(x + d * 0.8) < 3.64)
        m.beam([x, 1.95, 1.73], [x + d * 0.8, 2.658, 1.73], 0.16, cill, 0.119)
  }
  m.box(0, 2.567, 1.73, 7.24, 0.219, 0.15, cill)
  roof(m, 7.25, 3.72, 2.74, 0.82, false, plank(0x593f34))
  m.detail(1, () => {
    for (const y of [0.19, 0.76, 1.33]) m.box(1.812, y, 1.82, 3.54, 0.15, 0.057, oakRail)
    m.box(-1.763, -0.19, -0.651, 3.13, 0.91, 1.395, plank(0xa4864a))
    for (const x of [-2.7, -0.852]) m.box(x, -0.2, 0.056, 0.055, 0.94, 0.045, 0x66523b)
  })
}
const oakRail = plank(0x896447)

// A single, unhitched two-axle farm trailer at Dammhausweg. Axle along Z,
// drawbar towards +X. Nested rings give the wheels recessed steel centres.
export function trailer(m: Builder) {
  const green = 0x3e624d,
    trim = 0x2d443a,
    oxide = 0x8e3724
  m.box(0, 0.728, 0, 4.52, 0.184, 2.13, 0x443d33)
  for (const a of [-1, 1]) {
    const x = a * 1.438
    m.box(x, 0.353, 0, 0.138, 0.145, 1.98, oxide)
    m.box(0, 0.533, 0.66 * a, 4.43, 0.228, 0.115, oxide)
    for (const d of [-1, 1]) {
      const z = d * 0.904
      for (let j = 0; j < 14; j++) {
        const point = (k: number, r: number, side: number): [number, number, number] => {
          const angle = (k * 2 * Math.PI) / 14
          return [x + r * Math.cos(angle), 0.371 + r * Math.sin(angle), z + d * side]
        }
        m.face(
          0x282625,
          point(j, 0.408, -0.14),
          point(j + 1, 0.408, -0.14),
          point(j + 1, 0.408, 0.14),
          point(j, 0.408, 0.14),
        )
        m.face(
          0x242320,
          point(j, 0.408, 0.14),
          point(j + 1, 0.408, 0.14),
          point(j + 1, 0.319, 0.189),
          point(j, 0.319, 0.189),
        )
        m.face(
          0x373330,
          point(j, 0.319, 0.189),
          point(j + 1, 0.319, 0.189),
          point(j + 1, 0.211, 0.174),
          point(j, 0.211, 0.174),
        )
        m.face(
          0xc8bc98,
          point(j, 0.211, 0.174),
          point(j + 1, 0.211, 0.174),
          point(j + 1, 0.137, 0.134),
          point(j, 0.137, 0.134),
        )
        m.face(oxide, point(j, 0.137, 0.134), point(j + 1, 0.137, 0.134), point(j, 0, 0.18))
        m.detail(2, () =>
          m.beam(point(j, 0.406, -0.141), point(j + 0.25, 0.406, 0.151), 0.038, 0x1d201e, 0.073),
        )
      }
      m.box(x, 0.78, z, 0.134, 0.125, 0.36, oxide)
    }
    m.box(0, 0.918, 1.009 * a, 4.48, 1.167, 0.073, green)
    m.box(a * 2.193, 0.918, 0, 0.081, 1.167, 1.97, green)
    m.box(0, 2.084, 1.009 * a, 4.544, 0.073, 0.127, trim)
    m.box(a * 2.194, 2.084, 0, 0.109, 0.073, 2.132, trim)
    m.box(-2.282, 0.773, 0.805 * a, 0.071, 0.129, 0.345, 0x272c2a)
    m.box(-2.329, 0.788, 0.805 * a, 0.032, 0.093, 0.259, 0xb22c1c)
    m.detail(1, () => {
      for (let i = 0; i < 5; i++) {
        const y = 0.96 + i * 0.229
        m.box(0, y, 1.058 * a, 4.45, 0.034, 0.028, trim)
        m.box(a * 2.246, y, 0, 0.038, 0.03, 2.058, trim)
      }
      for (const u of [-2.174, -0.75, 0.75, 2.174]) {
        m.box(u, 0.846, 1.076 * a, 0.081, 1.297, 0.055, trim)
        m.box(u, 0.867, 1.108 * a, 0.137, 0.113, 0.052, 0x8b8880)
      }
      m.box(a * 2.268, 0.923, 0, 0.057, 1.156, 0.09, trim)
    })
    m.beam([2.07, 0.42, 0.479 * a], [3.58, 0.143, 0], 0.097, oxide)
  }
  m.box(3.43, -0.14, 0, 0.08, 0.32, 0.08, iron)
  m.box(0, 0.805, 0, 4.48, 0.13, 2.119, oxide)
  m.box(0, 0.936, 0, 4.29, 0.04, 1.916, 0x382f25)
}

export function straw(m: Builder) {
  // Irregular rolls along X, with a tucked spiral end and two dark ties.
  const roll = (x: number, y: number, z: number, r: number) => {
    const rim = (i: number, u: number, f = 1): [number, number, number] => {
      const a = (i * Math.PI) / 7
      const w = f * r * (1 + 0.018 * Math.sin(i * 3.59))
      return [x + u, y + w * Math.sin(a), z + w * Math.cos(a)]
    }
    for (let i = 0; i < 14; i++) {
      m.face(
        plank(i % 3 === 0 ? 0xc29d53 : 0xb99144),
        rim(i, -0.61),
        rim(i + 1, -0.61),
        rim(i + 1, 0.61),
        rim(i, 0.61),
      )
      for (const d of [-1, 1]) {
        m.face(plank(0xbb9550), rim(i, d * 0.61), rim(i + 1, d * 0.61), rim(0, d * 0.63, 0))
        m.detail(1, () => {
          m.face(
            0x876b39,
            rim(i, d * 0.327, 1.01),
            rim(i + 1, d * 0.327, 1.01),
            rim(i + 1, d * 0.371, 1.01),
            rim(i, d * 0.371, 1.01),
          )
          for (const k of [0.31, 0.59, 0.78]) {
            m.face(
              0x95703b,
              rim(i, d * 0.634, k),
              rim(i + 1, d * 0.634, k),
              rim(i + 1, d * 0.634, k + 0.028),
              rim(i, d * 0.634, k + 0.028),
            )
          }
        })
      }
    }
  }
  roll(0, 0.575, -0.66, 0.645)
  roll(0.071, 0.578, 0.66, 0.653)
  roll(-0.067, 1.685, 0, 0.642)
  roll(1.38, 0.544, 0.36, 0.606)
}
