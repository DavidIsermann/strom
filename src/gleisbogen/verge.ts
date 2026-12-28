import { offset, seeded, type Path, type Section } from '../world/path'
import { lines } from './railway'
import { band } from './finish'
import { shift, sides, type Batch, type Cells, type Ground } from './mesh'
import thickets from './saum.json'

const moss = 0x465954,
  cap = 0x86938c
// Open railings at the outlooks, planted sections with slatted infills
// elsewhere. The Harbigstraße junction is left open, including its footway.
export const runs = [
  [19466, 19588, 1.14],
  [19588, 19630, 1.37],
  [19630, 19711, 2.05],
  [19711, 19784, 1.36],
  [19784, 19870, 1.09],
  [19870, 19954, 2.16],
  [19954, 20039, 1.27],
  [20039, 20107, 1.96],
  [20107, 20176, 1.1],
  [20206, 20266, 1.36],
  [20266, 20342, 1.11],
  [20342, 20418, 1.41],
  [20418, 20505, 1.16],
]

// Metres right of the ride. The pavement on this side ends at about +5.2 m.
export const fenceLine = 5.84
/** Offset of the fence from the ride. South of the intersection the crest of
 * the embankment recedes from the road. */
export const fenceAt = (s: number) =>
  s < 20200 ? fenceLine : 7.13 + 1.05 * Math.sin(((s - 20206) * Math.PI) / 299)

// Scrub behind the fence. A later quality level may raise the densities.
const density = {
  /** Sprays in each field of 3.12 m, side by side. */
  sprays: 5,
  /** Share of planted fields in the open sections. */
  open: 0.39,
  /** Share of closed fields with shoots growing over the upper edge. */
  crest: 0.4,
  /** Sprays of a tall shrub, and how many of them are drawn only nearby. */
  thicket: 15,
  thicketFine: 5,
}
// Small sprays instead of wide cards with huge leaves. Each keeps its whole
// width behind the fence, by at least this gap.
const scrubGap = 0.2
export const sprayLimit = { width: 2.1, height: 1.9 }
// Steepest view down over the foot of the fence, and over a closed panel, in
// metres per metre from the fence. Taken from the highest ride camera.
const sight = { foot: 0.9, panel: 0.45 }
// Riders look past the ends of a closed run, mostly past the nearer one.
const closedEnds = { near: 36, far: 6 }

function fence(cells: Cells, a: Section, b: Section, h: number, last: boolean, ground: Ground) {
  const g = cells.at(a)
  const panel = h > 1.8
  const post = panel ? 0.155 : 0.087
  const tint = panel ? 0x4b5953 : moss
  // Where the inner siding nearly touches the pavement, the 1 m terrain
  // grid cannot resolve the vertical sheet pile. Carry the walkway lip
  // over the last terrain cell and seat both faces below the track bed.
  const sheet = a.distance >= 19466 && a.distance < 19588
  if (sheet) g.strip(a, b, -1.47, -0.05, -0.145, -0.092, 0xb7b19e, band.stone, 2.77)
  function foot(p: Section, d: number) {
    const v = offset(p, d)
    v.y = Math.min(p.y - (sheet ? 7.95 : 0.52), ground(v.x, v.z) - 0.98)
    return v
  }
  for (const d of [-0.145, 0.19])
    g.quad(
      foot(a, d),
      foot(b, d),
      offset(b, d, 0.12),
      offset(a, d, 0.12),
      0xb9b8ae,
      band.stone,
      a.distance / 4.27,
      b.distance / 4.27,
    )
  g.strip(a, b, -0.145, 0.12, 0.19, 0.12, 0xd5cfbc, band.stone, 4.27)
  g.strip(a, b, -post / 2, h - 0.078, -post / 2, h, tint)
  g.strip(a, b, -post / 2, h, post / 2, h, cap)
  g.strip(a, b, -0.036, panel ? 0.168 : 0.48, -0.036, panel ? 0.239 : 0.532, moss)
  if (panel) {
    g.strip(a, b, 0, 0.14, 0, h - 0.065, 0x566a5d, band.planks, 2.92)
  } else if (h > 1.2) {
    cells.weave(a, b, 0.012, 0.135, h - 0.064, 0x687169, 2.03)
  }
  for (const p of last ? [a, b] : [a]) {
    g.block(p, 0, h / 2, post, post, h + 0.04, tint)
    g.fine = true
    g.block(p, 0, 0.188, post + 0.044, post + 0.044, 0.131, 0x65706b)
    g.block(p, 0, h + 0.013, post + 0.017, post + 0.017, 0.035, 0x9ca6a0)
    g.fine = false
  }
}

