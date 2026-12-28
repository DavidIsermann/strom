import { Color, MathUtils, Vector3 } from 'three'
import { offset, seeded } from '../world/path'
import type { Circuit } from '../world/course'
import { Batch, type Ground } from './batch'
import { Kind } from './material'
import { Horse, type Joint, tail } from './grazing'

type Ring = [
  x: number,
  y: number,
  z: number,
  radius: number,
  halfWidth?: number,
  colour?: Color,
  stripe?: Color,
]
const tau = 2 * Math.PI
const straw = new Color(0xcfa765),
  cut = new Color(0xc0995a)
const hoof = new Color(0x392c24),
  mane = new Color(0x2a211e),
  nose = new Color(0x43332a)
const eye = new Color(0x15120e),
  blaze = new Color(0xdacfb5)
const shade = new Color(0x483a22)
const trampled = new Color(0x56522e)

class Model {
  private dx: number
  private dz: number
  constructor(
    private batch: Batch,
    private x: number,
    private y: number,
    private z: number,
    yaw: number,
    private scale: number,
  ) {
    this.dx = Math.cos(yaw)
    this.dz = Math.sin(yaw)
  }
  height(ground: Ground, x: number, z: number) {
    const y = ground(
      this.x + this.scale * (x * this.dx - z * this.dz),
      this.z + this.scale * (x * this.dz + z * this.dx),
    )
    return (y - this.y) / this.scale
  }
  vertex(
    x: number,
    y: number,
    z: number,
    normal: Vector3,
    tint: Color,
    light: number,
    u: number,
    v: number,
    kind: Kind,
  ) {
    return this.batch.vertex(
      this.x + this.scale * (x * this.dx - z * this.dz),
      this.y + this.scale * y,
      this.z + this.scale * (x * this.dz + z * this.dx),
      tint,
      light,
      u,
      v,
      kind,
      normal.x * this.dx - normal.z * this.dz,
      normal.y,
      normal.x * this.dz + normal.z * this.dx,
    )
  }

  // Loft elliptical sections along a curved centre line. The gradient of
  // the radius turns the normals around haunches, shoulders and fetlocks.
  loft(tint: Color, n: number, rings: Ring[], joints?: Joint | (Joint | undefined)[]) {
    let last = 0
    const normal = new Vector3(),
      barrel = new Vector3()
    for (let i = 0; i < rings.length; i++) {
      const [x, y, z, r, w = r, colour = tint, stripe = colour] = rings[i]
      const joint = Array.isArray(joints) ? joints[i] : joints
      const a = rings[Math.max(0, i - 1)],
        b = rings[Math.min(rings.length - 1, i + 1)]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const dx = (b[0] - a[0]) / len,
        dy = (b[1] - a[1]) / len,
        slope = (a[3] - b[3]) / len
      let first = 0
      for (let j = 0; j < (r ? n : 1); j++) {
        const c = Math.cos((tau * j) / n),
          s = Math.sin((tau * j) / n)
        if (r) normal.set(-dy * c + slope * dx, dx * c + slope * dy, (s * r) / w).normalize()
        else normal.set(dx, dy, 0).multiplyScalar(Math.sign(slope))
        const px = x - dy * r * c,
          py = y + dx * r * c,
          pz = z + w * s
        // Blend towards a common barrel normal where the shoulder, upper
        // legs and neck overlap. Use the same coat coordinates on both sides.
        if (tint !== mane && py > 0.8 && py < 1.65 && px < 0.97) {
          const weight =
            MathUtils.smoothstep(py, 0.8, 1.07) *
            (1 - MathUtils.smoothstep(py, 1.37, 1.65)) *
            (1 - MathUtils.smoothstep(px, 0.68, 0.97))
          barrel.set(px - MathUtils.clamp(px, -0.62, 0.5), py - 1.17, pz * 1.32).normalize()
          normal.lerp(barrel, 0.86 * weight).normalize()
        }
        const br = 0.87 + 0.17 * normal.y + 0.07 * Math.sin(5 * px + 3 * py)
        const k = this.vertex(
          px,
          py,
          pz,
          normal,
          j ? colour : stripe,
          br,
          px + pz * 0.32,
          py - pz * 0.39,
          Kind.Coat,
        )
        joint?.bind(k, px, py, pz, normal)
        if (!j) first = k
      }
      if (i)
        for (let j = 0; j < n; j++) {
          const next = (j + 1) % n
          if (!r) this.batch.face(last + j, first, last + next)
          else if (!a[3]) this.batch.face(last, first + j, first + next)
          else this.batch.face(last + j, first + j, first + next, last + next)
        }
      last = first
    }
  }

