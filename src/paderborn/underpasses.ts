import * as T from 'three'
import type { Circuit } from '../world/course'
import { disposeGroup, StreetObjects, Surface } from '../world/geometry'
import { offset, type Section } from '../world/path'
import { overpasses } from './lake-crossings.json'
import type { Field } from './lakeField'
import { signposts } from './signs'

const concrete = 0xa39e92,
  kerb = 0xbfb8a9,
  steel = 0x677177
const minimumOpening = 2.98
const slab = 0.53

/** Each upper road stays on its own bearing. Even on the skew A 33 crossing,
 * the abutments must be beyond the last point where PB 1 cuts the deck. */
export function underpasses(course: Circuit, field: Field) {
  const root = new T.Group()
  root.name = 'Paderborn · Unterführungen'
  const objects = new StreetObjects()
  const soil = new Surface(6)
  for (const { at, bearing, height, width, name } of overpasses) {
    const centre = course.at(at)
    const rail = name === 'Sennebahn'
    const axis: Section = { ...centre, dx: Math.sin(bearing), dz: Math.cos(bearing) }
    let start = 0,
      end = 0,
      top = height
    const half = width / 2
    for (let d = -width - 10; d <= width + 10; d += 1) {
      const p = course.at(at + d)
      const dx = p.x - centre.x,
        dz = p.z - centre.z
      if (Math.abs(dx * axis.dz - dz * axis.dx) > half + 5) continue
      const u = dx * axis.dx + dz * axis.dz
      start = Math.min(start, u)
      end = Math.max(end, u)
      top = Math.max(top, p.y + minimumOpening + slab)
    }
    start -= 8.5
    end += 8.5
    // The skew crossing of both Dubelohstraße carriageways runs from
    // 0.9 to 28.2 m along the upper road, measured from the PB 1 axis.
    if (name === 'B 1 Nord') end = Math.max(end, 32.5)
    axis.y = top
    const point = (u: number, v: number, h = 0) => offset(axis, v, h, u)
    const length = end - start,
      middle = (start + end) / 2
    objects.box(point(middle, 0, -slab / 2), width, slab, length, bearing, concrete)
    objects.box(point(middle, 0, 0.015), width - 0.44, 0.05, length, bearing, rail ? 0x787263 : 0x565657)
    for (const side of [-1, 1]) {
      const edge = side * (half - 0.12)
      objects.box(point(middle, edge, 0.02), 0.38, 0.39, length + 0.12, bearing, kerb)
      for (let u = start; u <= end; u += 2.25)
        objects.box(point(u, edge, 0.66), 0.074, 1, 0.082, bearing, steel)
      for (const h of [0.61, 1.14])
        objects.box(point(middle, edge, h), 0.09, 0.09, length, bearing, steel)
      if (rail) {
        for (const r of [1.32, 2.77])
          objects.box(point(middle, side * r, 0.12), 0.085, 0.14, length, bearing, 0x4d4644)
      } else {
        objects.box(point(middle, side * (half - 0.7), 0.049), 0.12, 0.012, length, bearing, 0xf0eee3)
      }
      const u = side < 0 ? start : end
      const apron = point(u, 0)
      const base = Math.min(centre.y - 1.6, field.ground(apron.x, apron.z) - 1.4)
      const depth = top - base
      objects.box(point(u, 0, -depth / 2), width, depth, 1.4, bearing, concrete)
      objects.box(point(u, 0, -0.72), width + 0.45, 0.48, 2, bearing, kerb)
      // Close the embankment against the DGM1 surface on the outside.
      const rim = [
        point(u, -half),
        point(u, half),
        point(u + side * 22, half),
        point(u + side * 22, -half),
      ]
      for (let j = 2; j < 4; j++) rim[j].y = field.ground(rim[j].x, rim[j].z) - 0.25
      soil.quad(rim[0], rim[1], rim[2], rim[3], 0, 0, width, 22)
      for (const j of [0, 1]) {
        const a = rim[j],
          b = rim[3 - j]
        // The two ramps at Maspernplatz run parallel to Heierswall.
        // End those wing walls before the path doubles back.
        const flare = name === 'Heierswall' ? 2 : 9
        const c = point(u + side * 9, (j * 2 - 1) * (half + flare))
        c.y = field.ground(c.x, c.z) - 0.5
        soil.quad(a, b, c, { ...a, y: base }, 0, 0, 22, depth)
      }
    }
  }
  soil.build(root, new T.MeshStandardMaterial({ color: 0x7d884f, side: T.DoubleSide }), 'Böschungen')
  signposts(root, objects, course, field)
  objects.build(root, new T.MeshStandardMaterial({ roughness: 0.83 }))
  return {
    root,
    update() {},
    dispose() {
      disposeGroup(root)
    },
  }
}