const lean = 0.21
export function foliage(
  g: Batch,
  f: Section,
  w: number,
  h: number,
  tint: number,
  angle: number,
  grass = false,
) {
  const dx = Math.cos(angle),
    dz = Math.sin(angle)
  const p = { ...f, dx, dz }
  const a = shift(p, -w * 0.5),
    b = shift(p, w * 0.5)
  const bend = h * lean
  g.quad(a, b, offset(b, bend, h), offset(a, bend, h), tint, grass ? band.grass : band.scrub)
}

/** Metres to the right of a section of the fence. */
const rightOf = (f: Section, p: Section) => (p.z - f.z) * f.dx - (p.x - f.x) * f.dz

/** How far a spray turned out of the fence line extends towards the road.
 * Half a turn further it is the extent away from the road. */
const reach = (w: number, h: number, turn: number) =>
  (w / 2) * Math.abs(Math.sin(turn)) + Math.max(0, -lean * h * Math.cos(turn))

/** Move a spray away from the road until it stands clear of the fence. */
function behind(f: Section, p: Section, w: number, h: number, turn: number) {
  return shift(p, 0, Math.max(0, reach(w, h, turn) + scrubGap - rightOf(f, p)))
}

/** Shoots from behind a closed panel, showing only their tips above it. */
function crest(g: Batch, f: Section, h: number, ground: Ground, random: () => number, paint: number[]) {
  const angle = Math.atan2(f.dz, f.dx)
  const root = shift(f, random() - 0.5, 0.75)
  root.y = f.y + h - 0.6
  g.bar({ ...root, y: ground(root.x, root.z) - 0.3 }, offset(root, 0, 0.3), 0.07, 0x5d5345)
  for (const k of [-1, 0, 1]) {
    const w = 0.85 + random() * 0.45,
      height = 0.8 + random() * 0.5,
      turn = k * (0.5 + random() * 0.4)
    const p = behind(f, shift(root, k * 0.45, 0, -random() * 0.15), w, height, turn)
    foliage(g, p, w, height, paint[Math.floor(random() * paint.length)], angle + turn)
  }
}

/** A shrub of several stems. Many small sprays at all heights keep it round. */
function thicket(g: Batch, f: Section, p: Section, h: number, random: () => number, paint: number[]) {
  const angle = Math.atan2(f.dz, f.dx)
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + random()
    const top = shift(p, Math.cos(a) * h * 0.24, Math.sin(a) * h * 0.2, h * (0.62 + random() * 0.14))
    g.bar(p, top, 0.075, 0x5d5345)
  }
  for (let i = 0; i < density.thicket; i++) {
    g.fine = i >= density.thicket - density.thicketFine
    const turn = i * 2.4 + random() * 0.4
    // Every third spray starts at the ground, the others fill the crown.
    const level = i % 3 ? 0.2 + 0.42 * random() : 0
    const r = h * 0.34 * Math.sqrt(random()) * (1 - level * 0.6)
    const w = 1.05 + random() * 0.55,
      height = Math.min(1.45, h * (1 - level)) * (0.8 + random() * 0.2)
    const q = behind(f, shift(p, Math.cos(turn) * r, Math.sin(turn) * r, h * level), w, height, turn)
    const depth = rightOf(f, q) + reach(w, height, turn + Math.PI)
    if (q.y + height < f.y - sight.foot * depth) continue
    foliage(g, q, w, height, paint[Math.floor(random() * paint.length)], angle + turn)
  }
  g.fine = false
}

