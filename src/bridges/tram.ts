import { BufferAttribute, Vector3, type BufferGeometry } from 'three'
import { Batch } from './geometry'
import { signs } from './tramSigns'
import { car, type Service } from './tramMotion'
import { bodywork, glazing } from './surface'

const red = 0x8f1f2d
const white = bodywork
const rubber = 0x1d2024
const under = 0x2b2f33
const grey = 0x868b8d
const steel = 0x565d62
const lining = 0x77766e
const seat = 0x5b2f35

const v = (x: number, y: number, z: number) => new Vector3(x, y, z)
const a = new Vector3(),
  b = new Vector3()

// Rows of the shared light atlas in dusk.ts. Texel 1 holds the swatch and its
// right-hand neighbour is black, so linear filtering dims one swatch smoothly.
const cabin = 5,
  lamp = 3
const dim = (row: number, level: number) => (): [number, number] => [2 - level, row]
// Ceiling fixtures light the upper panes more than the seats below.
const glow = (_: number, y: number): [number, number] => [
  2 - Math.min(1, Math.max(0.28, 0.28 + (y - 1.85) * 0.86)),
  cabin,
]

// Half section above the rail, [height, half width].
const section = [
  [0.56, 1.27],
  [1.02, 1.325],
  [1.84, 1.325],
  [2.84, 1.275],
  [2.96, 1.255],
  [3.22, 1.06],
  [3.36, 0.62],
]
// Windscreen side view, [height, distance from the articulation].
const nose = [
  [0.56, 13.3],
  [1.05, 13.44],
  [1.8, 13.4],
  [3.02, 13.12],
  [3.22, 12.98],
  [3.36, 12.5],
]
function interpolate(table: number[][], y: number) {
  const i = Math.max(
    1,
    Math.min(
      table.length - 1,
      table.findIndex((p) => p[0] >= y),
    ),
  )
  const [y0, p] = table[i - 1],
    [y1, q] = table[i]
  return p + ((q - p) * (y - y0)) / (y1 - y0)
}
const taper = (x: number) => 1 - 0.15 * Math.min(1, Math.max(0, (x - 11.5) / 1.6))
const width = (x: number, y: number) => interpolate(section, y) * taper(x)
const tip = (y: number) => interpolate(nose, y)
const corner = (y: number) => tip(y) - 0.35

/** A planar face turned towards `out`, so both mirrored halves share the code. */
function plate(g: Batch, points: Vector3[], out: Vector3, color: number) {
  a.subVectors(points[1], points[0])
  b.subVectors(points[2], points[0])
  g.face(a.cross(b).dot(out) < 0 ? [...points].reverse() : points, color)
}

// Distances from the articulation. Two double doors and five windows per half.
const windows = [
  [1.35, 2.55],
  [4.35, 5.42],
  [5.5, 6.57],
  [8.25, 9.35],
  [9.43, 10.53],
]
const doors = [
  [2.85, 4.15],
  [6.75, 8.05],
]
const sill = 1.9,
  header = 2.68,
  hopper = 2.47

