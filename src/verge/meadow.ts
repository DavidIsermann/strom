import { clamp, seeded, tangent, type XYZ } from '../world/path'
import survey from './meadows.csv?raw'

export type Ground = (x: number, z: number) => number
export type Exclusion = { x: number; z: number; radius: number }
type Line = readonly XYZ[]
export type Geography = {
  route: Line
  sharedAxis?: Line
  eastBank: Line
  westBank: Line
  basins?: readonly Line[]
  bridges: readonly { points: Line }[]
  spans?: readonly { from: number; to: number }[]
}

type Band = {
  side: number
  inner: number
  outer: number
}
export type Strip = Band & {
  index: number
  from: number
  to: number
  straw: number
  before?: Band[]
  after?: Band[]
}

// The strips refer to indices on the surveyed path. Never transplant them to
// a different alignment, even if it happens to have the same number of knots.
export function strips(geography: Geography): Strip[] {
  const { route, sharedAxis, eastBank, westBank, basins, bridges, spans } = geography
  let checksum = 0
  function add(x: number, z: number) {
    checksum = (31 * checksum + Math.round(100 * x)) >>> 0
    checksum = (31 * checksum + Math.round(100 * z)) >>> 0
  }
  for (const line of [
    route,
    sharedAxis ?? [],
    eastBank,
    westBank,
    ...(basins ?? []),
    ...bridges.map((b) => b.points),
  ]) {
    for (const { x, z } of line) add(x, z)
  }
  for (const span of spans ?? []) add(span.from, span.to)
  const result: Strip[] = []
  const entries = new Map<number, Band[]>()
  const exits = new Map<number, Band[]>()
  function addBand(sections: Map<number, Band[]>, at: number, band: Band) {
    const row = sections.get(at)
    if (row) row.push(band)
    else sections.set(at, [band])
  }
  let active = false
  for (const row of survey.trim().split('\n')) {
    const [first, end, a, b, tone] = row.split(',').map(Number)
    if (a === undefined) {
      if (active) break
      active = first === route.length && end === checksum
    } else if (active) {
      const inner = Math.max(sharedAxis ? 2.15 : 2.85, Math.min(Math.abs(a), Math.abs(b)) * 0.5)
      const outer = Math.max(Math.abs(a), Math.abs(b)) * 0.5
      if (inner >= outer) continue
      const band = { side: Math.sign(a), inner, outer }
      for (let index = Math.floor(first); index < end; index++) {
        const from = Math.max(0, first - index)
        const to = Math.min(1, end - index)
        addBand(entries, index + from, band)
        addBand(exits, (index + to) % route.length, band)
        result.push({ index, from, to, ...band, straw: tone / 3 })
      }
    }
  }
  // Feather the ends of the meadow, never the internal 4 m seams.
  for (const strip of result) {
    strip.before = exits.get(strip.index + strip.from)
    strip.after = entries.get((strip.index + strip.to) % route.length)
  }
  return result
}

function edgeDistance(band: Band, d: number) {
  // Keep a continuous low cut at the road. Taper around other land uses.
  return Math.min(d - band.inner + Math.max(0, 3.85 - band.inner) * 2.4, band.outer - d)
}

// Distance to a gap in the next cross section. Eases partial steps in
// the survey as well as a whole field ending beside a driveway.
function clearance(row: Band[] | undefined, side: number, d: number) {
  if (row)
    for (const band of row) {
      if (side === band.side && band.inner < d && d < band.outer) return edgeDistance(band, d)
    }
  return 0
}

// Continuous world-space patches, shared by both sides of each 4 m seam.
function lattice(x: number, z: number) {
  let n = Math.imul(x, 73856093) ^ Math.imul(z, 19349663)
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z)
  const a = x - i,
    b = z - j
  const u = a * a * (3 - 2 * a),
    v = b * b * (3 - 2 * b)
  return (
    (lattice(i, j) * (1 - u) + lattice(i + 1, j) * u) * (1 - v) +
    (lattice(i, j + 1) * (1 - u) + lattice(i + 1, j + 1) * u) * v
  )
}

// Three vec4s per clump: origin/height, rotation with width/ground gradient,
// straw fraction/brightness/flower colour/relative viewing distance.
export const stride = 12
export const radius = 0.45
// As for north trees, clear 3 m around custom building plots.
const setback = 3

