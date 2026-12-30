import * as T from 'three'
import { lights, overpasses } from './lake-crossings.json'
import { surfaceAt } from '../paderborn-course/seentour'
import type { Circuit } from '../world/course'
import { bakedSurface, bakedVariants, disposeGroup, StreetObjects, Surface } from '../world/geometry'
import { offset, seeded, type XYZ } from '../world/path'
import { grain } from './terrainTile'
import { crossSection, FLARE } from './lakeLife/lanes'
import { profiles, openings, crossings } from './lakeLife/sites.json'

// Ground-level strips on the far shore occupy less than a pixel in height.
// Cull complete sections together, so no kerb disappears ahead of its pavement.
const ROAD_REACH = 1250
const SECTION_BANDS = 384

// Sixteen transverse boards per 2.56 m. Reuse the grain texture and
// filter the seams with its mipmaps rather than drawing raised edges.
function timber() {
  const map = grain(428, 0.19)
  const { width } = map.image
  const data = map.image.data!
  const random = seeded(728)
  for (let board = 0; board < 16; board++) {
    const tone = 0.8 + random() * 0.2
    for (let row = 0; row < 16; row++) {
      const shade = row === 0 ? 0.32 : tone * (0.92 + 0.08 * random())
      for (let x = 0; x < width; x++) {
        const i = ((board * 16 + row) * width + x) * 4
        data[i] = data[i + 1] = data[i + 2] = data[i] * shade
      }
    }
  }
  return new T.MeshStandardMaterial({
    color: 0xbc9972,
    map,
    roughness: 0.88,
    side: T.DoubleSide,
    vertexColors: true,
  })
}

/** The riding line, finish and oncoming bikes share the same level four-metre strip.
 * Side roads, footways and kerbs begin outside this strip. */