export function verge(cells: Cells, course: Path, ground: Ground) {
  let random = seeded(6109)
  // Additions draw from their own sequence, so the rest stays where it was.
  const extra = seeded(20176)
  const pick = (paint: number[]) => paint[Math.floor(random() * paint.length)]
  const hedge = [0x84973e, 0x96a549, 0x71893e, 0xa2ad66, 0x657934]
  const scrub = [0x6d7a3c, 0x77803f, 0x5f7036, 0x7f8650, 0x566730]
  const herbs = [0x7f8a4a, 0x8a8c52, 0x737d42]
  const grass = [0xb6ac64, 0x97934a, 0xadac6b, 0x888841]
  for (const [from, to, h] of runs) {
    const n = Math.round((to - from) / 3.12)
    const panel = h > 1.8
    function edge(s: number) {
      const road = course.at(s)
      const p = shift(road, 0, fenceAt(s))
      p.y = Math.max(ground(p.x, p.z) + 0.035, road.y - (s < 20200 ? 0.34 : 0.88))
      return p
    }
    let a = edge(from)
    for (let i = 1; i <= n; i++) {
      const b = edge(from + ((to - from) * i) / n)
      const g = cells.at(a)
      fence(cells, a, b, h, i === n, ground)
      const centre = edge((a.distance + b.distance) / 2)
      const baseAngle = Math.atan2(centre.dz, centre.dx)
      // Break up the shadow at the foot of the fence. Most of the herbs
      // remain below the handrail and only the nearest tufts need drawing.
      g.fine = true
      for (let j = 0; j < 3; j++) {
        const p = shift(centre, j - 1 + random() * 0.48, -0.34 - random() * 0.08)
        p.y = ground(p.x, p.z) - 0.09
        if (centre.distance < 19588) p.y = Math.max(p.y, centre.y - 0.19)
        foliage(
          g,
          p,
          0.86 + random(),
          0.39 + random() * 0.62,
          pick(grass),
          baseAngle + (random() - 0.5) * 1.7,
          true,
        )
      }
      // Taller herbs in the joint below the closed panels. A single leafy
      // card reads as a flat green oval there, blades keep the panel visible.
      if (panel && random() < 0.58) {
        const p = shift(centre, random() - 0.5, -0.34)
        p.y = ground(p.x, p.z) - 0.09
        const w = 0.5 + random() * 0.4,
          height = 0.34 + random() * 0.4,
          paint = pick(herbs)
        for (const k of sides) foliage(g, p, w, height, paint, baseAngle + k * 0.45, true)
      }
      g.fine = false
      const narrow = centre.distance > 19477 && centre.distance < 19615
      const opening = narrow || (centre.distance > 20277 && centre.distance < 20339)
      const bank = shift(centre, 0, narrow ? 0.64 + random() * 0.19 : 0.87 + random() * 1.5)
      bank.y = ground(bank.x, bank.z) - 0.29
      const screen = panel || Math.sin(centre.distance * 0.075) + Math.sin(centre.distance * 0.17) > 0.26
      if (screen || random() < density.open) {
        const size = opening
          ? 0.74 + random() * 0.75
          : screen
            ? 2.12 + random() * 2.13
            : 0.95 + random() * 0.94
        // Behind a closed panel only what rises above it can be seen.
        const enclosed =
          panel && centre.distance > from + closedEnds.near && centre.distance < to - closedEnds.far
        for (let j = 0; j < density.sprays; j++) {
          const p = shift(bank, random() - 0.5, random() - 0.5, -random() * 0.44)
          const w = Math.min(size * (0.71 + random() * 0.62), sprayLimit.width)
          const height = Math.min(size * (0.55 + random() * 0.39), sprayLimit.height)
          const paint = pick(scrub)
          const turn = j * 2.39
          const q = behind(centre, shift(p, (j - 2) * 0.5), w, height, turn)
          q.y = ground(q.x, q.z) - 0.29
          if (narrow && lines.loop.project(q).separation < 1.68 + w / 2 + lean * height) continue
          const depth = rightOf(centre, q) + reach(w, height, turn + Math.PI)
          const above = q.y + height - centre.y
          if (above < (enclosed ? h - sight.panel * depth : -sight.foot * depth)) continue
          foliage(g, q, w, height, paint, baseAngle + turn)
        }
        if (enclosed && extra() < density.crest) crest(g, centre, h, ground, extra, scrub)
      }
      a = b
    }
  }

  // The young trees on the bank belong to the forest. Complete them with the
  // tall shrubs of the vegetation height map, see tools/gleisbogen/saum.py.
  for (const [x, z, h] of thickets) {
    const road = course.at(course.project({ x, z }).distance)
    const f = shift(road, 0, fenceAt(road.distance), -0.88)
    const p = { ...road, x, z, y: ground(x, z) - 0.2 }
    thicket(cells.at(p), f, p, h, extra, scrub)
  }

  // Resume the sequence behind the former stand-in trees, so that the far
  // side stays where it was.
  random = seeded(1063183973)

  // The far lip behind S1 is visible well above the near retaining wall.
  // Leave the houses and the crossing clear, and stagger a second layer
  // lower down between the two pairs of tracks.
  for (let d = 2; d < 621; d += 2.1 + random() * 2.9) {
    const p = lines.s1.at(d)
    const g = cells.at(p)
    const bank = shift(p, 0, 5.42 + random() * 1.18)
    bank.y = ground(bank.x, bank.z) - 0.45
    const size = 1.8 + random() * 2.8
    for (let i = 0; i < 4; i++) {
      const angle = Math.atan2(p.dz, p.dx) + i * 2.4
      foliage(g, bank, size * 1.25, size * (0.6 + random() * 0.47), pick(hedge), angle)
    }
    const toe = shift(lines.south.at(d), 0, 5.64 + random() * 0.8)
    if (lines.s2.project(toe).separation > 3.32) {
      toe.y = ground(toe.x, toe.z) - 0.28
      for (let j = 0; j < 3; j++)
        foliage(g, toe, 2.8, 1 + random() * 1.38, pick(hedge), Math.atan2(p.dz, p.dx) + j * 2.49)
    }
  }
}