  bale(rand: () => number) {
    const n = 20
    const br = 0.82 + rand() * 0.28
    const axis = new Vector3()
    const sides = [
      [-0.62, 0.57, -0.8],
      [-0.565, 0.646, -0.19],
      [0, 0.66, 0],
      [0.565, 0.644, 0.19],
      [0.62, 0.57, 0.8],
    ]
    let prev = 0
    for (const [x, r, lean] of sides) {
      let row = 0
      for (let i = 0; i <= n; i++) {
        const a = (tau * i) / n,
          c = Math.cos(a),
          s = Math.sin(a)
        const radius = r + 0.011 * Math.sin(7 * a + x)
        const k = this.vertex(
          x,
          0.675 + Math.max(-0.607, radius * c),
          radius * s,
          axis.set(lean, c, s),
          straw,
          br * (0.91 + 0.2 * c),
          x,
          a * 0.65,
          Kind.Straw,
        )
        if (!i) row = k
        else if (x > -0.62) this.batch.face(prev + i - 1, prev + i, k, k - 1)
      }
      prev = row
    }
    for (const side of [-1, 1]) {
      const normal = axis.set(side, 0, 0)
      const mid = this.vertex(0.615 * side, 0.675, 0, normal, cut, br * 0.7, 0, 0, Kind.Spiral)
      let last = 0
      for (const r of [0.22, 0.43, 0.57]) {
        let row = 0
        for (let i = 0; i <= n; i++) {
          const a = (tau * i) / n,
            c = Math.cos(a),
            s = Math.sin(a)
          const k = this.vertex(
            side * (r === 0.57 ? 0.62 : 0.632),
            0.675 + r * c,
            r * s,
            normal,
            cut,
            br * (0.98 + 0.15 * c),
            r * c,
            r * s,
            Kind.Spiral,
          )
          if (!i) row = k
          else if (last) this.batch.face(last + i - 1, last + i, k, k - 1)
          else this.batch.face(mid, k - 1, k)
        }
        last = row
      }
    }
  }
}

function legs(body: Model, rig: Horse, ground: Ground, coat: Color, socks: boolean) {
  const { grazing } = rig
  // One continuous surface per leg. Only the lower joints follow the
  // individual ground samples at build time. The legs have no moving bones.
  for (const side of [-1, 1]) {
    for (const hind of [false, true]) {
      const z = side * 0.16,
        reach = side * (grazing ? 0.153 : 0.062)
      const foot = (hind ? -0.71 : 0.576) + reach
      const knee = (hind ? -0.792 : 0.523) + reach * 0.55
      const h = body.height(ground, foot, z)
      const sock = socks && side === 1 ? blaze : mane
      const upper: Ring[] = hind
        ? [
            [-0.69, 1.44, z * 0.79, 0.078],
            [-0.682, 1.33, z * 0.92, 0.195, 0.132],
            [-0.68, 1.22, z, 0.24, 0.153],
            [-0.598, 1.02, z, 0.23, 0.157],
            [-0.589, 0.854, z, 0.158, 0.146],
            [-0.7, 0.69, z, 0.123, 0.093],
          ]
        : [
            [0.522, 1.415, z * 0.78, 0.081],
            [0.565, 1.183, z, 0.208, 0.16],
            [0.58, 0.966, z, 0.145, 0.116],
            [0.493, 0.822, z, 0.115, 0.096],
            [0.516, 0.672, z, 0.084],
          ]
      body.loft(coat, 9, [
        ...upper,
        [knee, 0.568 + h * 0.4, z, 0.071],
        [knee, 0.509 + h * 0.4, z, 0.065, 0.061, mane],
        [(knee + foot - 0.045) * 0.5, 0.393 + h * 0.6, z, 0.045, 0.043, mane],
        [foot - 0.045, 0.25 + h, z, 0.044, 0.043, mane],
        [foot - 0.052, 0.217 + h, z, 0.058, 0.053, mane],
        [foot - 0.047, 0.197 + h, z, 0.054, 0.051, sock],
        [foot - 0.018, 0.138 + h, z, 0.052, 0.048, sock],
        [foot - 0.01, 0.118 + h, z, 0.061, 0.059, hoof],
        [foot + 0.016, 0.025 + h, z, 0.085, 0.073, hoof],
        [foot + 0.016, -0.035 + h, z, 0.085, 0.073, hoof],
        [foot + 0.016, -0.04 + h, z, 0, 0, hoof],
      ])
    }
  }
}

