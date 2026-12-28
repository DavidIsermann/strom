import { BufferAttribute, BufferGeometry, Color, Sphere, Vector3 } from 'three'
import type { Circuit } from '../course'
import { mix, offset, type Section, type XYZ } from '../path'
import { banner, plate, type Mast, type Placement } from './placement'

// The three lanes of the Strom mark, in the brighter tones of the cockpit.
const lanes = [0xc0fb5e, 0x5fd070, 0x2aa79f]
const ink = 0x171d22,
  metal = 0x59656a,
  letter = 0xf1f4ee
/** Slant of the mark, sideways per height. */
const lean = 0.26

/** Along the ride in metres. The middle lane lies exactly on the target. */
export const strip = {
  lane: 0.2,
  gap: 0.1,
  margin: 0.13,
  plate: 0.014,
  relief: 0.024,
  sides: 0.26,
} as const
const half = 1.5 * strip.lane + strip.gap + strip.margin

type P = readonly [across: number, up: number, along: number]
type Frame = (p: P) => XYZ

/** Bold capitals as polygons in a 0.64 × 1 cell. No font has to be loaded, and the edges stay sharp. */
const stem = 0.2,
  bar = 0.185
const w = 0.64
type Quad = readonly [number, number][]
const box = (x: number, y: number, r: number, t: number): Quad => [
  [x, y],
  [r, y],
  [r, t],
  [x, t],
]
const word: Quad[][] = [
  [
    box(0, 1 - bar, w, 1),
    box(0, 0, w, bar),
    [
      [0, bar],
      [0.25, bar],
      [w, 1 - bar],
      [w - 0.25, 1 - bar],
    ],
  ],
  [box((w - stem) / 2, 0, (w + stem) / 2, 1)],
  [
    box(0, 0, stem, 1),
    box(stem, 1 - bar, w, 1),
    box(stem, 0.5 - bar / 2, w * 0.92, 0.5 + bar / 2),
    box(stem, 0, w, bar),
  ],
  [box(0, 0, stem, 1), box(stem, 0, w, bar)],
]

/** Fills fixed buffers from the start each time. A new place never allocates a geometry. */
class Pen {
  readonly position: Float32Array
  readonly normal: Float32Array
  readonly color: Float32Array
  vertices = 0
  private tint = new Color()
  private alpha = 1
  constructor(readonly capacity: number) {
    this.position = new Float32Array(capacity * 12)
    this.normal = new Float32Array(capacity * 12)
    this.color = new Float32Array(capacity * 16)
  }
  ink(color: number, alpha = 1) {
    this.tint.set(color)
    this.alpha = alpha
  }
  /** Counterclockwise as seen from outside. */
  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ) {
    const i = this.vertices
    if (i >= this.capacity * 4) throw new RangeError('Zielband: Puffer zu klein')
    const ux = c.x - a.x,
      uy = c.y - a.y,
      uz = c.z - a.z
    const vx = d.x - b.x,
      vy = d.y - b.y,
      vz = d.z - b.z
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    const length = Math.hypot(nx, ny, nz) || 1
    ;[a, b, c, d].forEach((p, k) => {
      this.position.set([p.x, p.y, p.z], 3 * (i + k))
      this.normal.set([nx / length, ny / length, nz / length], 3 * (i + k))
      this.color.set([this.tint.r, this.tint.g, this.tint.b, this.alpha], 4 * (i + k))
    })
    this.vertices += 4
  }
}

/** A flat outline facing the rider, with its rim down to the surface it lies on. */
function relief(pen: Pen, at: Frame, outline: readonly [number, number][], from: number, to: number) {
  const n = outline.length
  const front = outline.map(([x, y]) => at([x, y, to])),
    back = outline.map(([x, y]) => at([x, y, from]))
  pen.quad(front[0], front[1], front[2], front[3])
  for (let i = 0; i < n; i++) pen.quad(back[i], back[(i + 1) % n], front[(i + 1) % n], front[i])
}

