import { type Batch, type Frame } from './batch'
import type { XYZ } from '../world/path'

const iron = 0x414849
const metal = 0x8e9695
const rubber = 0x25282b

export function lantern(g: Batch, f: Frame, lamps: XYZ[], high: boolean) {
  const h = high ? 8.18 : 3.98
  g.level = 0
  g.beam(f.at(0, -0.52, 0), f.at(0, h, 0), high ? 0.119 : 0.085, high ? metal : iron, 0.054, 6)
  g.level = 1
  g.beam(f.at(0, -0.21, 0), f.at(0, 0.63, 0), 0.167, iron, 0.123, 6)
  if (high) {
    g.beam(f.at(0, h - 0.1, 0), f.at(0, h + 0.14, 1.5), 0.075, metal, 0.062)
    g.ledge(f, -0.21, 0.21, h, 0.18, 1.33, 2.22, iron, true)
    g.flat(f, -0.176, 0.176, h - 0.01, 1.48, 2.16, 0xe0d5bd, 4)
    lamps.push(f.at(0, h - 0.025, 1.82))
  } else {
    // Flared mantled lantern with a shallow domed reflector and cap.
    g.beam(f.at(0, h - 0.21, 0), f.at(0, h + 0.16, 0), 0.088, 0xdedbc8, 0.257, 8)
    g.beam(f.at(0, h + 0.16, 0), f.at(0, h + 0.29, 0), 0.337, iron, 0.169, 8)
    g.beam(f.at(0, h + 0.29, 0), f.at(0, h + 0.41, 0), 0.168, iron, 0.012, 8)
    lamps.push(f.at(0, h + 0.005, 0))
  }
}

export function parked(g: Batch, f: Frame, paint: number, estate: boolean) {
  const top = estate ? 1.54 : 1.425
  const rear = estate ? -2.25 : -1.94
  const back = estate ? -1.8 : -1.12
  const sections = [
    [rear, 0.78, 0.85],
    [rear + 0.32, 0.94, 1.012],
    [-1.15, 0.948, 1.0],
    [1, 0.93, 0.87],
    [1.84, 0.89, 0.806],
    [2.12, 0.8, 0.66],
  ]
  g.level = 1
  g.flat(f, rear, 2.09, 0.027, -0.96, 0.96, 0x353639)
  for (const s of [-1, 1]) {
    for (let i = 1; i < sections.length; i++) {
      const [x, w, h] = sections[i - 1],
        [u, v, y] = sections[i]
      g.quad(
        f.at(x, 0.185, (w - 0.1) * s),
        f.at(u, 0.185, (v - 0.1) * s),
        f.at(u, y - 0.109, v * s),
        f.at(x, h - 0.109, w * s),
        paint,
      )
      g.quad(
        f.at(x, h - 0.109, w * s),
        f.at(u, y - 0.109, v * s),
        f.at(u, y, (v - 0.12) * s),
        f.at(x, h, (w - 0.12) * s),
        paint,
      )
    }
    g.quad(
      f.at(rear + 0.31, 1.012, 0.81 * s),
      f.at(1.05, 0.87, 0.806 * s),
      f.at(0.37, top, 0.64 * s),
      f.at(back, top, 0.64 * s),
      0x385263,
    )
    for (const [x, y, a] of [
      [rear + 0.3, 1.03, back],
      [-0.44, 0.95, -0.47],
      [1.06, 0.88, 0.38],
    ])
      g.beam(f.at(x, y, 0.815 * s), f.at(a, top, 0.648 * s), 0.052, x < 0 ? iron : paint)
  }
  g.flat(f, back, 0.39, top, -0.65, 0.65, paint)
  g.quad(
    f.at(0.38, top, -0.65),
    f.at(0.38, top, 0.65),
    f.at(1.056, 0.87, 0.808),
    f.at(1.056, 0.87, -0.808),
    0x486074,
  )
  g.quad(
    f.at(back, top, 0.65),
    f.at(back, top, -0.65),
    f.at(rear + 0.3, 1.012, -0.816),
    f.at(rear + 0.3, 1.012, 0.816),
    0x293d4b,
  )
  for (const [i, j] of [
    [0, 1],
    [3, 4],
    [4, 5],
  ]) {
    const [x, w, h] = sections[i],
      [u, v, y] = sections[j]
    g.quad(f.at(x, h, w - 0.12), f.at(u, y, v - 0.12), f.at(u, y, 0.12 - v), f.at(x, h, 0.12 - w), paint)
  }
  for (const [x, w, h] of [sections[0], sections.at(-1)!]) {
    const face = f.move(x, 0, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2)
    g.face(face, -w + 0.07, w - 0.07, 0.182, h, 0, paint)
    g.face(face, -0.5, 0.5, 0.28, 0.46, 0.02, iron)
    g.face(face, -0.244, 0.244, 0.326, 0.44, 0.03, 0xdddfd8)
    for (const s of [-1, 1])
      g.face(
        face,
        0.52 * s - 0.153,
        0.52 * s + 0.153,
        h - 0.183,
        h - 0.074,
        0.026,
        x < 0 ? 0xa7251e : 0xd9d8c6,
      )
  }
  for (const x of [rear + 0.77, 1.31]) {
    g.beam(f.at(x, 0.327, -0.965), f.at(x, 0.327, 0.965), 0.33, rubber, 0.33, 9)
    for (const s of [-1, 1]) {
      const wheel = f.move(x, 0.327, s * 0.97)
      const rim = (i: number) =>
        wheel.at(0.218 * Math.sin((i * Math.PI) / 4), 0.218 * Math.cos((i * Math.PI) / 4), 0)
      for (let i = 0; i < 8; i += 2) g.quad(wheel.origin, rim(i), rim(i + 1), rim(i + 2), metal)
    }
  }
}

