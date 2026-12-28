import { brick, iron, stone, type Builder, type P } from '../kaiserswerth/fabric'
import { gate } from '../landwege/furniture'
import type { Places } from './places'

const zinc = 0x9ca5a5,
  steel = 0x596568,
  trim = 0x465854,
  green = 0x526450

// Lohauser Deich 100. Open steelwork over the old cylindrical head,
// with the narrower travelling beam projecting beyond the roof.
function head(m: Builder) {
  m.round(0, 0, -0.55, 0.47, 4.14, 4.14, 0x928e81, 24)
  m.round(0, 0, 0.47, 0.69, 4.14, 4.08, 0xb6b5aa, 24)
  m.round(0, 0, 0.69, 0.74, 3.8, 3.8, steel, 24)
  for (const x of [-1.94, 1.94]) {
    for (const z of [-6.65, -2.62, 2.62, 6.65]) {
      m.box(x, -0.45, z, 0.65, 1.21, 0.65, 0xaaa799)
      m.box(x, 0.72, z, 0.205, 5.04, 0.205, steel)
      m.detail(1, () => {
        m.box(x, 0.74, z, 0.36, 0.078, 0.36, zinc)
        m.box(x, 5.38, z, 0.36, 0.076, 0.36, iron)
      })
    }
    m.box(x, 5.42, 0, 0.18, 0.42, 17.4, steel)
    m.box(x, 5.82, 0, 0.31, 0.06, 17.5, zinc)
    for (const z of [-6.65, 2.62]) {
      m.beam([x, 0.85, z], [x, 5.48, z + 4.03], 0.092, zinc)
      m.detail(1, () => m.beam([x, 5.48, z], [x, 0.85, z + 4.03], 0.071, zinc))
    }
  }
  m.box(0, 5.3, -4.5, 4.32, 0.2, 0.3, 0xba7b35)
  m.box(0, 5.9, -4.8, 5.13, 0.19, 5.41, 0xbac0c1)
  for (const z of [-7.3, -2.3, 1.6, 6.65]) m.box(0, 5.59, z, 3.88, 0.18, 0.16, zinc)
  m.detail(1, () => {
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * i) / 8
      m.at(0, 0, 0, angle, () => {
        m.box(0, 0.68, 3.88, 0.054, 1.1, 0.054, zinc)
        for (const y of [1.23, 1.76]) m.beam([0, y, 3.88], [1.485, y, 3.585], 0.042, steel)
      })
    }
    for (let i = -7; i <= 7; i++) m.box(i * 0.33, 6.08, -4.8, 0.046, 0.048, 5.37, 0x899293)
    for (const z of [-0.25, 0.25]) m.box(-2.01, 0.71, z, 0.057, 4.79, 0.047, zinc)
    for (let i = 0; i < 15; i++) m.box(-2.05, 0.93 + i * 0.29, 0, 0.048, 0.045, 0.58, zinc)
  })
}

function shed(m: Builder, width: number, depth: number, h: number) {
  m.box(0, -0.59, 0, width, 0.89, depth, 0x8e8a7f)
  m.box(0, 0.27, 0, width, h - 0.27, depth, brick(0x9d6753))
  m.box(0, h - 0.27, 0, width + 0.36, 0.26, depth + 0.44, trim)
  m.box(0, h - 0.03, 0, width + 0.54, 0.106, depth + 0.62, 0xbbc0be)
  m.at(-width / 2, 0, 0, Math.PI / 2, () => {
    m.box(-0.65, 0.16, 0.026, 2.57, 2.35, 0.076, 0x344442)
    for (const x of [-1.24, -0.05]) m.box(x, 0.23, 0.09, 1.17, 2.21, 0.08, 0x758080)
    m.detail(1, () => {
      m.box(-0.65, 0.05, 0.32, 2.8, 0.14, 0.67, 0xb8b4a9)
      m.box(-0.52, 1.13, 0.16, 0.19, 0.05, 0.06, iron)
      for (let j = 0; j < 7; j++) m.panel(1.63, 1.35 + 0.091 * j, 0.03, 0.87, 0.059, steel)
    })
  })
  for (const side of [1, -1])
    m.at(0, 0, side * (depth / 2 + 0.033), side > 0 ? 0 : Math.PI, () => {
      const n = Math.floor(width / 2.5)
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * 2.34
        m.box(x, h - 1.42, 0, 1.72, 0.87, 0.088, 0xd1d2c8)
        m.panel(x, h - 1.35, 0.05, 1.57, 0.73, 0x445556)
        m.detail(1, () => {
          for (const u of [-0.39, 0, 0.39]) m.box(x + u, h - 1.35, 0.06, 0.035, 0.73, 0.027, zinc)
          m.box(x, h - 1.5, 0.03, 1.86, 0.08, 0.23, 0xa9a498)
        })
      }
    })
  m.detail(1, () => {
    for (const x of [-1, 1])
      m.round(x * (width / 2 - 0.16), depth / 2 + 0.098, -0.34, h, 0.072, 0.072, zinc, 6)
    for (let i = 0.25; i < depth; i += 0.37)
      m.box(0, h + 0.075, i - depth / 2, width + 0.42, 0.043, 0.049, 0x929e9d)
    m.round(width * 0.29, -1.45, h, h + 0.38, 0.31, 0.31, steel, 8)
    m.round(width * 0.29, -1.45, h + 0.38, h + 0.52, 0.42, 0.42, zinc, 8)
  })
}