/** Upright box between two heights whose upper and lower ends follow the slant of the mark. */
function post(pen: Pen, at: Frame, x: number, r: number, bottom: number, top: number, slope = 0) {
  const ring = (y: number) =>
    [
      [x - r, y - r * slope, r],
      [x + r, y + r * slope, r],
      [x + r, y + r * slope, -r],
      [x - r, y - r * slope, -r],
    ].map((p) => at(p as unknown as P))
  const a = ring(bottom),
    b = ring(top)
  for (let i = 0; i < 4; i++) pen.quad(a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i])
  pen.quad(b[0], b[1], b[2], b[3])
}

const thickness = 0.011
function mastModel(pen: Pen, { section, centre, pole, width, bottom, foot }: Mast) {
  // Across to the right, up, and out of the panel towards the approaching rider.
  const frame =
    (face: 1 | -1): Frame =>
    ([x, y, z]) =>
      offset(section, centre + face * x, bottom + y, -face * z)
  const front = frame(1)
  const h = banner.height,
    x = width / 2
  const cut = (at: number) => at * lean
  const sheet: [number, number][] = [
    [-x, -cut(x)],
    [x, cut(x)],
    [x, h + cut(x)],
    [-x, h - cut(x)],
  ]
  // The tinted glass comes first. Everything behind it then stays hidden instead of shining through mirrored.
  pen.ink(ink, 0.8)
  for (const face of [1, -1] as const) {
    const mirrored = sheet.map(([a, b]) => [face * a, b] as [number, number])
    if (face < 0) mirrored.reverse()
    const at = frame(face)
    const [a, b, c, d] = mirrored.map(([u, v]) => at([u, v, thickness]))
    pen.quad(a, b, c, d)
  }
  pen.ink(metal)
  const outer = sheet.map(([a, b]) => [front([a, b, thickness]), front([a, b, -thickness])] as const)
  outer.forEach(([a, b], i) => {
    const [c, d] = outer[(i + 1) % 4]
    pen.quad(b, d, c, a)
  })
  const side = pole - centre
  post(pen, front, side, 0.021, foot - bottom - 0.45, h + cut(side) + 0.03, lean)
  for (const y of [0.16, h - 0.16])
    post(pen, front, side, 0.03, y + cut(side) - 0.03, y + cut(side) + 0.03)
  post(pen, front, side, plate.half, foot - bottom - plate.down, foot - bottom + plate.up)

  const scale = width / banner.wide
  const cap = 0.335,
    rise = 0.41
  for (const face of [1, -1] as const) {
    const at = frame(face)
    // The panel is cut the other way when seen from behind.
    const slope = face * lean
    lanes.forEach((color, i) => {
      pen.ink(color)
      const y = 0.4 - i * 0.115,
        inset = (i - 1) * 0.055 * scale
      const from = -x + 0.075 * scale + Math.max(0, -inset),
        to = x - 0.075 * scale - Math.max(0, inset)
      const t = 0.076
      relief(
        pen,
        at,
        [
          [from, y + from * slope],
          [to, y + to * slope],
          [to + t * lean, y + t + to * slope],
          [from + t * lean, y + t + from * slope],
        ],
        thickness,
        thickness + 0.007,
      )
    })
    pen.ink(letter)
    word.forEach((quads, i) => {
      const base = 0.63 + (3 - i) * rise
      for (const outline of quads)
        relief(
          pen,
          at,
          outline.map(([u, v]) => [
            ((u - w / 2) * 0.62 + (v - 0.5) * lean * cap) * scale,
            base + v * cap,
          ]),
          thickness,
          thickness + 0.007,
        )
    })
  }
}

