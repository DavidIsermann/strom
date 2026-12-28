import { amber, white as neutral } from '../riverlife/beacons'
import { type Frame, type Plan, type Yard, white } from './geometry'
import { Tile } from './paint'

type Point = { x: number; y: number; z: number }

// Gaps at gates and across roads. Follow the simulator alignment, including
// the eased bend at the terminal, rather than copying the original sharp kinks.
const fences: [firstX: number, lastX: number, offset: number, brick?: boolean][] = [
  [-4920, -5030, -6.8],
  [-5068, -5210, -7],
  [-5245, -5370, -6.6],
  [-5416, -5520, -6.2],
  [-5533, -5580, -6],
  [-5600, -5674, -5.7],
  [-5723, -5805, -6.5],
  [-5980, -6105, -6.3],
  [-6140, -6243, -6.4],
  [-6260, -6360, -6.1],
  [-6379, -6408, -6.6],
  [-6465, -6515, -6.6],
  [-6536, -6677, -6.7],
  [-6700, -6815, -6],
  [-6842, -6900, -6.6],
  [-7055, -7247, -6.9],
  [-7266, -7365, -6.65],
  [-7248, -7312, 6.3],
  [-7330, -7379, 6.2],
  [-7549, -7582, -6.5, true],
  [-7598, -7650, -6.5, true],
  [-7538, -7591, 6.1],
  [-7608, -7663, 6.1],
  [-7778, -7856, 7.9],
  [-7878, -7904, 7.9],
]

// Terminal boundary beside the bridge approach, traced from the orthophoto.
// Starts behind the lorry gate and turns down the access road to the harbour.
export const terminalFence: Plan[] = [
  [-7386.5, -12766.6],
  [-7403.6, -12754.4],
  [-7407, -12754.2],
  [-7411, -12757.4],
  [-7421.3, -12770.4],
  [-7449, -12803],
]

function spaced(corners: Plan[], step: number): Point[] {
  const line: Point[] = []
  for (let i = 1; i < corners.length; i++) {
    const [x, z] = corners[i - 1],
      [u, v] = corners[i]
    const n = Math.ceil(Math.hypot(u - x, v - z) / step)
    for (let j = i > 1 ? 1 : 0; j <= n; j++)
      line.push({ x: x + ((u - x) * j) / n, y: 0, z: z + ((v - z) * j) / n })
  }
  return line
}

function point(route: Point[], x: number) {
  return route.findIndex((p) => p.x <= x && p.x > x - 8 && p.z < -11300 && p.z > -12800)
}

// Short swan-neck brackets face the access roads. Mount only at existing
// fence posts and traffic islands, preserving the clear spans between them.
function bracket(f: Frame, x: number, z: number, side: number) {
  f.beam([x, -0.34, z], [x, 5.13, z], 0.096, 0x566268, 6)
  f.beam([x, 4.87, z], [x, 5.48, z + 0.89 * side], 0.085, 0x566268, 6)
  f.box(x, 5.49, z + 0.93 * side, 0.41, 0.19, 0.78, 0x354148)
  f.box(x, 5.35, z + 0.99 * side, 0.34, 0.09, 0.57, 0xe3e0cf)
  f.streetLamp(x, 5.35, z + 0.99 * side)
}

function fence(yard: Yard, line: Point[], offset: number, brick: boolean) {
  if (line.length < 2) return
  const side = Math.sign(offset) || 1
  const path = line.map((p, i): Plan => {
    const a = line[Math.max(i - 1, 0)],
      b = line[Math.min(i + 1, line.length - 1)]
    const dx = b.x - a.x,
      dz = b.z - a.z
    const scale = offset / (Math.hypot(dx, dz) || 1)
    return [p.x - dz * scale, p.z + dx * scale]
  })
  // Leave the Krefeld container terminal direction board unobstructed.
  const lightPost = line[0].x < -7050 && line[0].x > -7065 ? 16 : 1
  for (let i = 1; i < path.length; i++) {
    const [x, z] = path[i - 1],
      [u, v] = path[i]
    const len = Math.hypot(u - x, v - z)
    if (len < 0.1 || len > 10) continue
    const base = yard.ground(x, z),
      end = yard.ground(u, v)
    const f = yard.at(x, z, Math.atan2(v - z, u - x), base).lod(2)
    if (i === lightPost && Math.abs(offset) >= 6.1 && (x < -7050 || path.length > 22))
      bracket(f, 0, 0, -side)
    const diff = end - base,
      h = brick ? 2.45 : 2.26
    const tint = brick ? white : 0xb8b4a8,
      tile = brick ? Tile.Brick : Tile.Concrete
    const top = brick ? h : 0.28
    // Both sides are visible in the bends, without making the whole atlas double-sided.
    for (const s of [-1, 1]) {
      const a = s > 0 ? 0 : len,
        b = len - a,
        lo = s > 0 ? 0 : diff,
        hi = diff - lo
      f.quad(
        [a, lo - 0.42, 0.1 * s],
        [b, hi - 0.42, 0.1 * s],
        [b, hi + top, 0.1 * s],
        [a, lo + top, 0.1 * s],
        tint,
        tile,
        0.58,
      )
      if (!brick)
        f.quad([a, lo + 0.26, 0], [b, hi + 0.26, 0], [b, hi + h, 0], [a, lo + h, 0], white, Tile.Fence)
    }
    const y = brick ? top : h
    f.beam([0, y, 0], [len, y + diff, 0], brick ? 0.22 : 0.055, brick ? 0xa69b88 : 0x455754)
    f.box(0, h / 2, 0, brick ? 0.42 : 0.093, h + 0.33, brick ? 0.42 : 0.093, brick ? 0x71463a : 0x3b504b)
    if (i === 2 || i % 21 === 0) {
      const center = len / 2
      f.lod(3)
      f.wall(
        [center + 0.68 * side, -0.21 * side],
        [center - 0.68 * side, -0.21 * side],
        1.08,
        1.91,
        white,
        i === 2 ? Tile.Stop : Tile.Warning,
      )
    }
  }
}

