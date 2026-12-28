import { InstancedMesh, Matrix4, Mesh } from 'three'
import { Path, mix, type Section } from '../world/path'
import { Batch, line, pos, shift, sides, type Ground, type Site } from './model'
import { letters } from './entrance'
import { service } from './train'
import survey from './survey.json'

const sleeperSpacing = 0.68
const railhead = 0.361
const rail = 0x9e9c94,
  oxide = 0x805f4d,
  zinc = 0x7f8882,
  canopy = 0x526362

function track(rows: number[][]) {
  return new Path(
    rows.map(([x, z, y]) => ({ x, y, z })),
    false,
  )
}

function permanentWay(g: Batch, path: Path, power: number) {
  const bed: [number, number][] = [
    [-2.08, -0.29],
    [-1.4, 0.087],
    [1.4, 0.087],
    [2.08, -0.29],
    [2.08, -1.78],
    [-2.08, -1.78],
  ]
  for (let i = 1; i < path.distances.length; i++) {
    const a = path.at(path.distances[i - 1]),
      b = path.at(path.distances[i])
    g.profile(a, b, bed, [0x72695e, 0x827565, 0x72695e, 0x605e51, 0x605e51, 0x605e51])
    for (const k of sides) {
      const d = k * 0.752
      g.box(a, b, d, 0.253, 0.057, 0.153, oxide)
      g.box(a, b, d, railhead - 0.028, 0.082, 0.056, rail)
    }
    if (power) {
      g.box(a, b, power * 1.215, 0.39, 0.093, 0.173, 0x465052)
      g.box(a, b, power * 1.215, 0.493, 0.215, 0.062, 0xa5aaa0)
    }
  }
}

function sleepers(site: Site, paths: Path[]) {
  // A single repeated tie, clipped to short range. Keep its top surface and sides only.
  const g = new Batch()
  const a = line(-0.125, 0.19, -1.32),
    b = line(0.125, 0.19, -1.32)
  g.quad(pos(a), pos(a, 2.64), pos(b, 2.64), pos(b), 0xaba699)
  for (const k of sides) {
    const c = k < 0 ? a : b
    const l = k < 0 ? 0 : 2.64,
      r = 2.64 - l
    g.quad(pos(c, l), pos(c, l, -0.117), pos(c, r, -0.117), pos(c, r), 0x817968)
  }
  const count = paths.reduce((sum, p) => sum + Math.floor(p.length / sleeperSpacing), 0)
  const ties = new InstancedMesh(g.build(), site.material, count)
  let index = 0
  const m = new Matrix4()
  for (const path of paths) {
    for (let n = 0; n < Math.floor(path.length / sleeperSpacing); n++) {
      const p = path.at((n + 0.5) * sleeperSpacing)
      m.makeRotationY(-Math.atan2(p.dz, p.dx)).setPosition(p.x, p.y, p.z)
      ties.setMatrixAt(index++, m)
    }
  }
  ties.computeBoundingSphere()
  site.add(ties, 'Betonschwellen', 289)
}

// Line 6109 is electrified from above. The two adjacent 6025 tracks use
// third rails and the exhibition siding has no power supply.
function overhead(site: Site, g: Batch, south: Path, north: Path, messe: boolean) {
  const center = site.center
  function inside(p: Section) {
    const s = (p.x - center.x) * center.dx + (p.z - center.z) * center.dz
    const d = (p.z - center.z) * center.dx - (p.x - center.x) * center.dz
    if (!messe) return d >= -48 && d <= 9 && Math.abs(s - d) < 52
    return (d >= -63 && d <= 7 && Math.abs(s) < 41) || (p.x > 1328 && p.x < 1366)
  }
  const contact = (f: Section) => pos(f, 0, inside(f) ? 5.31 : 5.68)
  const catenary = (f: Section, t: number) =>
    pos(f, 0, inside(f) ? 5.49 : 6.05 + 0.55 * (2 * t - 1) ** 2)
  const poles = [0]
  for (let s = 17; s < south.length - 7; s += 36) {
    const f = south.at(s)
    if (inside(f)) continue
    poles.push(s)
    const p = shift(f, 0, 3.37)
    g.block(p, 0, 3.79, 0.215, 0.209, 7.77, zinc)
    g.block(p, 0, 0.49, 0.59, 0.56, 1.08, 0x989588)
    g.block(p, -4.06, 6.85, 0.137, 8.52, 0.164, zinc)
    g.bar(pos(p, 0, 5.09), pos(p, -3.19, 6.85), 0.104, 0.118, zinc)
    for (const d of [0, -4.03]) {
      g.block(f, d, 6.64, 0.173, 0.17, 0.479, 0x4c534c)
      g.bar(pos(f, d, 5.65), pos(f, d + 1.76, 6.82), 0.068, 0.068, zinc)
    }
  }
  poles.push(south.length)
  for (const path of [south, north]) {
    let last = 0
    for (const station of poles.slice(1)) {
      const current =
        station === south.length ? path.length : path.project(south.position(station)).distance
      const n = Math.max(2, Math.ceil((current - last) / 8))
      for (let j = 0; j < n; j++) {
        const a = path.at(mix(last, current, j / n)),
          b = path.at(mix(last, current, (j + 1) / n))
        const wire = contact(a),
          support = catenary(a, j / n)
        g.bar(wire, contact(b), 0.028, 0.028, 0x494740)
        g.bar(support, catenary(b, (j + 1) / n), 0.029, 0.026, 0x45473e)
        g.bar(wire, support, 0.021, 0.022, 0x51534c)
      }
      last = current
    }
  }
}

