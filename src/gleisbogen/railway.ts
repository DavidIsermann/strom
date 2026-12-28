import { Path, mix, offset, type Section } from '../world/path'
import stations from '../havelbruecken/survey.json'
import { band } from './finish'
import { shift, sides, type Batch, type Cells, type Ground } from './mesh'
import tracks from './tracks.json'
import site from './site.json'

function line(rows: number[][]) {
  return new Path(
    rows.map(([x, z, y]) => ({ x, z, y })),
    false,
  )
}

export const lines = {
  s1: line(tracks.s1),
  s2: line(tracks.s2),
  south: line(tracks.south),
  north: line(tracks.north),
  exitSouth: line(tracks.exitSouth),
  exitNorth: line(tracks.exitNorth),
  yard: line(tracks.yard),
  loop: line(tracks.loop),
}

// Share the actual terminal frame of each bridge approach, not just the
// centre point. The outer rail on a curve would otherwise leave a hairline.
function frames(path: Path, start?: number[][], end?: number[][]) {
  const rows = path.distances.map((d) => path.at(d))
  if (start) {
    const prev = line(start)
    rows[0] = { ...prev.at(prev.length), distance: 0 }
  }
  if (end) rows[rows.length - 1] = { ...line(end).at(0), distance: path.length }
  return rows
}

function bed(cells: Cells, ground: Ground, rows: Section[], power: number, slab = false) {
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1],
      b = rows[i]
    // Coarse terrain can cover an entire approach. Keep the survey grade,
    // skip fully buried lengths and let the visible ends enter the bank.
    if ([a, b, shift(a, (b.distance - a.distance) / 2)].every((p) => ground(p.x, p.z) > p.y + 0.6))
      continue
    const g = cells.at(a)
    const deck = slab ? 0xb1aba1 : power ? 0xd7c9b9 : 0xbca48c
    g.strip(a, b, -1.4, 0.155, 1.4, 0.155, deck, band.ties, 2.72)
    for (const k of sides) {
      g.strip(a, b, k * 1.4, 0.155, k * 2.08, -0.29, slab ? 0x858280 : 0x72695e)
      // Continue downwards to the actual bank, including low fallback tiles.
      const toe = (p: Section) => {
        const q = offset(p, k * 2.39)
        q.y = Math.min(p.y - 0.52, ground(q.x, q.z) - 0.83)
        return q
      }
      g.quad(
        offset(a, k * 2.08, -0.29),
        offset(b, k * 2.08, -0.29),
        toe(b),
        toe(a),
        0x726856,
        band.stone,
        a.distance / 4,
        b.distance / 4,
      )
      // Rusty web and polished head. Rail and third-rail centres and caps
      // match the section in havelbruecken/railway.ts.
      const d = k * 0.752
      g.strip(a, b, d, 0.15, d, 0.354, 0x78523e)
      g.strip(a, b, d - 0.041, 0.361, d + 0.041, 0.361, power || slab ? 0xc3bdb0 : 0x9d816b)
    }
    if (power) {
      const d = power * 1.215
      g.strip(a, b, d, 0.22, d, 0.524, 0x465052)
      g.strip(a, b, d - 0.1075, 0.524, d + 0.1075, 0.524, 0xa5aaa0)
    }
  }
}

const iron = 0x5e7069,
  zinc = 0x87938b
function signal(g: Batch, f: Section, x: number, h: number, ground: Ground, gantry = false) {
  if (!gantry) {
    const q = offset(f, x)
    const foot = Math.min(-0.46, ground(q.x, q.z) - q.y - 0.36)
    g.block(f, x, (3.67 + foot) / 2, 0.17, 0.17, 3.67 - foot, iron)
    g.block(f, x, (0.72 + foot) / 2, 0.56, 0.58, 0.72 - foot, 0xa29d90)
    g.block(f, x, 2.04, 0.18, 0.26, 1.18, 0xd4d3bf)
    for (const i of [-1, 0, 1]) g.block(f, x, 2.04 + i * 0.4, 0.195, 0.265, 0.17, 0x3c3934)
  }
  g.block(f, x, h, 0.28, 1.02, 1.69, 0x222a28)
  g.block(f, x, h - 1.09, 0.16, 0.59, 0.22, 0xe5e2ce)
  g.block(f, x, h + 0.91, 0.42, 1.07, 0.08, 0x333735)
  const lens = shift(f, -0.232, x, h - 0.14)
  g.quad(
    offset(lens, -0.107, -0.107),
    offset(lens, 0.107, -0.107),
    offset(lens, 0.107, 0.107),
    offset(lens, -0.107, 0.107),
    0x51f591,
    band.lens,
  )
  g.fine = true
  for (const [d, dy, c] of [
    [-0.19, 0.43, 0x813e34],
    [0.19, 0.43, 0x464d44],
    [0, -0.14, 0x305440],
  ]) {
    g.block(shift(f, -0.17), x + d, h + dy, 0.11, 0.203, 0.203, c)
    g.block(shift(f, -0.23), x + d, h + dy + 0.149, 0.36, 0.33, 0.06, 0x121917)
  }
  g.fine = false
}