function side(g: Batch, dir: number, sign: number) {
  const out = v(0, 0, sign)
  const p = (x: number, y: number, inset = 0) => v(dir * x, y, sign * (width(x, y) - inset))
  const panel = (x0: number, x1: number, y0: number, y1: number, color: number, inset = 0) =>
    plate(g, [p(x0, y0, inset), p(x1, y0, inset), p(x1, y1, inset), p(x0, y1, inset)], out, color)
  const bands = [
    [0.56, 1.02, red],
    [1.02, 1.84, white],
    [1.84, sill, red],
    [header, 2.84, red],
  ]
  // The body is cut around every door. No decals that could flicker at 500 m.
  let x = 0.32
  for (const [d0, d1] of [...doors, [11.5, 11.5]]) {
    for (const [y0, y1, color] of bands) panel(x, d0, y0, y1, color)
    x = d1
  }
  let pillar = 0.32
  for (const [w0, w1] of [...windows, ...doors, [11.5, 11.5]].sort((l, r) => l[0] - r[0])) {
    panel(pillar, w0, sill, header, red)
    // Inner lining, seen through the windows on the opposite side.
    const q = (s: number, y: number) => p(s, y, 0.07)
    const inward = v(0, 0, -sign)
    g.light.use(glow, () =>
      plate(g, [q(pillar, sill), q(w0, sill), q(w0, header), q(pillar, header)], inward, 0x4a4b48),
    )
    if (w1 > w0) {
      g.light.use(glow, () =>
        plate(g, [q(w0, sill), q(w1, sill), q(w1, header), q(w0, header)], inward, 0x71808a),
      )
    }
    pillar = w1
  }
  for (const [x0, x1] of [
    [0.32, 11.5],
    [11.5, Infinity],
  ]) {
    for (const [y0, y1, color] of [
      [2.84, 2.96, white],
      [2.96, 3.22, red],
      [3.22, 3.36, red],
    ]) {
      const end = (y: number) => Math.min(x1, corner(y))
      plate(g, [p(x0, y0), p(end(y0), y0), p(end(y1), y1), p(x0, y1)], out, color)
    }
  }
  for (const [x0, x1] of windows) {
    // Tinted hopper above a bar. The clear pane below leaves the saloon visible.
    g.light.use(glow, () => panel(x0, x1, hopper, header, glazing, 0.05))
  }
  for (const [d0, d1] of doors) {
    const inset = 0.045
    const mid = (d0 + d1) / 2
    panel(d0, d1, 0.56, 1.02, rubber, 0.16)
    for (const [x0, x1] of [
      [d0, d0 + 0.05],
      [mid - 0.035, mid + 0.035],
      [d1 - 0.05, d1],
    ])
      panel(x0, x1, 1.02, 2.84, rubber, inset)
    for (const [x0, x1] of [
      [d0 + 0.05, mid - 0.035],
      [mid + 0.035, d1 - 0.05],
    ]) {
      panel(x0, x1, 1.02, 1.84, white, inset)
      panel(x0, x1, 1.84, sill, red, inset)
      panel(x0, x0 + 0.1, sill, header, red, inset)
      panel(x1 - 0.1, x1, sill, header, red, inset)
      panel(x0, x1, header, 2.84, red, inset)
      g.light.use(glow, () => panel(x0 + 0.1, x1 - 0.1, sill, header, glazing, inset + 0.02))
    }
    for (const [x, face] of [
      [d0, dir],
      [d1, -dir],
    ])
      plate(g, [p(x, 0.56), p(x, 2.84), p(x, 2.84, 0.16), p(x, 0.56, 0.16)], v(face, 0, 0), rubber)
  }
  // Tapered cab with its own side window.
  const cab = [11.5, 11.72, 12.72]
  for (const [y0, y1, color] of [
    [0.56, 1.02, red],
    [1.02, 1.84, white],
    [1.84, sill, red],
    [sill, 2.74, red],
    [2.74, 2.84, red],
  ]) {
    if (y0 === sill) {
      panel(cab[0], cab[1], y0, y1, color)
      panel(cab[1], cab[2], y0, y1, glazing, 0.03)
      plate(g, [p(cab[2], y0), p(corner(y0), y0), p(corner(y1), y1), p(cab[2], y1)], out, color)
    } else plate(g, [p(cab[0], y0), p(corner(y0), y0), p(corner(y1), y1), p(cab[0], y1)], out, color)
  }
}

function front(g: Batch, dir: number) {
  const out = v(dir, 0.12, 0)
  const flank = (y: number, sign: number) => v(dir * corner(y), y, sign * width(corner(y), y))
  const edge = (y: number, sign: number) => v(dir * tip(y), y, sign * (width(corner(y), y) - 0.17))
  for (const [y0, y1, color, pillar] of [
    [0.56, 1.05, red, red],
    [1.05, 1.8, white, white],
    [1.8, 1.86, rubber, red],
    [1.86, 2.68, glazing, red],
    [2.68, 3.02, rubber, red],
    [3.02, 3.22, red, red],
    [3.22, 3.36, red, red],
  ]) {
    plate(g, [edge(y0, -1), edge(y0, 1), edge(y1, 1), edge(y1, -1)], out, color)
    for (const sign of [-1, 1])
      plate(
        g,
        [flank(y0, sign), edge(y0, sign), edge(y1, sign), flank(y1, sign)],
        v(dir, 0.1, sign),
        pillar,
      )
  }
  const leading = dir > 0
  for (const sign of [-1, 1]) {
    // Square lamps in the bumper. The unlit pair stays as a dark lens.
    const lens = (z: number, w: number, color: number) =>
      plate(
        g,
        [
          v(dir * 13.5, 0.75, sign * (z - w)),
          v(dir * 13.5, 0.75, sign * (z + w)),
          v(dir * 13.5, 0.92, sign * (z + w)),
          v(dir * 13.5, 0.92, sign * (z - w)),
        ],
        out,
        color,
      )
    box(g, dir * 13.42, 0.835, sign * 0.7, 0.14, 0.24, 0.5, rubber)
    g.light.use(leading ? 'front' : dim(lamp, 0), () => lens(0.77, 0.13, 0xdad8cb))
    g.light.use(leading ? dim(lamp, 0) : 'tail', () => lens(0.54, 0.07, 0xa62a26))
  }
}