function wheel(g: Batch, f: Frame, x: number) {
  for (let i = 0; i < 20; i++) {
    const t = i * Math.PI * 0.1,
      v = t + Math.PI * 0.1
    const tire = (a: number, r: number) => f.at(x + Math.cos(a) * r, 0.35 + Math.sin(a) * r, 0)
    g.quad(tire(t, 0.316), tire(v, 0.316), tire(v, 0.352), tire(t, 0.352), rubber)
    if (i % 3 === 0) g.beam(f.at(x, 0.35, 0), tire(v, 0.323), 0.008, metal, 0.008, 3)
  }
}

export function bicycle(g: Batch, f: Frame, paint: number) {
  g.level = 2
  for (const x of [-0.54, 0.54]) {
    wheel(g, f, x)
  }
  const axle = f.at(-0.54, 0.35, 0),
    seat = f.at(-0.22, 0.91, 0),
    crank = f.at(-0.08, 0.32, 0)
  const head = f.at(0.32, 0.888, 0),
    bar = f.at(0.297, 1.067, 0)
  for (const [a, b] of [
    [axle, seat],
    [axle, crank],
    [crank, seat],
    [crank, head],
    [head, seat],
    [head, f.at(0.54, 0.35, 0)],
    [head, bar],
  ])
    g.beam(a, b, 0.025, paint)
  g.beam(f.at(-0.37, 0.95, 0), f.at(-0.135, 0.963, 0), 0.061, rubber, 0.032)
  g.beam(f.at(0.297, 1.067, -0.25), f.at(0.297, 1.067, 0.25), 0.021, iron)
  for (const x of [-0.52, 0.52]) g.beam(f.at(x, -0.1, -0.12), f.at(x, 0.8, -0.12), 0.028, metal)
  g.beam(f.at(-0.52, 0.8, -0.12), f.at(0.52, 0.8, -0.12), 0.028, metal)
}

// A small, unbranded mobile gelato cart on the widened pavement by
// the bridge. The chassis and the canopy are independent of the trees.
export function tricycle(g: Batch, f: Frame) {
  const enamel = 0x48827f,
    linen = 0xf2e5c4
  g.level = 1
  const rear = f.at(-1, 0.35, 0),
    crank = f.at(-0.52, 0.32, 0),
    head = f.at(-0.14, 0.91, 0),
    seat = f.at(-0.73, 0.92, 0)
  for (const [a, b] of [
    [rear, crank],
    [crank, seat],
    [rear, seat],
    [crank, head],
    [head, seat],
    [crank, f.at(0.64, 0.35, 0)],
  ]) {
    g.beam(a, b, 0.026, enamel)
  }
  g.beam(f.at(-0.87, 0.94, 0), f.at(-0.63, 0.957, 0), 0.067, rubber, 0.038)
  g.beam(f.at(-0.15, 0.99, -0.48), f.at(-0.15, 0.99, 0.48), 0.028, iron)
  wheel(g, f, -1)
  g.beam(f.at(0.64, 0.35, -0.65), f.at(0.64, 0.35, 0.65), 0.038, iron)
  for (const dir of [-1, 1]) {
    wheel(g, f.move(0, 0, 0.632 * dir), 0.64)
    for (const x of [0.04, 1.22])
      g.beam(f.at(x, 0.64, dir * 0.527), f.at(x, 2.185, dir * 0.527), 0.023, metal)
  }
  g.ledge(f, -0.09, 1.35, 0.35, 0.59, -0.552, 0.552, enamel, true)
  g.face(f, -0.09, 1.35, 0.35, 0.94, -0.552, enamel)
  g.ledge(f, -0.15, 1.41, 0.94, 0.085, -0.595, 0.595, linen, true)
  // Slightly pitched striped canvas panels, projecting eaves and scallops.
  for (let i = 0; i < 10; i++) {
    const u = -0.36 + i * 0.198,
      v = u + 0.198,
      c = i % 2 ? 0xa64634 : linen
    for (const d of [-0.837, 0.837]) {
      g.quad(f.at(u, 2.32, 0), f.at(v, 2.32, 0), f.at(v, 2.125, d), f.at(u, 2.125, d), c)
      g.quad(f.at(u, 2.125, d), f.at(v, 2.125, d), f.at(v - 0.035, 1.99, d), f.at(u + 0.035, 1.99, d), c)
    }
  }
  g.level = 2
  for (const x of [0.18, 0.62, 1.06])
    for (const d of [-0.26, 0.26]) {
      g.beam(f.at(x, 1.014, d), f.at(x, 1.078, d), 0.19, metal, 0.151, 8)
      g.beam(f.at(x, 1.078, d), f.at(x, 1.107, d), 0.154, 0xd9d8cd, 0.02, 8)
      g.beam(f.at(x, 1.08, d), f.at(x, 1.145, d), 0.036, iron)
    }
  for (const x of [-0.07, 1.32]) {
    g.face(f, x - 0.04, x + 0.04, 0.36, 0.95, 0.56, linen)
    g.beam(f.at(x, 0.08, 0.42), f.at(x, 0.43, 0.42), 0.015, metal)
  }
}
