import { axles, bus } from './dimensions'
import { finish, v, type Coat, type Fabric } from './fabric'
import { sheet } from './lettering'

const lining: Coat = [0xbfb18d, finish.cabin]
const floor: Coat = [0x4b4640, finish.cabin]
const hide: Coat = [0x4a5540, finish.cabin]
const frame: Coat = [0x8f8a7c, finish.cabin]
const dark: Coat = [0x24272a, finish.cabin]
const steel: Coat = [0xc4c8c6, finish.chrome]
const tube: Coat = [0xfff0d0, finish.tube]

type Look = { skin: number; hair: number; coat: number; long?: boolean; cap?: number }

/** Seated figure facing forwards. Only the visible upper body is modelled. */
function sitter(
  g: Fabric,
  x: number,
  seat: number,
  z: number,
  look: Look,
  turn = 0,
  wheel?: [number, number][],
) {
  const cos = Math.cos(turn),
    sin = Math.sin(turn)
  const skin: Coat = [look.skin, finish.cabin],
    coat: Coat = [look.coat, finish.cabin],
    hair: Coat = [look.hair, finish.cabin]
  const at = (a: number, h: number, f: number) =>
    v(x + a * cos - f * sin, seat + h, z - f * cos - a * sin)
  const rings = [
    [0, 0.17, 0.125, 0],
    [0.24, 0.165, 0.115, 0],
    [0.44, 0.21, 0.115, 0.01],
    [0.53, 0.175, 0.085, 0.012],
    [0.575, 0.062, 0.058, 0.02],
  ].map(([h, a, d, f]) =>
    Array.from({ length: 9 }, (_, i) => {
      const t = (2 * Math.PI * i) / 9
      return at(a * Math.cos(t), h, f + d * Math.sin(t))
    }),
  )
  g.loft(rings, coat, true, (p) => v(p.x - x, 0.02, p.z - z))
  g.tube([at(0, 0.55, 0.018), at(0, 0.66, 0.03)], 0.05, skin, 7, false)
  const head = at(0, 0.735, 0.035)
  g.ellipsoid(head, v(0.076, 0.112, 0.092), skin, 10, 7)
  // Hair covers the crown and the nape. The face remains open towards -Z.
  g.ellipsoid(
    head.clone().add(v(0, 0.012, 0.006)),
    v(0.084, 0.114, 0.1),
    hair,
    10,
    7,
    (n) =>
      n.y > 0.45 ||
      (n.z * cos + n.x * sin > (look.long ? -0.1 : 0.2) && n.y > (look.long ? -0.95 : -0.35)),
  )
  if (look.cap !== undefined) {
    g.ellipsoid(
      head.clone().add(v(0, 0.06, 0)),
      v(0.1, 0.075, 0.112),
      [look.cap, finish.cabin],
      10,
      6,
      (n) => n.y > 0,
    )
    g.box(x - 0.13 * sin, head.y + 0.063, head.z - 0.12 * cos, 0.13, 0.014, 0.07, dark)
  }
  for (const k of [-1, 1]) {
    const shoulder = at(k * 0.195, 0.46, 0.01)
    const grip = wheel?.[(k + 1) / 2]
    const hand = grip ? v(grip[0], 1.415, grip[1]) : at(k * 0.09, 0.12, 0.26)
    const elbow = grip
      ? shoulder
          .clone()
          .lerp(hand, 0.5)
          .add(v(k * 0.05, -0.12, 0))
      : at(k * 0.235, 0.2, 0.06)
    g.tube([shoulder, elbow, hand], [0.056, 0.045, 0.034], coat, 6, false)
    g.ellipsoid(hand, v(0.035, 0.035, 0.045), skin, 6, 4)
  }
}