function box(
  g: Batch,
  x: number,
  y: number,
  z: number,
  length: number,
  height: number,
  breadth: number,
  color: number,
) {
  const ring = (s: number) => [
    v(s, y + height / 2, z - breadth / 2),
    v(s, y + height / 2, z + breadth / 2),
    v(s, y - height / 2, z + breadth / 2),
    v(s, y - height / 2, z - breadth / 2),
  ]
  g.sweep(ring(x - length / 2), ring(x + length / 2), color, true)
}

function shell(g: Batch) {
  const up = v(0, 1, 0),
    down = v(0, -1, 0)
  for (const dir of [-1, 1]) {
    for (const sign of [-1, 1]) side(g, dir, sign)
    front(g, dir)
    const sheet = (
      x0: number,
      x1: number,
      y: number,
      z0: number,
      z1: number,
      out: Vector3,
      color: number,
    ) =>
      plate(
        g,
        [v(dir * x0, y, z0), v(dir * x1, y, z0), v(dir * x1, y, z1), v(dir * x0, y, z1)],
        out,
        color,
      )
    sheet(0.32, 11.5, 3.36, -0.62, 0.62, up, grey)
    const t = corner(3.36)
    plate(
      g,
      [
        v(dir * 11.5, 3.36, -0.62),
        v(dir * t, 3.36, -width(t, 3.36)),
        v(dir * tip(3.36), 3.36, 0.17 - width(t, 3.36)),
        v(dir * tip(3.36), 3.36, width(t, 3.36) - 0.17),
        v(dir * t, 3.36, width(t, 3.36)),
        v(dir * 11.5, 3.36, 0.62),
      ],
      up,
      grey,
    )
    sheet(0.32, 12.9, 0.56, -1.05, 1.05, down, under)
    g.light.use('cabin', () => sheet(0.36, 11.4, 2.82, -1.2, 1.2, down, lining))
    // Cove between the opposite windows and the ceiling.
    for (const sign of [-1, 1])
      g.light.use('cabin', () =>
        plate(
          g,
          [
            v(dir * 0.36, 2.66, sign * 1.212),
            v(dir * 11.4, 2.66, sign * 1.212),
            v(dir * 11.4, 2.83, sign * 1.195),
            v(dir * 0.36, 2.83, sign * 1.195),
          ],
          v(0, 0, -sign),
          lining,
        ),
      )
    // Two continuous fluorescent rows, well below the roof lining.
    for (const z of [-0.56, 0.56])
      g.light.use(dim(lamp, 0.4), () => sheet(0.6, 11.2, 2.76, z - 0.08, z + 0.08, down, 0xcfcfc6))
    for (const [x, out] of [
      [0.32, -dir],
      [0.36, dir],
      [11.42, -dir],
    ])
      plate(
        g,
        [v(dir * x, 0.6, -1.2), v(dir * x, 0.6, 1.2), v(dir * x, 3.2, 1.05), v(dir * x, 3.2, -1.05)],
        v(out, 0, 0),
        out === -dir && x < 1 ? rubber : 0x4a4b48,
      )
    // Resistors, converter and conduits stand above the roof line from below.
    box(g, dir * 8.9, 3.5, 0, 2.5, 0.28, 1.5, steel)
    box(g, dir * 6.1, 3.45, 0, 1.45, 0.18, 1.3, grey)
  }
  // Folding bellows between the two bodies.
  const fold = (x: number, k: number) => [
    v(x, 3.24, -0.72),
    v(x, 3.24, 0.72),
    v(x, 2.96, k),
    v(x, 0.7, k),
    v(x, 0.7, -k),
    v(x, 2.96, -k),
  ]
  for (let i = 0; i < 6; i++) {
    const at = (j: number) => fold(-0.33 + j * 0.11, j % 2 ? 1.11 : 1.2)
    g.sweep(at(i), at(i + 1), i % 2 ? 0x24282b : 0x363b3f)
  }
}