function sign(yard: Yard, x: number, z: number, angle: number, tile: Tile) {
  const f = yard.at(x, z, angle).lod(2)
  f.box(0, 3.8, 0, 4.9, 2.32, 0.19, 0xa9a8a2)
  f.wall([-2.36, 0.1], [2.36, 0.1], 2.7, 4.91, white, tile)
  // Hooded downlights illuminate the painted panel, including the lettering.
  for (const u of [-1.28, 1.28]) {
    f.box(u, 5.08, 0.24, 0.63, 0.115, 0.59, 0x3e494e)
    f.box(u, 4.98, 0, 0.088, 0.29, 0.098, 0x677176)
    f.lens(u, 4.997, 0.39, neutral, 172, 0.61, 4.95)
  }
  for (const dx of [-1.65, 1.65]) f.box(dx, 2, 0, 0.145, 5.6, 0.145, 0x727978)
}

function yardGate(yard: Yard, x: number, z: number, angle: number) {
  const f = yard.at(x, z, angle).lod(2)
  bracket(f, -5.25, 0, 1)
  f.lens(-4.33, 1.76, 0, amber, 118, 0.57, 2.4)
  f.box(0, 1.13, 0, 9, 0.16, 0.17, white, Tile.Stripes)
  f.box(-4.3, 0.67, 0, 0.53, 1.56, 0.63, 0xe7a935)
  f.box(4.3, 0.46, 0, 0.24, 1.36, 0.24, 0x43515b)
  f.lod(3)
  f.box(-4.33, 1.61, 0, 0.31, 0.26, 0.31, 0xc25a19)
  f.box(-3.55, 0.61, 0.98, 0.14, 1.72, 0.14, 0x485763)
  f.box(-3.55, 1.42, 0.98, 0.44, 0.55, 0.31, 0xe7b545)
  f.box(-3.55, 1.42, 1.15, 0.28, 0.26, 0.04, 0x242e2e)
  for (const s of [-1, 1]) {
    f.box(s * 5.25, 0.04, 0, 1.05, 0.37, 4.38, 0xafa99e, Tile.Concrete)
    for (const k of [-1, 1]) {
      f.drum(s * 5.25, 0.19, k * 1.72, 0.14, 1.3, 0xba3f2a, 0.14, 6)
      f.drum(s * 5.25, 1.03, k * 1.72, 0.15, 0.23, white, 0.15, 6)
    }
  }
}

export function roadside(yard: Yard, route: Point[]) {
  const local = route.filter((p) => p.z < -11280 && p.z > -12850 && p.x < -4890 && p.x > -7970)
  for (const [from, to, offset, brick] of fences) {
    const a = point(local, from),
      b = point(local, to)
    if (a >= 0 && b > a) fence(yard, local.slice(a, b + 1), offset, !!brick)
  }
  fence(yard, spaced(terminalFence, 3.2), 0, false)
  yardGate(yard, -7321, -12783, -0.21)
  yardGate(yard, -7589, -12582, 2.44)
  yardGate(yard, -6125, -12214, -2.39)
  sign(yard, -5026, -11457, -0.85, Tile.Terminal)
  sign(yard, -7089, -12696, -1.09, Tile.Entry)
  sign(yard, -7302, -12790, -1.53, Tile.Terminal)
  sign(yard, -7624, -12588, -2.14, Tile.Warning)
  for (const [x, z] of [
    [-5422, -11616],
    [-6089, -12165],
    [-6394, -12422],
    [-6840, -12600],
    [-7262, -12807],
    [-7401, -12791],
    [-7532, -12926],
    [-7640, -12602],
    [-7869, -12927],
  ]) {
    const f = yard.at(x, z, 0.53).lod(1)
    f.beam([0, -1, 0], [0, 17, 0], 0.24, 0x717777, 6)
    f.box(0, 17, 0, 5, 0.24, 0.25, 0x505b5e)
    for (const j of [-2, -0.68, 0.68, 2]) {
      for (const side of [-1, 1]) f.lens(j, 17.4, side * 0.33, neutral, 546, 0.59, 23)
      f.box(j, 17.47, 0, 1.07, 0.91, 0.59, 0x565d60)
      f.lod(2).box(j, 17.47, 0, 0.87, 0.71, 0.62, 0xeee9d9)
      f.lod(1)
    }
  }
}