// DOP & OSM 941890149. Two short returns frame the vehicle entrances.
// Follow the sampled grade along the fence, independently of the foundations.
const boundary = [
  [-4106, -4451.4],
  [-4055, -4452],
  [-4047.5, -4454.5],
  [-4044.7, -4459.4],
  [-4045.8, -4469.9],
  [-4053, -4482.7],
  [-4068.2, -4493.5],
  [-4091.2, -4494.3],
  [-4094.4, -4491.5],
  [-4104.1, -4484.7],
  [-4100.9, -4478.8],
  [-4105.4, -4476],
  [-4106.5, -4459.1],
  [-4109, -4456.4],
  [-4106, -4451.4],
]
export function dueker(site: Places) {
  const m = site.builder(32046)
  const { ground } = site
  // Narrow paved strips join both gates and the two operating buildings.
  // Leave the grass in the north-west corner, as seen on the orthophoto.
  m.detail(1, () => {
    const point = (x: number, z: number): P => [x, ground(x, z) + 0.049, z]
    for (const [x0, z0, x1, z1] of [
      [-4103.5, -4474.3, -4097, -4455.1],
      [-4097, -4459.9, -4060, -4455.1],
      [-4097, -4472.7, -4083, -4459.9],
      [-4083, -4486.2, -4066, -4469.7],
      [-4083, -4469.7, -4066, -4459.9],
    ]) {
      for (let x = x0; x < x1; x += 2)
        for (let z = z0; z < z1; z += 2) {
          const u = Math.min(x + 2, x1),
            v = Math.min(z + 2, z1)
          m.face(stone(0x9d937d), point(x, z), point(u, z), point(u, v), point(x, v))
        }
    }
    for (const [x, z, yaw] of [
      [-4057.51, -4469.04, 0.71],
      [-4056.22, -4462.88, 0.12],
    ]) {
      m.at(x, ground(x, z), z, yaw, () => {
        m.box(0, -0.27, 0, 3.54, 0.56, 4.27, 0xafaa98)
        m.box(0, 0.29, 0, 3.24, 0.1, 3.98, steel)
        for (let i = -5; i <= 5; i++) m.box(i * 0.29, 0.39, 0, 0.044, 0.024, 3.98, zinc)
      })
    }
    // Electrical cabinet by the service gate.
    const x = -4104.12,
      z = -4466.98
    m.at(x, ground(x, z), z, -Math.PI / 2, () => {
      m.box(0, -0.25, 0, 1.58, 0.69, 0.97, 0x928e81)
      m.box(0, 0.44, 0, 1.48, 1.26, 0.84, 0xc0c0af)
      m.box(0, 1.7, 0, 1.61, 0.083, 0.92, 0x87908a)
      m.box(0, 0.44, -0.425, 0.023, 1.25, 0.04, steel)
      m.box(0.12, 1.09, -0.45, 0.042, 0.18, 0.07, iron)
    })
  })
  for (const [x, z, yaw, build] of [
    [-4091.65, -4464, 0.026, head],
    [-4074.4, -4464, 0.018, (m: Builder) => shed(m, 11.5, 6.64, 4.42)],
    [-4084.35, -4488.88, 0.022, (m: Builder) => shed(m, 6.14, 7.88, 3.04)],
  ] as const)
    m.at(x, ground(x, z), z, yaw, () => build(m))

  for (let i = 1; i < boundary.length; i++) {
    const [x, z] = boundary[i - 1],
      [u, v] = boundary[i]
    const len = Math.hypot(u - x, v - z)
    const n = Math.ceil(len / 2.58),
      angle = Math.atan2(v - z, u - x)
    if (i === 14 || i === 11) {
      const base = ground(x, z)
      m.at(x, base, z, angle, () => gate(m, len, ground(u, v) - base, false))
      continue
    }
    let y = ground(x, z)
    for (let j = 0; j < n; j++) {
      const px = x + ((u - x) * j) / n,
        pz = z + ((v - z) * j) / n,
        w = len / n
      const next = ground(x + ((u - x) * (j + 1)) / n, z + ((v - z) * (j + 1)) / n)
      m.at(px, y, pz, angle, () => {
        const dy = next - y
        m.box(0, -0.22, 0, 0.076, 2.05, 0.076, green)
        for (const h of [0.22, 1.69])
          m.face(green, [0, h, 0], [w, h + dy, 0], [w, h + dy + 0.042, 0], [0, h + 0.042, 0])
        m.detail(1, () => {
          for (let k = 1; k < 11; k++) {
            const l = (k * w) / 11,
              b = (k * dy) / 11
            m.face(
              trim,
              [l, b + 0.12, 0],
              [l + 0.014, b + 0.12, 0],
              [l + 0.014, b + 1.77, 0],
              [l, b + 1.77, 0],
            )
          }
          m.beam([0, 0.95, 0], [w, 0.95 + dy, 0], 0.021, green)
        })
      })
      y = next
    }
  }
}