export function createLakeRoad(course: Circuit, manager?: T.LoadingManager) {
  const root = new T.Group()
  root.name = 'Paderborn · Fahrbahn'
  const asphalt = bakedSurface('asphalt', 0.23, manager, 0xc3c5c6)
  const [paving, slabs] = bakedVariants('setts', manager, [0.25, 0xddd5ce], [0.16, 0xfff8eb])
  const granite = new T.MeshStandardMaterial({
    color: 0xaca89e,
    vertexColors: true,
    map: grain(919, 0.3),
    side: T.DoubleSide,
    roughness: 0.9,
  })
  const white = new T.MeshStandardMaterial({ color: 0xe6e1d3, side: T.DoubleSide, roughness: 0.9 })
  const gravel = new T.MeshStandardMaterial({
    color: 0xb1a68b,
    map: grain(117, 0.67),
    side: T.DoubleSide,
    vertexColors: true,
  })
  for (const mat of [asphalt, paving, slabs, granite, white, gravel]) mat.userData.roadLight = true
  const boards = timber()
  boards.userData.roadLight = true
  // The posts start exactly at each surveyed end. Split the strip there too,
  // so even the first and last post of a bridge stand on its deck.
  const bands = course.sections(1.75, 3.8)
  for (const { from, to } of course.geography.spans) bands.push(course.at(from, 3.8), course.at(to, 3.8))
  const split = (s: number) => {
    if (s > 0 && s < course.length) bands.push(course.at(s, 3.8))
  }
  for (const [s, , , line] of profiles) {
    split(s)
    if (line) {
      const end = profiles.find(([start]) => start > s)![0]
      for (let d = Math.ceil(s / 9) * 9; d < end; d += 9) {
        split(d)
        split(d + 3)
      }
    }
  }
  for (const [, a, b] of openings) for (const d of [a - FLARE, a, b, b + FLARE]) split(d)
  for (const [a, b] of crossings) {
    split(a - FLARE)
    for (let d = a; d <= b; d += 0.5) split(d)
    split(b + FLARE)
  }
  bands.sort((a, b) => a.distance - b.distance)
  const edges = bands.map((p) => crossSection(p.distance))
  const sections: { meshes: T.Object3D[]; bounds: T.Sphere }[] = []
  for (let from = 0; from < bands.length - 1; from += SECTION_BANDS) {
    const road = new Surface(4),
      stones = new Surface(3),
      verge = new Surface(4),
      wood = new Surface(2.56),
      walk = new Surface(1.6),
      kerbs = new Surface(1.5),
      paint = new Surface()
    for (let i = from; i < Math.min(from + SECTION_BANDS, bands.length - 1); i++) {
      const a = bands[i],
        b = bands[i + 1],
        s = (a.distance + b.distance) / 2
      const bridge = course.viaduct(s)
      if (b.distance - a.distance < 1e-6) continue
      const profile = crossSection(s)
      const kind = surfaceAt(s)
      const paved = kind === 'paving'
      const lane =
        profile.crossing && !bridge
          ? road
          : kind === 'wood'
            ? wood
            : paved
              ? stones
              : kind === 'gravel'
                ? verge
                : road
      // Short transverse intervals keep the road level through banked S-bends.
      lane.strip(a, b, -2, 0)
      lane.strip(a, b, 0, 2)
      if (bridge) {
        stones.strip(a, b, 3.8, -3.8, -0.36, -0.36, 0.5)
        for (const p of [a, b]) {
          if (course.viaduct(p.distance - 0.01) && course.viaduct(p.distance + 0.01)) continue
          stones.vertical(
            offset(p, -3.8),
            offset(p, -3.8, -0.36),
            offset(p, 3.8, -0.36),
            offset(p, 3.8),
            0,
            7.6,
            0.66,
          )
        }
        for (const r of [-3.8, 3.8])
          stones.vertical(
            offset(a, r),
            offset(a, r, -0.36),
            offset(b, r, -0.36),
            offset(b, r),
            a.distance,
            b.distance,
            0.6,
          )
      }
      for (const key of ['left', 'right'] as const) {
        const sign = key === 'left' ? -1 : 1
        if (bridge) {
          const deck = kind === 'wood' ? wood : stones
          deck.strip(a, b, sign * 2, sign * 3.8, 0, 0, 1, 0.79)
          deck.strip(a, b, sign * 3.8, sign * 4.07, 0, -0.22, 0.75, 0.49)
          continue
        }
        const p = edges[i][key],
          q = edges[i + 1][key]
        const mid = profile[key]
        // The mouths of the side roads open independently, including on
        // bends. Their asphalt takes the place of the gutter and kerb.
        const band = (
          surface: Surface,
          u: number,
          v: number,
          w: number,
          x: number,
          low = 0,
          high = low,
          light = 1,
          end = light,
          lowB = low,
          highB = high,
        ) => {
          if (v - u + x - w < 0.001) return
          surface.quad(
            offset(a, sign * u, low),
            offset(a, sign * v, high),
            offset(b, sign * x, highB),
            offset(b, sign * w, lowB),
            sign * u,
            a.distance,
            (sign * (v - u + x - w)) / 2,
            b.distance - a.distance,
            light,
            end,
          )
        }
        band(mid.flare ? road : lane, 2, p.lane, 2, q.lane)
        if (mid.kerb) {
          const g = Math.min(0.21, (p.rim - p.lane) * 0.45)
          const h = Math.min(0.21, (q.rim - q.lane) * 0.45)
          band(kerbs, p.lane, p.lane + g, q.lane, q.lane + h, 0, 0, 0.51, 0.65)
          band(kerbs, p.lane + g, p.lane + 1.7 * g, q.lane + h, q.lane + 1.7 * h, 0, 0.005, 1.14, 1.08)
          band(
            walk,
            p.lane + 1.7 * g,
            p.rim,
            q.lane + 1.7 * h,
            q.rim,
            0.005,
            p.drop,
            0.9,
            1,
            0.005,
            q.drop,
          )
        } else {
          band(mid.paved ? walk : verge, p.lane, p.rim, q.lane, q.rim, 0, p.drop, 1, 0.76, 0, q.drop)
        }
        band(
          mid.kerb || mid.paved ? walk : verge,
          p.rim,
          p.rim + 0.27,
          q.rim,
          q.rim + 0.27,
          p.drop,
          -0.22,
          0.76,
          0.52,
          q.drop,
          -0.22,
        )
        if (profile.crossing && Math.floor(s * 2) % 2 === 0)
          paint.strip(a, b, sign * 1.76, sign * 1.98, 0.006)
      }
      if (!bridge && profile.marked && s % 9 < 3) paint.strip(a, b, -0.76, -0.64, 0.006)
    }
    const start = root.children.length
    walk.build(root, slabs, 'Gehweg')
    kerbs.build(root, granite, 'Bordstein und Rinne')
    paint.build(root, white, 'Markierungen')
    road.build(root, asphalt, 'Asphalt')
    wood.build(root, boards, 'Holzbohlen')
    stones.build(root, paving, 'Pflaster')
    verge.build(root, gravel, 'Bankett')
    const meshes = root.children.slice(start)
    const bounds = new T.Sphere()
    for (const mesh of meshes) if (mesh instanceof T.Mesh) bounds.union(mesh.geometry.boundingSphere!)
    sections.push({ meshes, bounds })
  }
  return {
    root,
    update(x: number, z: number) {
      for (const {
        meshes,
        bounds: { center, radius },
      } of sections) {
        const visible = (center.x - x) ** 2 + (center.z - z) ** 2 <= (ROAD_REACH + radius) ** 2
        for (const mesh of meshes) mesh.visible = visible
      }
    },
    dispose() {
      disposeGroup(root)
    },
  }
}

