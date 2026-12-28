import { Path, mix, offset } from '../world/path'
import { band } from './finish'
import { shift, sides, type Cells, type Ground } from './mesh'
import { lines } from './railway'
import site from './site.json'

const concrete = 0x9c9989,
  green = 0x47605b
export const crossing = new Path(
  site.bridge.map(([x, z]) => ({ x, z, y: 0 })),
  false,
)

// The Harbigstraße stub of Eichkamp ends on the east abutment. The
// crossing is modelled here because it never crosses the rider's path.
function bridge(cells: Cells, ground: Ground) {
  const west = crossing.at(0),
    east = crossing.at(crossing.length)
  const g = cells.at(east)
  west.y = Math.max(29.76, ground(west.x, west.z) + 0.16)
  east.y = Math.max(29.58, ground(east.x, east.z) + 0.16)
  function at(s: number) {
    return { ...crossing.at(s), y: mix(west.y, east.y, s / crossing.length) }
  }
  g.strip(west, east, -3, 0, 3, 0, 0x646466)
  g.strip(west, east, 3, 0.13, 4.96, 0.13, 0xb7af9f)
  g.strip(west, east, 3, 0, 3, 0.13, concrete)
  g.strip(west, east, -3, -0.67, 4.96, -0.67, 0x575955)
  for (const d of [-3, 4.96]) {
    const h = d < 0 ? 0 : 0.13
    g.strip(west, east, d, -0.68, d, h, concrete)
    cells.weave(west, east, d, h + 0.06, h + 1.15, green, 2.1)
    g.bar(offset(west, d, h + 1.18), offset(east, d, h + 1.18), 0.109, green)
    for (let i = 0; i <= 26; i++) {
      const p = at((i * crossing.length) / 26)
      g.bar(offset(p, d, h), offset(p, d, h + 1.2), 0.098, green)
    }
  }
  // Support pairs flank the two railway corridors at 16/20, 36/40 and 48 m.
  for (const s of [1, 27.5, 55.7, 62.2]) {
    const p = at(s)
    g.block(p, 1, -0.82, 1.56, 7.85, 0.54, 0x77786e)
    for (const d of [-1.62, 3.54]) {
      const foot = offset(p, d)
      const depth = Math.max(1, p.y - ground(foot.x, foot.z) + 0.92)
      g.block(p, d, -depth / 2, 1.17, 1.42, depth, concrete)
    }
  }
  // The simplified height field lacks the opposite road embankment.
  // Sink a short tapered approach into it rather than leave a floating deck.
  for (const k of sides) {
    const start = k < 0 ? west : east
    const reach = k < 0 ? 28 : 6
    const far = shift(start, k * reach)
    far.y = ground(far.x, far.z) + 0.04
    if (start.y - ground(start.x, start.z) < 0.35 && k > 0) continue
    g.strip(start, far, -3, 0, 3, 0, 0x646466)
    g.strip(start, far, 3, 0.13, 4.96, 0.13, 0xb7af9f)
    g.strip(start, far, 3, 0.13, 3, 0, concrete)
    for (const d of [-3, 4.96]) g.strip(start, far, d, d < 0 ? 0 : 0.13, d, -8, 0x807e71)
    g.block(start, 1, -4, 0.71, 7.95, 7.88, 0x858579)
  }
}

// Retaining walls keep the changing levels of the siding, S-Bahn crest
// and Fernbahn exit readable. Limit their height to the local bank.
function wall(cells: Cells, ground: Ground, points: number[][], yard: boolean) {
  const axis = new Path(
    points.map(([x, z]) => ({ x, z, y: 0 })),
    false,
  )
  const rail = yard ? lines.yard : lines.exitNorth
  const sections = axis.sections(4).map((p) => {
    const foot = rail.at(rail.project(p).distance)
    const toe = ground(p.x, p.z)
    const bank = offset(p, yard ? -3 : 3)
    const crown = ground(bank.x, bank.z)
    const base = Math.min(toe, foot.y)
    const y = Math.min(foot.y + 4.8, Math.max(toe, crown) + 0.29)
    return { f: { ...p, y }, base, draw: ground(foot.x, foot.z) < foot.y + 0.48 && y > base + 0.45 }
  })
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i]
    if (!a.draw || !b.draw) continue
    const g = cells.at(a.f)
    g.quad({ ...a.f, y: a.base - 1 }, { ...b.f, y: b.base - 1 }, b.f, a.f, 0x696963)
    g.strip(a.f, b.f, -0.08, -0.24, -0.08, 0.04, 0xb0aa99)
    g.strip(a.f, b.f, -0.08, 0.04, 0.45, 0.04, 0xa39f92)
    g.fine = true
    g.bar({ ...a.f, y: a.base - 0.45 }, a.f, 0.165, 0x464f4d)
    g.fine = false
  }
}

// Where 6109 drops below 6025 the metre grid resolves the ledge as a
// series of teeth. Face the steep sections, leaving the low slopes green.
function terrace(cells: Cells, ground: Ground) {
  const sections = lines.south.sections(8).map((p) => {
    const bank = offset(p, 5.77)
    const rise = Math.min(7.14, ground(bank.x, bank.z) - p.y + 0.19)
    const lip = shift(p, 0, 3.86, Math.max(0.18, rise))
    const buried = ground(p.x, p.z) > p.y + 0.38
    return { lip, low: { ...lip, y: Math.min(p.y, ground(lip.x, lip.z)) - 0.92 }, rise, buried }
  })
  for (let i = 1; i < sections.length - 1; i++) {
    const a = sections[i - 1],
      b = sections[i]
    if (a.buried || b.buried || Math.max(a.rise, b.rise) < 1.05) continue
    const g = cells.at(a.lip)
    g.quad(a.low, b.low, b.lip, a.lip, 0x82766a, band.stone, 0, 3)
    g.strip(a.lip, b.lip, -0.07, -0.18, -0.07, 0.03, 0xbeb9a9)
    g.strip(a.lip, b.lip, -0.07, 0.03, 0.36, 0.03, 0xb2ab96)
    g.strip(a.lip, b.lip, 0.36, 0.03, 1.99, -0.24, 0x827d61)
    g.fine = true
    g.bar(offset(a.lip, -0.048, -0.16), a.low, 0.14, 0x625e52)
    g.fine = false
  }
}

export function structures(cells: Cells, ground: Ground) {
  bridge(cells, ground)
  terrace(cells, ground)
  wall(cells, ground, site.wall, true)
  wall(cells, ground, site.wing.slice().reverse(), false)
}