function horse(body: Model, rig: Horse, coat: Color, socks: boolean) {
  const { grazing } = rig
  body.loft(
    coat,
    14,
    [
      [-0.97, 1.22, 0, 0.03],
      [-0.9, 1.24, 0, 0.225, 0.21],
      [-0.74, 1.24, 0, 0.32, 0.294],
      [-0.56, 1.205, 0, 0.354, 0.322],
      [-0.28, 1.166, 0, 0.36, 0.328],
      [0.04, 1.123, 0, 0.4, 0.366],
      [0.34, 1.136, 0, 0.425, 0.343],
      [0.55, 1.156, 0, 0.434, 0.3],
      [0.71, 1.16, 0, 0.334, 0.23],
      [0.838, 1.147, 0, 0.165, 0.135],
      [0.87, 1.16, 0, 0],
    ],
    [undefined, undefined, undefined, undefined, rig.ribs, rig.ribs, rig.ribs],
  )
  body.loft(mane, 9, tail, rig.hair)
  const x = rig.pollX,
    y = rig.pollY
  const neck = [undefined, rig.shoulder, rig.neck, rig.neck, rig.neck, rig.neck]
  body.loft(
    coat,
    12,
    grazing
      ? [
          [0.48, 1.279, 0, 0.29, 0.238],
          [0.7, 1.196, 0, 0.309, 0.221],
          [0.887, 1.08, 0, 0.259, 0.186],
          [1.052, 0.898, 0, 0.206, 0.167],
          [1.229, 0.731, 0, 0.144, 0.123],
          [x, y, 0, 0.113],
        ]
      : [
          [0.428, 1.254, 0, 0.274, 0.216],
          [0.651, 1.423, 0, 0.292, 0.218],
          [0.76, 1.626, 0, 0.232, 0.182],
          [0.866, 1.814, 0, 0.166, 0.143],
          [x, y, 0, 0.128],
        ],
    neck,
  )
  body.loft(
    mane,
    8,
    grazing
      ? [
          [0.4, 1.529, 0, 0.02],
          [0.64, 1.54, -0.055, 0.066],
          [0.95, 1.352, -0.066, 0.084],
          [1.195, 1.071, -0.06, 0.073],
          [1.38, 0.796, 0, 0.038],
          [1.397, 0.681, 0, 0.009],
        ]
      : [
          [0.384, 1.558, 0, 0.02],
          [0.551, 1.702, -0.048, 0.079],
          [0.734, 1.958, -0.052, 0.078],
          [0.909, 2.067, -0.019, 0.051],
          [1.011, 2.046, 0, 0.024],
          [1.063, 2.016, 0, 0],
        ],
    neck,
  )
  const snout = grazing ? 0.131 : 0.391,
    drop = grazing ? 0.496 : 0.37
  // Keep the blaze flush with the forehead and bridge of the nose.
  const stripe = socks ? blaze : coat
  body.loft(
    coat,
    14,
    [
      [x - 0.041, y + 0.083, 0, 0.04],
      [x, y, 0, 0.144, 0.121],
      [x + snout * 0.23, y - drop * 0.28, 0, 0.18, 0.144, coat, stripe],
      [x + snout * 0.53, y - drop * 0.61, 0, 0.123, 0.106, coat, stripe],
      [x + snout * 0.79, y - drop * 0.82, 0, 0.097, 0.088, coat, stripe],
      [x + snout * 0.9, y - drop * 0.9, 0, 0.098, 0.091, nose],
      [x + snout, y - drop, 0, 0.103, 0.096, nose],
      [x + snout * 1.11, y - drop * 1.1, 0, 0.067, 0.077, nose],
      [x + snout * 1.15, y - drop * 1.15, 0, 0, 0, nose],
    ],
    rig.head,
  )
  for (const side of [-1, 1]) {
    const z = side * 0.07
    body.loft(
      coat,
      7,
      [
        [x - 0.04, y + 0.042, z, 0.041],
        [x - 0.025, y + 0.13, z * 1.37, 0.041, 0.028],
        [x + 0.009, y + 0.22, z * 1.52, 0.002],
      ],
      rig.ears[side < 0 ? 0 : 1],
    )
    const ex = x + snout * 0.23 + drop * 0.134,
      ey = y - drop * 0.28 + snout * 0.134
    body.loft(
      eye,
      8,
      [
        [ex - 0.032, ey + 0.002, side * 0.124, 0],
        [ex - 0.009, ey + 0.001, side * 0.131, 0.017, 0.01],
        [ex + 0.01, ey - 0.002, side * 0.125, 0.017, 0.01],
        [ex + 0.029, ey - 0.004, side * 0.114, 0],
      ],
      rig.head,
    )
    const nx = x + snout * 0.976 + drop * 0.114,
      ny = y - drop * 0.976 + snout * 0.114
    body.loft(
      eye,
      6,
      [
        [nx - 0.022, ny + 0.01, side * 0.073, 0],
        [nx, ny, side * 0.073, 0.014, 0.007],
        [nx + 0.015, ny - 0.016, side * 0.068, 0],
      ],
      rig.head,
    )
  }
}