/** Diamond pantograph with both strips just below the bridge's contact wire. */
function pantograph(g: Batch) {
  const x = 2.95
  const head = car.wire - 0.03
  for (const z of [-0.52, 0.52]) {
    g.rod(v(x - 0.95, 3.62, z), v(x + 0.95, 3.62, z), 0.035, steel, 4)
    for (const along of [-0.75, 0.75])
      g.rod(v(x + along, 3.34, z), v(x + along, 3.62, z), 0.055, 0x6d3f34, 5)
    for (const direction of [-1, 1]) {
      const knee = v(x + direction * 1.02, 4.48, z * 0.98)
      g.rod(v(x + direction * 0.34, 3.64, z), knee, 0.034, rubber, 4)
      g.rod(knee, v(x + direction * 0.16, head - 0.05, z * 0.8), 0.024, rubber, 4)
    }
  }
  for (const direction of [-1, 1]) {
    g.rod(v(x + direction * 1.02, 4.48, -0.51), v(x + direction * 1.02, 4.48, 0.51), 0.024, rubber, 4)
    const s = x + direction * 0.17
    box(g, s, head, 0, 0.055, 0.06, 1.12, rubber)
    for (const sign of [-1, 1])
      g.rod(v(s, head, sign * 0.55), v(s, head - 0.19, sign * 0.84), 0.022, rubber, 4)
  }
}

function details(g: Batch) {
  for (const dir of [-1, 1]) {
    // High voltage line on stand-off insulators, looped across the joint.
    g.rod(v(dir * 0.75, 3.5, 0.42), v(dir * 7.6, 3.5, 0.42), 0.028, rubber, 4)
    g.rod(v(0, 3.62, 0.42), v(dir * 0.75, 3.5, 0.42), 0.028, rubber, 4)
    for (const x of [0.9, 4.6]) g.rod(v(dir * x, 3.34, 0.42), v(dir * x, 3.5, 0.42), 0.045, 0x6d3f34, 5)
    for (const x of [8.1, 8.9, 9.7]) box(g, dir * x, 3.66, 0, 0.5, 0.05, 1.28, grey)
    for (const sign of [-1, 1]) {
      const out = v(0, 0, sign)
      for (const [x0, x1] of windows) {
        const o = (x: number, y: number) => v(dir * x, y, sign * width(x, y))
        const i = (x: number, y: number) => v(dir * x, y, sign * (width(x, y) - 0.07))
        plate(g, [o(x0, sill), o(x1, sill), i(x1, sill), i(x0, sill)], v(0, 1, 0), rubber)
        plate(g, [o(x0, header), o(x1, header), i(x1, header), i(x0, header)], v(0, -1, 0), rubber)
        plate(g, [o(x0, sill), o(x0, header), i(x0, header), i(x0, sill)], v(dir, 0, 0), rubber)
        plate(g, [o(x1, sill), o(x1, header), i(x1, header), i(x1, sill)], v(-dir, 0, 0), rubber)
        plate(
          g,
          [hopper - 0.05, hopper].flatMap((y, k) =>
            (k ? [x1, x0] : [x0, x1]).map((x) => v(dir * x, y, sign * (width(x, y) - 0.03))),
          ),
          out,
          rubber,
        )
      }
      // Seat backs and a few seated passengers between the doors.
      for (const [i, x] of [1.65, 2.35, 4.6, 5.45, 6.3, 8.5, 9.35, 10.2].entries()) {
        box(g, dir * x, 1.78, sign * 0.74, 0.08, 0.62, 0.86, seat)
        if ((i * 5 + (dir > 0 ? 1 : 3) + (sign > 0 ? 2 : 0)) % 4) continue
        const z = sign * (i % 2 ? 0.94 : 0.55)
        box(g, dir * (x - 0.2), 1.74, z, 0.24, 0.56, 0.42, i % 2 ? 0x39434f : 0x4b4038)
        box(g, dir * (x - 0.2), 2.15, z, 0.19, 0.24, 0.17, 0x9b7765)
      }
      for (const x of [2.8, 4.2, 6.7, 8.1])
        g.rod(v(dir * x, 1, sign * 0.72), v(dir * x, 2.8, sign * 0.72), 0.02, 0xb59b45, 4)
      box(g, dir * 5.46, 2.76, sign * 1.27, 0.62, 0.17, 0.06, rubber)
      // Driver's mirror, inside the clearance to the bridge parapet and stays.
      box(g, dir * 12.86, 2.28, sign * 1.27, 0.06, 0.34, 0.18, rubber)
      // Shallow equipment cases between the bogies.
      box(g, dir * 5.4, 0.46, sign * 0.72, 4.2, 0.4, 0.72, under)
    }
    // Coupler with its electric contact box, drawbar and hanging hoses.
    g.rod(v(dir * 12.9, 0.55, 0), v(dir * 13.65, 0.55, 0), 0.085, steel, 6)
    box(g, dir * 13.83, 0.55, 0, 0.34, 0.3, 0.42, grey)
    box(g, dir * 13.78, 0.34, 0, 0.3, 0.14, 0.52, steel)
    for (const sign of [-1, 1]) {
      const low = v(dir * 13.5, 0.2, sign * 0.33)
      g.rod(v(dir * 13.15, 0.52, sign * 0.38), low, 0.028, rubber, 4)
      g.rod(low, v(dir * 13.72, 0.42, sign * 0.24), 0.028, rubber, 4)
    }
  }
  for (const pivot of [-car.pivot, 0, car.pivot]) {
    for (const sign of [-1, 1]) {
      box(g, pivot, 0.45, sign * 0.98, 2.75, 0.22, 0.13, under)
      for (const axle of [-1.05, 1.05]) {
        const x = pivot + axle
        g.rod(v(x, 0.37, sign * 0.67), v(x, 0.37, sign * 0.8), 0.37, rubber, 12, 0.37, true)
        box(g, x, 0.39, sign * 0.98, 0.32, 0.3, 0.2, steel)
      }
    }
  }
}