function girder(g: Batch, f: Section, x: number, ground: Ground) {
  const foot = offset(f, x)
  const depth = Math.max(0.65, f.y - ground(foot.x, foot.z) + 0.48)
  for (const d of [-0.155, 0.155]) g.block(f, x + d, 3.54, 0.166, 0.087, 8.52, iron)
  g.block(f, x, (0.96 - depth) / 2, 0.74, 0.72, 0.96 + depth, 0x9b9686)
  for (let j = 1; j <= 10; j++) {
    g.bar(offset(f, x - 0.15, j * 0.748), offset(f, x + 0.15, j * 0.748), 0.083, zinc)
  }
  g.fine = true
  g.block(f, x, 2.6, 0.19, 0.38, 0.72, 0xe0dcc5)
  for (const s of sides)
    for (const y of [2.46, 2.75]) g.block(shift(f, s * 0.101), x, y, 0.019, 0.19, 0.072, 0x383936)
  g.fine = false
}

function support(g: Batch, f: Section, gantry: boolean, ground: Ground) {
  girder(g, f, 3.23, ground)
  if (gantry) {
    girder(g, f, -7.28, ground)
    for (const y of [6.82, 7.66]) g.block(f, -2.025, y, 1.02, 10.5, 0.143, iron)
    for (let i = 0; i < 12; i++)
      for (const s of sides) {
        const d = 3.23 - i * 0.875
        g.bar(
          offset(f, d, i % 2 ? 6.82 : 7.66, s * 0.47),
          offset(f, d - 0.875, i % 2 ? 7.66 : 6.82, s * 0.47),
          0.094,
          iron,
        )
      }
    signal(g, f, 2.48, 5.99, ground, true)
    signal(g, { ...f, dx: -f.dx, dz: -f.dz }, 6.48, 5.99, ground, true)
  } else {
    g.block(f, -0.81, 6.91, 0.145, 8.57, 0.14, zinc)
    g.bar(offset(f, 3.23, 5.17), offset(f, -0.23, 6.91), 0.142, iron)
    g.bar(offset(f, 3.23, 7.67), offset(f, -4.75, 6.91), 0.074, iron)
  }
  for (const x of [0, -4.04]) {
    g.bar(offset(f, x, 5.68), offset(f, x + 1.83, 6.88), 0.09, zinc)
    g.block(f, x, 6.65, 0.18, 0.18, 0.48, 0x414639)
    g.fine = true
    for (const dy of [6.49, 6.6, 6.71, 6.82]) g.block(f, x, dy, 0.31, 0.31, 0.046, 0x393932)
    g.fine = false
  }
}

function wires(cells: Cells, path: Path, spans: number[], exit: boolean) {
  for (let i = 1; i < spans.length; i++) {
    const u = spans[i - 1],
      v = spans[i]
    const n = Math.max(2, Math.ceil((v - u) / 10))
    function pair(j: number) {
      const t = j / n
      const f = path.at(mix(u, v, t))
      const cave = exit ? f.distance : path.length - f.distance
      const depth = Math.max(0, 1 - cave / 25)
      return {
        f,
        low: offset(f, 0, 5.68 - 0.45 * depth),
        high: offset(f, 0, 6.05 + 0.55 * (2 * t - 1) ** 2 - 1.04 * depth),
      }
    }
    let a = pair(0)
    for (let j = 1; j <= n; j++) {
      const b = pair(j)
      const g = cells.at(a.f)
      g.bar(a.low, b.low, 0.036, 0x423e38)
      g.bar(a.high, b.high, 0.034, 0x3c413b)
      g.fine = true
      g.bar(a.low, a.high, 0.026, 0x50504a)
      g.fine = false
      a = b
    }
  }
}