// Soft, ground-following contact under the barrel / bale, independent of
// the moving shadow map. Lower the rim under the support surface.
function contact(
  batch: Batch,
  ground: Ground,
  x: number,
  z: number,
  dx: number,
  dz: number,
  width: number,
  level: number,
  pasture = false,
) {
  const tint = pasture ? trampled : shade
  const k = batch.vertex(
    x,
    ground(x, z) + level,
    z,
    tint,
    0.83,
    x,
    z,
    pasture ? Kind.Meadow + 0.69 : Kind.Soil,
  )
  for (let i = 0; i <= 12; i++) {
    const a = (tau * i) / 12
    const px = x + Math.cos(a) * dx - Math.sin(a) * width * dz
    const pz = z + Math.cos(a) * dz + Math.sin(a) * width * dx
    const n = batch.vertex(
      px,
      ground(px, pz) + level - 0.042,
      pz,
      tint,
      1.75,
      px,
      pz,
      pasture ? Kind.Meadow : Kind.Soil,
    )
    if (i) batch.face(k, n, n - 1)
  }
}

export function farm(course: Circuit, ground: Ground, solid: Batch, soil: Batch) {
  const rand = seeded(28181)
  for (const [s, right] of [
    [19865, 11],
    [19896, 31],
    [19909, 60],
    [19919, 14],
    [19950, 42],
    [19983, 31],
    [20004, 14],
    [20038, -34],
    [20065, -66],
    [20088, -48],
    [20112, -78],
    [22760, -48],
    [22810, -34],
    [22841, -48],
    [22870, -34],
    [22884, -78],
  ]) {
    const { x, z } = offset(course.at(s), right)
    const yaw = rand() * 0.55 + (s > 22000 ? 0.4 : -0.33)
    const m = new Model(solid, x, ground(x, z) + 0.02, z, yaw, 0.91 + rand() * 0.22)
    m.bale(rand)
    contact(soil, ground, x, z, Math.cos(yaw) * 1.21, Math.sin(yaw) * 1.21, 0.69, 0.147)
  }
  // Existing wooden rail and field shelter, then the paddocks of Rheinheimer Hof.
  const herd = [
    [20228, -12, -0.98, 0x85482a, 1, 0.97],
    [20243, -15, 1.87, 0x795442, 0, 1.04],
    [20257, -10.9, 0.54, 0xb47c48, 1, 0.92],
    [22210, -31, 2.23, 0x6a3922, 1, 1],
    [22228, -37, -0.91, 0x543227, 0, 1.04],
    [22284, -28, 1.19, 0xa67652, 1, 0.91],
  ].map(([s, d, yaw, tint, pose, size], id) => {
    const p = course.at(s),
      { x, z } = offset(p, d)
    const angle = Math.atan2(p.dz, p.dx) + yaw
    const y = ground(x, z)
    const m = new Model(solid, x, y, z, angle, size)
    const rig = new Horse(x, y, z, angle, size, !!pose, id, m.height(ground, 1.51, 0))
    const coat = new Color(tint),
      socks = s === 20243 || s === 22284
    legs(m, rig, ground, coat, socks)
    // At the first rail there is a second, slightly raised meadow surface.
    contact(
      soil,
      ground,
      x,
      z,
      Math.cos(angle) * 1.4,
      Math.sin(angle) * 1.4,
      0.51,
      s < 21000 ? 0.092 : 0.042,
      true,
    )
    return { m, rig, coat, socks }
  })
  // Keep the moving parts together for a single small upload per attribute.
  return herd.map(({ m, rig, coat, socks }) => {
    horse(m, rig, coat, socks)
    return rig
  })
}