function platform(site: Site, g: Batch, south: Path, north: Path, messe: boolean) {
  // Surveyed platform ends, edges offset from running rails for the swept vehicle envelope.
  const edge = messe ? survey.messePlatform : survey.heerPlatform
  const station = ([x, z]: number[]) => south.project({ x, z }).distance
  const start = station(edge[0]),
    end = station(edge.at(-1)!)
  const roofs = (messe ? [survey.westRoof, survey.eastRoof] : [survey.heerRoof]).map((ring) => {
    const ds = ring.map(station)
    return [Math.min(...ds), Math.max(...ds)]
  })
  function row(s: number) {
    const f = south.at(s),
      q = north.at(north.project(f).distance)
    const width = Math.hypot(f.x - q.x, f.z - q.z) - 3.4
    const y = railhead + 0.96
    const center = shift(f, 0, -1.7 - width / 2, y)
    return { f: center, w: width / 2 }
  }
  const count = Math.ceil((end - start) / 4.2)
  const at = (i: number) => row(mix(start, end, i / count))
  for (let i = 0; i < count; i++) {
    const a = at(i),
      b = at(i + 1)
    const base = ({ f, w }: ReturnType<typeof row>) => [
      pos(f, -w),
      pos(f, w),
      pos(f, w, -1.57),
      pos(f, -w, -1.57),
    ]
    g.sweep(base(a), base(b), [0x989588, 0x817968, 0x72695e, 0x817968], i === 0 || i === count - 1)
    for (const k of sides) {
      g.bar(
        pos(a.f, k * (a.w - 0.13), -0.081),
        pos(b.f, k * (b.w - 0.13), -0.081),
        0.279,
        0.18,
        0xcac7be,
      )
      g.bar(pos(a.f, k * (a.w - 0.71), 0.012), pos(b.f, k * (b.w - 0.71), 0.012), 0.25, 0.019, 0xddd8cc)
    }
    const s = mix(start, end, (i + 0.5) / count)
    if (!roofs.some(([a, b]) => s > a && s < b)) continue
    const roof = ({ f, w }: ReturnType<typeof row>, k: number) => [
      pos(f, -w - 0.453, 3.99 + k),
      pos(f, 0, 3.56 + k),
      pos(f, w + 0.453, 3.99 + k),
    ]
    for (let j = 0; j < 2; j++) {
      const ring = (r: ReturnType<typeof row>) => [
        roof(r, 0)[j],
        roof(r, 0)[j + 1],
        roof(r, -0.194)[j + 1],
        roof(r, -0.194)[j],
      ]
      g.sweep(ring(a), ring(b), [0x747877, canopy, 0xb0ada3, canopy], true)
    }
    if (i % 2 === 0) {
      const { f, w } = row(s)
      g.block(f, 0, 1.743, 0.207, 0.192, 3.46, canopy)
      for (const k of sides) {
        g.bar(pos(f, 0, 2.49), pos(f, k * (w - 0.2), 3.76), 0.121, 0.117, canopy)
        g.light.use('cabin', () => g.block(f, k * 1.8, 3.437, 2.02, 0.16, 0.069, 0xffefd0))
      }
      if (i % 4 === 0) {
        g.block(f, 0, 2.41, 3.08, 0.131, 0.58, 0x1d385d)
        for (const k of sides) {
          const face = { ...f, dx: f.dx * k, dz: f.dz * k }
          letters(g, shift(face, 0, -0.077, 2.42), messe ? 'MESSE SÜD' : 'HEERSTRASSE', 0.274, 0xf1f1e7)
        }
      } else {
        for (const k of sides) {
          g.block(f, k * 0.48, 0.496, 2.3, 0.486, 0.109, 0x87644b)
          g.block(f, k * 0.25, 0.74, 2.3, 0.085, 0.455, 0x896a54)
          for (const d of sides) g.block(shift(f, d * 0.83), k * 0.49, 0.246, 0.074, 0.29, 0.45, canopy)
        }
      }
    }
  }
}

export function railway(site: Site, messe: boolean, ground: Ground) {
  const data = messe
    ? [survey.messe1, survey.messe2, survey.messeSouth, survey.messeNorth, survey.siding]
    : [survey.heer1, survey.heer2, survey.heerSouth, survey.heerNorth]
  const paths = data.map(track)
  const g = new Batch()
  for (const [i, path] of paths.entries()) permanentWay(g, path, i === 0 ? 1 : i === 1 ? -1 : 0)
  overhead(site, g, paths[2], paths[3], messe)
  platform(site, g, paths[0], paths[1], messe)
  site.add(new Mesh(g.build(), site.material), 'Gleise, Bahnsteig und Fahrdraht', 420)
  sleepers(site, paths)
  if (messe) service(site, paths[0], railhead, ground)
}