export function scatter(
  route: readonly XYZ[],
  strip: Strip,
  ground: Ground,
  exclusions: readonly Exclusion[],
) {
  const { index, side, inner, outer, from, to, straw } = strip
  const a = route[index],
    b = route[(index + 1) % route.length]
  const u = tangent(route.at(index - 1)!, b)
  const v = tangent(a, route[(index + 2) % route.length])
  const random = seeded(
    Math.imul(1664525, index + 1) ^ Math.imul(2909, side * outer * 2) ^ (from * 65536),
  )
  const nearby = exclusions.filter(
    (p) => (p.x - a.x) ** 2 + (p.z - a.z) ** 2 < (p.radius + setback + 17) ** 2,
  )
  const park = a.x > -1800 && a.z < -2250
  const data: number[] = []
  // One jittered root per small patch keeps the short sward continuous.
  // Let growth change the canopy height instead of cutting holes in it.
  const rows = Math.round(14 * (to - from))
  const columns = Math.max(1, Math.round(3.35 * (outer - inner)))
  for (let i = 0; i < rows * columns; i++) {
    // Always consume the same random numbers. A new exclusion or a flooded
    // site must not move any of the neighbouring plants.
    const t = from + ((to - from) * (Math.floor(i / columns) + 0.06 + 0.88 * random())) / rows,
      d = inner + ((outer - inner) * ((i % columns) + 0.06 + 0.88 * random())) / columns
    const chance = random(),
      height = random(),
      angle = random() * Math.PI * 2
    const scale = random(),
      phase = random(),
      colour = random(),
      bloom = random()
    const x = a.x + (b.x - a.x) * t - side * d * (u.dz + (v.dz - u.dz) * t)
    const z = a.z + (b.z - a.z) * t + side * d * (u.dx + (v.dx - u.dx) * t)
    const bank = noise(x * 0.17, z * 0.17)
    const patch = noise(x * 0.78 + z * 0.34, z * 0.61 - x * 0.26)
    const growth = bank * 0.47 + patch * 0.53
    const fringe = clamp((11.6 - d + 3.2 * (growth - 0.5)) / 6.2, 0, 1)
    if (chance > fringe) continue
    const edge = Math.min(
      edgeDistance(strip, d),
      (t - from) * 4 + clearance(strip.before, side, d),
      (to - t) * 4 + clearance(strip.after, side, d),
    )
    const taper = clamp(edge / (1.7 + 1.65 * (0.5 - patch)), 0, 1)
    if (chance > taper + 0.06) continue
    if (nearby.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 <= (p.radius + setback) ** 2)) continue
    const y = ground(x, z)
    if (!Number.isFinite(y) || y < 0.65) continue
    // Drape the base on the actual triangle slope, including on the flanks
    // of the levees. Reject walls, steps and sharp changes in slope.
    const l = ground(x - 0.2, z),
      r = ground(x + 0.2, z)
    const f = ground(x, z - 0.2),
      k = ground(x, z + 0.2)
    const gx = (r - l) / 0.4,
      gz = (k - f) / 0.4
    if (!(gx * gx + gz * gz < 0.62 && Math.max(Math.abs(l + r - 2 * y), Math.abs(f + k - 2 * y)) < 0.09))
      continue
    const dry = clamp(straw * 0.62 + (0.5 - bank) * 0.52 + 0.27 * colour, 0, 1)
    const width = 0.97 + scale * 0.14
    const margin = Math.min((d - inner) / (0.95 + 2.1 * bank), (outer - d) / 1.55, taper, fringe)
    const cut = margin * margin * (3 - 2 * margin)
    const h =
      (0.128 + growth * (0.067 + 0.33 * cut)) *
      (0.78 + 0.44 * height) *
      (park ? 0.74 : 1) *
      (0.43 + 0.57 * taper)
    const flowers = noise(x * 0.38 + 50, z * 0.38)
    const petal = bloom < Math.max(0, flowers - 0.54) * 0.27 ? 0.1 + 0.9 * bank : 0
    data.push(
      x,
      y,
      z,
      h,
      width * Math.cos(angle),
      width * Math.sin(angle),
      gx,
      gz,
      dry,
      0.79 + 0.27 * colour + 0.35 * (patch - 0.5),
      petal,
      petal ? 0.62 + 0.38 * phase : 0.215 + 0.785 * phase ** 2.65,
    )
  }
  return new Float32Array(data)
}