/** Surveyed lamps and bridge railings on the lake loop. */
export function streetLights(course: Circuit, ground?: (x: number, z: number) => number) {
  const root = new T.Group()
  root.name = 'Paderborn · Straßenlaternen und Brückengeländer'
  const poles = new StreetObjects()
  const lamps: XYZ[] = []
  for (const [s, lateral] of lights) {
    const p = course.at(s)
    const dir = Math.sign(lateral)
    const angle = Math.atan2(p.dx, p.dz)
    if (course.viaduct(s)) continue
    if (overpasses.some(({ at, width }) => Math.abs(s - at) < width / 2 + 6)) continue

    const side = lateral / 10
    const foot = offset(p, side, -0.55)
    if (ground) foot.y = Math.min(foot.y, ground(foot.x, foot.z) - 0.3)
    poles.beam(foot, offset(p, side, 5.75), 0.064, 0x44494a)
    poles.beam(offset(p, side, 5.5), offset(p, side - dir * 1.19, 5.87), 0.049, 0x414446)
    poles.box(offset(p, side - dir * 1.39, 5.85), 0.86, 0.13, 0.32, angle, 0x363f40)
    poles.box(offset(p, side - dir * 1.39, 5.77), 0.74, 0.043, 0.25, angle, 0xffefcf)
    lamps.push(offset(p, side - dir * 1.39, 5.72))
  }
  for (const { from, to } of course.geography.spans) {
    const n = Math.ceil((to - from) / 2)
    for (const r of [-3.6, 3.6])
      for (let i = 0; i < n; i++) {
        const a = course.at(from + ((to - from) * i) / n),
          b = course.at(from + ((to - from) * (i + 1)) / n)
        poles.beam(offset(a, r, -0.23), offset(a, r, 1.14), 0.045, 0x475358, false)
        for (const h of [0.31, 0.72, 1.12])
          poles.beam(offset(a, r, h), offset(b, r, h), h === 1.12 ? 0.055 : 0.023, 0x5b6568)
        if (i === n - 1) poles.beam(offset(b, r, -0.23), offset(b, r, 1.14), 0.045, 0x475358, false)
      }
  }
  poles.build(root, new T.MeshStandardMaterial({ roughness: 0.7 }))
  return {
    root,
    lamps,
    update() {},
    dispose() {
      disposeGroup(root)
    },
  }
}