// A closed box just inside the skin is enough for the sun's shadow.
function caster(g: Batch) {
  const ring = (x: number) => [v(x, 3.28, -0.95), v(x, 3.28, 0.95), v(x, 0.6, 1.17), v(x, 0.6, -1.17)]
  g.sweep(ring(-12.9), ring(12.9), rubber, true)
}

export type Tram = {
  geometry: BufferGeometry
  /** Index ranges of the one draw. Signs follow the saloon, the caster is separate. */
  ranges: { shell: number; detail: number; signs: number; caster: [start: number, count: number] }
  /** Replace the destination on every display of the train. */
  show(service: Service): void
}

export function createTramCar(services: readonly Service[]): Tram {
  const g = new Batch()
  const limits: number[] = []
  // Every primitive owns consecutive vertices, so these divide the index too.
  const mark = () => limits.push(g.geometry().getAttribute('position').count)
  shell(g)
  pantograph(g)
  mark()
  details(g)
  mark()
  caster(g)
  mark()
  for (const service of services) {
    signs(g, service)
    mark()
  }
  const geometry = g.geometry()
  const all = Array.from(geometry.index!.array)
  const cuts = [0, ...limits.map((limit) => all.findIndex((i) => i >= limit))]
  cuts[cuts.length - 1] = all.length
  const part = (i: number) => all.slice(cuts[i], cuts[i + 1])
  const texts = services.map((_, i) => part(3 + i))
  const room = Math.max(0, ...texts.map((t) => t.length))
  const visible = cuts[2]
  const array = new Uint16Array(visible + room + part(2).length)
  array.set(all.slice(0, visible))
  array.set(part(2), visible + room)
  const index = new BufferAttribute(array, 1)
  geometry.setIndex(index)
  let current: Service | undefined
  return {
    geometry,
    ranges: {
      shell: cuts[1],
      detail: visible,
      signs: visible + room,
      caster: [visible + room, part(2).length],
    },
    show(service) {
      if (service === current) return
      current = service
      array.fill(0, visible, visible + room)
      array.set(texts[services.indexOf(service)], visible)
      index.addUpdateRange(visible, room)
      index.needsUpdate = true
    },
  }
}