function overhead(cells: Cells, ground: Ground, south: Path, north: Path, exit: boolean) {
  // Avoid disembodied wires above buried railway on a coarse terrain.
  const stations = exit
    ? [24, 62, 100]
    : [6, south.project({ x: site.signals[7][0], z: site.signals[7][1] }).distance]
  if (!exit) {
    for (let s = 82; s <= 622; s += 36) stations.push(s)
    stations.push(664, 696)
  }
  if (
    stations.some((s) => {
      const p = south.position(s)
      return ground(p.x, p.z) > p.y + 0.75
    })
  )
    return
  for (const s of stations) {
    const p = south.at(s)
    support(cells.at(p), p, !exit && s === stations[1], ground)
  }
  wires(cells, south, [0, ...stations, south.length], exit)
  wires(
    cells,
    north,
    [0, ...stations.map((s) => north.project(south.position(s)).distance), north.length],
    exit,
  )
  // The lower pair ends at two actual portals. A dark opening and retaining
  // cheeks keep the upper S-Bahn embankment intact between them.
  // The mapped tunnel mouths are oblique. Construct each jamb from its
  // own track endpoint, otherwise the rear wall spans the other live rail.
  const a = shift(south.at(exit ? 0 : south.length), 0, 3.04)
  const b = shift(north.at(exit ? 0 : north.length), 0, -3.04)
  const g = cells.at(a)
  const recess = exit ? -3.66 : 3.66
  g.quad(
    offset(a, 0, -0.45, recess),
    offset(b, 0, -0.45, recess),
    offset(b, 0, 6.1, recess),
    offset(a, 0, 6.1, recess),
    0x141812,
  )
  g.quad(
    offset(a, 0, 5.63),
    offset(b, 0, 5.63),
    offset(b, 0, 6.29),
    offset(a, 0, 6.29),
    0xbcb9ac,
    band.stone,
    0,
    3,
  )
  g.quad(
    offset(a, 0, 5.63),
    offset(b, 0, 5.63),
    offset(b, 0, 5.63, recess),
    offset(a, 0, 5.63, recess),
    0x64645b,
  )
  for (const p of [a, b]) {
    g.block(p, 0, 2.52, 1.02, 0.68, 7.55, 0x827f72)
    g.strip(p, shift(p, recess), 0, -0.45, 0, 5.63, 0x4c4941)
    const tail = shift(p, exit ? 13 : -13, p === a ? 1.22 : -1.22)
    g.quad(offset(p, 0, -1), offset(tail, 0, -1), offset(tail, 0, 1.45), offset(p, 0, 6.21), 0x878578)
  }
}

// The siding ends at the mapped buffer stop behind Heerstraße. Two
// turnout drives sit on the outside of its passing loop.
function yardEquipment(cells: Cells, ground: Ground) {
  const { yard, loop } = lines
  const p = yard.at(0)
  if (ground(p.x, p.z) < p.y + 0.26) {
    const g = cells.at(p)
    const stop = shift(p, -0.64)
    g.block(stop, 0, 1.31, 0.27, 2.58, 0.26, 0x603e31)
    for (const k of sides) {
      g.bar(offset(stop, k * 0.75, 1.3), offset(p, k * 0.75, -0.19, -2.02), 0.19, iron)
      g.block(stop, k * 0.75, 0.64, 0.18, 0.196, 1.39, iron)
      g.block(shift(stop, 0.148), k * 0.86, 1.31, 0.045, 0.36, 0.15, 0xe6dcc2)
    }
  }
  for (const s of [17, loop.length - 17]) {
    const f = loop.at(s)
    if (ground(f.x, f.z) > f.y + 0.29) continue
    const g = cells.at(f)
    const q = shift(f, 0, -2.14)
    const foot = ground(q.x, q.z)
    if (foot > f.y + 0.58) continue
    g.block(q, 0, 0.1, 1.67, 0.66, 0.42, 0x525850)
    g.block(q, 0, 0.34, 1.55, 0.62, 0.09, 0xb6b8a8)
    g.block(q, 0, 0.64, 0.11, 0.11, 0.56, iron)
    g.block(q, 0, 0.93, 0.35, 0.42, 0.42, 0x272b29)
    g.block(shift(q, -0.19), 0, 0.93, 0.035, 0.15, 0.29, 0xf6f0dc)
  }
}

export function railway(cells: Cells, ground: Ground) {
  const { s1, s2, south, north, exitSouth, exitNorth, yard, loop } = lines
  bed(cells, ground, frames(s1, stations.heer1, stations.messe1), 1)
  bed(cells, ground, frames(s2, stations.heer2, stations.messe2), -1)
  bed(cells, ground, frames(south, stations.heerSouth), 0, true)
  bed(cells, ground, frames(north, stations.heerNorth), 0, true)
  bed(cells, ground, frames(exitSouth, undefined, stations.messeSouth), 0, true)
  bed(cells, ground, frames(exitNorth, undefined, stations.messeNorth), 0, true)
  bed(cells, ground, frames(yard, undefined, stations.siding), 0)
  bed(cells, ground, frames(loop), 0)
  yardEquipment(cells, ground)
  overhead(cells, ground, south, north, false)
  overhead(cells, ground, exitSouth, exitNorth, true)
  for (const [x, z] of site.signals.slice(0, -1)) {
    const a = s1.project({ x, z }),
      b = s2.project({ x, z })
    const reverse = a.separation > b.separation
    const p = reverse ? s2.at(b.distance) : s1.at(a.distance)
    if (ground(p.x, p.z) > p.y + 0.5) continue
    if (reverse) {
      p.dx = -p.dx
      p.dz = -p.dz
    }
    signal(cells.at(p), p, 2.39, 4.09, ground)
  }
}