export function cabin(g: Fabric) {
  // The lower aisle is flush with the entrance. Seats stand on side plinths.
  // Everything below the seats keeps clear of the four wheel housings.
  const well = 0.63,
    inner = 0.49
  const base = (
    side: number,
    from: number,
    to: number,
    y: number,
    h: number,
    edge: number,
    skip = '',
  ) => {
    const cuts = [from]
    for (const z of axles)
      for (const s of [-well, well]) if (z + s > from && z + s < to) cuts.push(z + s)
    cuts.push(to)
    for (let i = 1; i < cuts.length; i++) {
      const [a, b] = [cuts[i - 1], cuts[i]]
      const wide = axles.some((z) => Math.abs((a + b) / 2 - z) < well) ? inner : 1.17
      g.box((side * (edge + wide)) / 2, y, (a + b) / 2, wide - edge, h, b - a, floor, skip)
    }
  }
  for (const side of [-1, 1]) base(side, -5.0, 5.25, 0.4, 0.06, 0)
  base(-1, -3.8, 5.2, 0.61, 0.36, 0.37, 'b')
  base(1, -3.68, 0.3, 0.61, 0.36, 0.37, 'b')
  base(1, 1.76, 5.2, 0.61, 0.36, 0.37, 'b')
  g.box(0, 2.335, 0.32, 2.36, 0.07, 9.95, lining)
  // The centre staircase fills the closed panel on the driver's side.
  g.box(-0.82, 1.4, 0.24, 0.68, 1.8, 1.24, lining, 'b')
  g.box(-0.45, 1.0, -4.0, 1.35, 1.1, 0.04, lining)
  for (const y of [2.26, 3.86])
    for (const x of [-0.62, 0.62])
      for (const z of [-2.7, -0.2, 2.3, 4.4]) g.box(x, y, z, 0.09, 0.035, 1.05, tube, 't')

  const bench = (x: number, y: number, z: number) => {
    g.box(x, y + 0.4, z, 0.82, 0.1, 0.42, hide)
    g.box(x, y + 0.65, z + 0.24, 0.82, 0.5, 0.055, hide, 'b')
    g.box(x, y + 0.915, z + 0.24, 0.8, 0.026, 0.03, frame, 'b')
  }
  const lowSeat = 0.79,
    highSeat = 2.37
  const lowLeft = [-3.35, -2.55, -1.75, -0.95, 1.55, 2.4, 3.2, 4.0, 4.8]
  const lowRight = [-3.2, -2.4, -1.6, -0.8, 2.3, 3.1, 3.9, 4.7]
  const high = Array.from({ length: 12 }, (_, i) => -4.1 + i * 0.78)
  for (const z of lowLeft) bench(-0.73, lowSeat, z)
  for (const z of lowRight) bench(0.73, lowSeat, z)
  for (const z of high) {
    bench(0.73, highSeat, z)
    if (Math.abs(z - 0.2) > 0.6) bench(-0.73, highSeat, z)
  }
  for (const [x, z] of [
    [0.42, -3.72],
    [0.42, 0.32],
    [0.42, 1.74],
    [-0.38, -1.4],
  ])
    g.tube([v(x, 0.43, z), v(x, 2.3, z)], 0.017, steel, 6, false)

  // Driver's place on the left behind the deep windscreen.
  g.box(0, 1.12, -5.18, 1.9, 0.46, 0.18, dark)
  g.box(-0.66, 1.34, -5.16, 0.62, 0.1, 0.18, dark)
  g.box(-0.02, 1.06, -4.75, 0.3, 0.3, 0.34, frame)
  g.box(-0.68, 0.72, -4.43, 0.52, 0.6, 0.48, dark)
  g.box(-0.68, 1.26, -4.23, 0.5, 0.68, 0.09, hide)
  const cx = -0.68,
    cz = -4.86
  const rim = Array.from({ length: 17 }, (_, i) => {
    const a = (i * Math.PI) / 8
    return v(cx + 0.235 * Math.cos(a), 1.41 + 0.075 * Math.sin(a), cz + 0.225 * Math.sin(a))
  })
  g.tube(rim, 0.014, dark, 5, false)
  for (const i of [0, 5, 11]) g.tube([v(cx, 1.38, cz), rim[i]], 0.01, dark, 4, false)
  g.tube([v(cx, 1.38, cz), v(cx, 0.95, cz - 0.16)], 0.028, dark, 6, false)
  sitter(g, cx, 1.03, -4.44, { skin: 0xc39076, hair: 0x4a3a2e, coat: 0x6f8aa3, cap: 0x26313f }, 0, [
    [cx - 0.215, cz + 0.05],
    [cx + 0.215, cz + 0.05],
  ])
  // A weekend outing. The occupied seats favour the front and driver's side.
  const passengers: [x: number, row: number, upper: boolean, turn: number, look: Look][] = [
    [-0.93, high[0], true, 0.15, { skin: 0xc99a7e, hair: 0x6e4b2e, coat: 0x8f3d35 }],
    [-0.54, high[0], true, 0.3, { skin: 0xd3a68c, hair: 0xb08a55, coat: 0x43617c, long: true }],
    [0.9, high[0], true, -0.2, { skin: 0x8d5f47, hair: 0x1f1a17, coat: 0xb79a4a }],
    [-0.93, high[2], true, 0.7, { skin: 0xc8967a, hair: 0x9c9a94, coat: 0x59664e }],
    [0.56, high[3], true, 0, { skin: 0xcda084, hair: 0x3c2a20, coat: 0x7a7f86, long: true }],
    [-0.93, high[7], true, 0.35, { skin: 0xd0a58c, hair: 0x5d3a22, coat: 0xc2b9a5 }],
    [-0.93, high[9], true, 0.6, { skin: 0xb98266, hair: 0x2a211d, coat: 0x355a5c, long: true }],
    [-0.93, lowLeft[1], false, 0.4, { skin: 0xd2a48a, hair: 0xb8b4aa, coat: 0x6b4c62, long: true }],
    [-0.93, lowLeft[3], false, 0.1, { skin: 0xc08d72, hair: 0x33271f, coat: 0x4e5d73 }],
    [0.92, lowRight[2], false, -0.3, { skin: 0xc99a80, hair: 0x7b5836, coat: 0x9a6a3c }],
    [-0.93, lowLeft[6], false, 0.8, { skin: 0xcf9f86, hair: 0x54402e, coat: 0x7d3b45 }],
  ]
  for (const [x, row, upper, turn, look] of passengers)
    sitter(g, x, (upper ? highSeat : lowSeat) + 0.43, row + 0.05, look, turn)

  // Translucent route cards hang inside the entrance side and the rear window.
  const { left, right, bottom, top } = sheet.destination
  const uv = [
    [left, bottom],
    [right, bottom],
    [right, top],
    [left, top],
  ] as const
  const card: Coat = [0xffffff, finish.sign]
  const x = bus.width / 2 - 0.09
  g.face([v(x, 1.66, -2.42), v(x, 1.66, -3.42), v(x, 1.82, -3.42), v(x, 1.82, -2.42)], card, 1, [...uv])
  const n = sheet.number
  g.face([v(-0.72, 1.7, 5.36), v(-0.3, 1.7, 5.36), v(-0.3, 1.96, 5.36), v(-0.72, 1.96, 5.36)], card, 1, [
    [n.left, n.bottom],
    [n.right, n.bottom],
    [n.right, n.top],
    [n.left, n.top],
  ])
}