/** Crosses the pavement in the same sections as the road itself, so it also fits a slope and a bend. */
function stripModel(pen: Pen, course: Circuit, { at, road }: Placement) {
  const sections = new Map<number, Section>()
  const point = (r: number, along: number, up: number) => {
    let p = sections.get(along)
    if (!p) sections.set(along, (p = course.at(at + along, 3.8)))
    return offset(p, r, up + road.height(r))
  }
  const left = road.left + strip.sides,
    right = road.right - strip.sides
  const steps = Math.ceil((right - left) / 0.7)
  function slab(from: number, to: number, start: number, end: number, base: number, top: number) {
    const bevel = 0.012
    const lateral = (t: number, along: number, inset: number) =>
      mix(start + inset, end - inset, t) + along * lean
    for (let i = 0; i < steps; i++) {
      const t = i / steps,
        u = (i + 1) / steps
      const surface = (f: number, v: number, inset: number) => point(lateral(v, f, inset), f, top)
      const foot = (f: number, v: number) => point(lateral(v, f, 0), f, base)
      const a = from + bevel,
        b = to - bevel
      pen.quad(surface(a, t, bevel), surface(a, u, bevel), surface(b, u, bevel), surface(b, t, bevel))
      pen.quad(foot(from, t), foot(from, u), surface(a, u, bevel), surface(a, t, bevel))
      pen.quad(foot(to, u), foot(to, t), surface(b, t, bevel), surface(b, u, bevel))
      if (!i) pen.quad(foot(to, 0), foot(from, 0), surface(a, 0, bevel), surface(b, 0, bevel))
      if (i === steps - 1)
        pen.quad(foot(from, 1), foot(to, 1), surface(b, 1, bevel), surface(a, 1, bevel))
    }
  }
  pen.ink(ink)
  slab(-half, half, left, right, -0.03, strip.plate)
  lanes.forEach((color, i) => {
    pen.ink(color)
    const near = (1 - i) * (strip.lane + strip.gap) - strip.lane / 2
    // Staggered ends as in the mark: the bright lane starts last and runs furthest.
    slab(
      near,
      near + strip.lane,
      left + 0.1 + (2 - i) * 0.12,
      right - 0.1 - i * 0.12,
      strip.plate - 0.004,
      strip.relief,
    )
  })
}

/** Enough for the widest road, 7.5 m on Havelchaussee. */
const capacity = 460

/** One set of buffers for the lifetime of the scene. `write` only runs when the target moves. */
export function finishGeometry() {
  const pen = new Pen(capacity)
  const geometry = new BufferGeometry()
  const attributes = [
    new BufferAttribute(pen.position, 3),
    new BufferAttribute(pen.normal, 3),
    new BufferAttribute(pen.color, 4),
  ]
  ;['position', 'normal', 'color'].forEach((name, i) => geometry.setAttribute(name, attributes[i]))
  const index = new Uint16Array(capacity * 6)
  for (let i = 0; i < capacity; i++)
    index.set(
      [0, 1, 2, 2, 3, 0].map((k) => 4 * i + k),
      6 * i,
    )
  geometry.setIndex(new BufferAttribute(index, 1))
  geometry.boundingSphere = new Sphere()
  const corner = new Vector3()
  let masts = 0,
    total = 0
  return {
    geometry,
    write(course: Circuit, place: Placement) {
      pen.vertices = 0
      for (const mast of place.masts) mastModel(pen, mast)
      masts = pen.vertices
      stripModel(pen, course, place)
      total = pen.vertices
      for (const attribute of attributes) attribute.needsUpdate = true
      const { center } = geometry.boundingSphere!
      center.copy(place.section)
      center.y += 1.5
      let far = 0
      for (let i = 0; i < total; i++)
        far = Math.max(far, corner.fromArray(pen.position, 3 * i).distanceToSquared(center))
      geometry.boundingSphere!.radius = Math.sqrt(far)
    },
    /** The strip comes last, so that it can be left out from afar. */
    detail(near: boolean) {
      geometry.setDrawRange(0, ((near ? total : masts) / 4) * 6)
    },
    get triangles() {
      return { masts: masts / 2, total: total / 2 }
    },
  }
}
