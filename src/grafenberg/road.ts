import { clearOfTracks, shelterClearOfTracks } from './trackClearance'
import * as T from 'three'
import { lamps as lights } from './lights.json'
import { surfaceAt } from '../grafenberg-course'
import { surfaces } from '../grafenberg-course/route.json'
import type { Circuit } from '../world/course'
import { bakedSurface, disposeGroup, StreetObjects, Surface } from '../world/geometry'
import { clamp, mix, offset, type XYZ } from '../world/path'
import { sections, crossings } from './streets.json'
import { createField } from './field'
import { grain } from './terrain'

const panelLength = 1.75
// Same single-carriageway limit as tools/grafenberg/streets.py. Longer
// continuous openings can be parallel roads, e.g. beside the tram stops.
const mouthWidth = 16
// April orthophoto, UTM 350795 / 5679602. The route follows the
// cycleway along the north edge of Bergische Landstraße. A separate
// parallel carriageway continues left past the red crossing.
function parallelLane(s: number) {
  return Math.max(0, Math.min(1, (s - 11424) / 10, (11507 - s) / 10))
}

// Flush right edge alongside the Benderstraße tram stops.
const atStop = (s: number, sign: number) =>
  sign > 0 && ((s >= 8383 && s < 8468) || (s >= 8651 && s < 8728))

function urban(s: number) {
  return (
    s < 1280 ||
    (s > 1780 && s < 5065) ||
    (s > 7860 && s < 10715) ||
    (s > 14380 && s < 15660) ||
    s > 20450
  )
}

/** Last change at or before this station. Left and right widths are independent
 * because the riding line sits to the right of the OSM centreline. */
export function profile(station: number) {
  let lo = 0,
    hi = sections.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (sections[mid][0] <= station) lo = mid
    else hi = mid
  }
  // DOP 349/5678: the two narrow driveways do not interrupt the
  // pavement on the opposite side. Keep the kerb clear of both tracks.
  if (station >= 8339 && station < 8374)
    return [8339, 39, 36, 17, station >= 8346 && station < 8355 ? -1 : 17, 0]
  return sections[lo]
}

// The opposite edge may change several times beside a single entrance.
// Count its full mapped length on this side, before sampling road panels.
function entrances(col: number) {
  const short = new Set<number[]>()
  for (let i = 0; i < sections.length; i++) {
    if (sections[i][col] >= 0) continue
    const first = i
    while (sections[i + 1]?.[col] < 0) i++
    if (i + 1 < sections.length && sections[i + 1][0] - sections[first][0] <= mouthWidth)
      for (let k = first; k <= i; k++) short.add(sections[k])
  }
  return short
}

// A short paved island or one or two asphalt carriageways crossing a
// paved path. Length is a model estimate, not a survey of the shoulders.
function surfaceRuns(course: Circuit) {
  const starts = surfaces.map(([index]) => course.distances[index])
  const kinds = starts.map(surfaceAt)
  return starts.map((from, i) => {
    const to = starts[i + 1] ?? course.length
    const kind = kinds[i]
    const island = kind === 'paving' && to - from <= mouthWidth
    const crossing =
      kind === 'asphalt' &&
      to - from <= 2 * mouthWidth &&
      kinds[i - 1] === 'paving' &&
      kinds[i + 1] === 'paving'
    return { from, to, kind, join: island || crossing }
  })
}

function between(a: XYZ, b: XYZ, t: number) {
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), z: mix(a.z, b.z, t) }
}

// Surface.quad uses the diagonal a–c. Split both axes at the same
// fraction so the sub-quads keep that diagonal and the original heights
// even on a twisted panel. No cuts on an unchanged shoulder or kerb.
function panel(start: number, end: number, seam: number) {
  return (
    first: Surface,
    last: Surface,
    a: XYZ,
    b: XYZ,
    c: XYZ,
    d: XYZ,
    u: number,
    width: number,
    tint = 1,
  ) => {
    if (first === last) {
      first.quad(a, b, c, d, u, start, width, end - start, tint)
      return
    }
    const t = (seam - start) / (end - start)
    const p = between(a, b, t),
      q = between(d, c, t)
    const l = between(a, d, t),
      m = between(a, c, t),
      r = between(b, c, t)
    const w = width * t
    first.quad(a, p, m, l, u, start, w, seam - start, tint)
    first.quad(p, b, r, m, u + w, start, width - w, seam - start, tint)
    last.quad(l, m, q, d, u, seam, w, end - seam, tint)
    last.quad(m, r, c, q, u + w, seam, width - w, end - seam, tint)
  }
}

/** The riding line, finish and oncoming bikes share the same level four-metre strip.
 * Beyond it the material changes from paving to a gravel verge outside town. */
export function createHillRoad(
  course: Circuit,
  manager?: T.LoadingManager,
  ground = createField(course).ground,
) {
  const root = new T.Group()
  root.name = 'Grafenberg · Fahrbahn'
  const asphalt = bakedSurface('asphalt', 0.23, manager, 0xc3c5c6)
  const paving = bakedSurface('setts', 0.25, manager, 0xddd5ce)
  const gravel = new T.MeshStandardMaterial({
    color: 0xb1a68b,
    map: grain(117, 0.67),
    side: T.DoubleSide,
    vertexColors: true,
  })
  const edge = new T.MeshStandardMaterial({ color: 0xeee9d9, side: T.DoubleSide, roughness: 0.9 })
  for (const mat of [asphalt, paving, gravel, edge]) mat.userData.roadLight = true
  // The posts start exactly at each surveyed end. Split the strip there too,
  // so even the first and last post of a bridge stand on its deck.
  const bands = course.sections(panelLength, 3.8)
  const kerb = new T.MeshStandardMaterial({
    color: 0xbeb9ac,
    roughness: 0.94,
    side: T.DoubleSide,
    vertexColors: true,
  })
  kerb.userData.roadLight = true
  for (const { from, to } of course.geography.spans) bands.push(course.at(from, 3.8), course.at(to, 3.8))
  bands.sort((a, b) => a.distance - b.distance)
  // One shared cross section per seam, including seams between draw calls.
  // Lower the last panel into a driveway instead of exposing a cut kerb end.
  const panels = bands.slice(1).map((b, i) => profile((bands[i].distance + b.distance) / 2))
  const edges = bands.map((p, i) => {
    const s = p.distance
    const before = panels[i - 1] ?? panels.at(-1)!
    const after = panels[i] ?? panels[0]
    const section = profile(s)
    // The width survey is rounded to decimetres. Filter those steps at the
    // edge only, retaining the centre, grade and full four-metre riding strip.
    const prev = profile(s - panelLength),
      next = profile(s + panelLength)
    // The survey chords kink in bends. Use only the lateral difference to
    // the existing smooth ride curve for the two raised pavement edges.
    const curve = course.ride(s, 3.8)
    const bend = (curve.z - p.z) * p.dx - (curve.x - p.x) * p.dz
    let deck = 0
    for (const { from, to } of course.geography.spans) {
      // Flare the approach into the existing deck over the last few metres.
      const gap = Math.max(from - s, s - to, 0)
      deck = Math.max(deck, clamp(1 - gap / 5, 0, 1))
    }
    return [-1, 1].map((sign) => {
      const col = sign < 0 ? 1 : 2
      const halfWidth = (prev[col] + 2 * section[col] + next[col]) / 40
      const walk = Math.min(before[col + 2], after[col + 2]) / 10
      const raised = walk > 0 && deck === 0
      const w = Math.max(2, halfWidth + (raised ? sign * bend : 0))
      const r = sign * w
      const h = raised ? 0.075 : 0
      const top = raised ? sign * 0.16 : 0
      const stop = atStop(s, sign) || (sign > 0 && s >= 11450 && s < 11505)
      // Taper within the asphalt mouth. Widening the last gravel
      // panel instead leaves a triangular tongue in the side street.
      const taper = walk < 0 && Math.max(before[col + 2], after[col + 2]) === 0
      const width = stop
        ? 3.75
        : walk < 0
          ? taper
            ? w + (urban(s) && section[col] === 20 ? 1.75 : 0.5)
            : Math.max(4.65, w + 0.5)
          : w + (walk || (urban(s) && section[col] === 20 ? 1.75 : 0.5))
      const along = sign < 0 ? parallelLane(s) : 0
      const outer = sign * mix(mix(width, 6.1, along), 3.8, deck)
      const edge = offset(p, outer)
      // Keep flush crossings above the 54 mm footpath layer, even
      // along the low side of a cambered road.
      const y =
        walk < 0 || stop || (!raised && urban(s) && section[col] === 20)
          ? ground(edge.x, edge.z) + 0.061
          : raised
            ? Math.max(p.y, ground(edge.x, edge.z) + 0.12)
            : p.y - 0.065
      edge.y = mix(mix(y, ground(edge.x, edge.z) + 0.058, along), p.y, deck)
      return { r, h, top, outer, edge, deck }
    })
  })
  const crossing = new Surface(4)
  const drives = [entrances(3), entrances(4)]
  const runs = surfaceRuns(course)
  let run = 0
  for (let from = 0; from < bands.length - 1; from += 384) {
    const road = new Surface(4),
      stones = new Surface(3),
      verge = new Surface(4),
      curbs = new Surface(),
      paint = new Surface()
    const materials = { asphalt: road, paving: stones, gravel: verge }
    for (let i = from; i < Math.min(from + 384, bands.length - 1); i++) {
      const a = bands[i],
        b = bands[i + 1],
        s = (a.distance + b.distance) / 2
      const bridge = course.viaduct(s)
      while (runs[run].to <= a.distance) run++
      // A survey step (3.8 m) is longer than a road panel. At most one
      // material change falls inside it. Paint keeps its original cadence.
      const first = runs[run]
      const last = first.to < b.distance ? runs[run + 1] : first
      const kind = s < first.to ? first.kind : last.kind
      const strip = panel(a.distance, b.distance, first.to)
      const section = panels[i]
      for (const sign of [-1, 1]) {
        const col = sign < 0 ? 1 : 2
        const u = edges[i][col - 1],
          v = edges[i + 1][col - 1]
        const r = u.r,
          t = v.r
        const mouth = section[col + 2] < 0 && !bridge
        const apron = section[col + 2] > 0 && !bridge
        const innerA = offset(a, r + u.top, u.h)
        const innerB = offset(b, t + v.top, v.h)
        if (u.h || v.h) {
          curbs.vertical(
            offset(a, r, u.h),
            offset(a, r),
            offset(b, t),
            offset(b, t, v.h),
            a.distance,
            b.distance,
            0.68,
          )
          curbs.quad(
            offset(a, r, u.h),
            innerA,
            innerB,
            offset(b, t, v.h),
            r,
            a.distance,
            u.top || v.top,
            b.distance - a.distance,
            u.h ? 1 : 0.48,
            v.h ? 1 : 0.48,
          )
        }
        // At the Benderstraße stop only the right edge follows the path.
        // Leave the parallel carriageway on the left in asphalt.
        const stop = atStop(s, sign) || (sign > 0 && s >= 11450 && s < 11505)
        const flush = urban(s) && !apron && !bridge && (mouth || section[col] === 20)
        const entrance = drives[col - 1].has(section)
        function side(span: typeof first) {
          if (sign < 0 && (parallelLane(s) > 0 || (s >= 8651 && s < 8728))) return road
          if (sign > 0 && s > 11459 && s < 11505) return materials[span.kind]
          if (stop || (flush && (span.join || (span.kind === 'paving' && entrance))))
            return materials[span.kind]
          if (mouth) return road
          return apron || bridge || flush ? stones : verge
        }
        const sideA = side(first),
          sideB = side(last)
        const continuous = sideA === materials[first.kind] || sideB === materials[last.kind]
        strip(materials[first.kind], materials[last.kind], a, offset(a, r), offset(b, t), b, 0, r)
        // The surveyed junction replaces the shoulders here.
        if (s >= 13333 && s < 13389) continue
        strip(
          sideA,
          sideB,
          innerA,
          u.edge,
          v.edge,
          innerB,
          r + u.top,
          u.outer - r - u.top,
          mouth || stop || (flush && continuous) ? 1 : 0.87,
        )
        // The narrow skirt closes the outside vertically into the ground.
        // Asphalt is reserved for the top surface, also at flush driveways.
        if (!mouth && !bridge)
          strip(
            sideA === road ? curbs : sideA,
            sideB === road ? curbs : sideB,
            u.edge,
            offset(a, u.outer + sign * 0.2 * (1 - u.deck), mix(-0.23, -0.36, u.deck)),
            offset(b, v.outer + sign * 0.2 * (1 - v.deck), mix(-0.23, -0.36, v.deck)),
            v.edge,
            u.outer,
            0.2,
            0.6,
          )
        if (!mouth && kind === 'asphalt' && s > 5100 && s < 7880)
          paint.quad(
            offset(a, r - sign * 0.21, 0.009),
            offset(a, r - sign * 0.1, 0.009),
            offset(b, t - sign * 0.1, 0.009),
            offset(b, t - sign * 0.21, 0.009),
            0,
            a.distance,
            0.11,
            b.distance - a.distance,
          )
      }
      // Painted cycle crossing and dashed margins from the orthophoto.
      // Cut at the same section seams as the road, including the end
      // dashes.
      if (a.distance < 11460 && b.distance > 11450) {
        const part = (s: number) => course.at(clamp(s, a.distance, b.distance), 3.8)
        crossing.strip(part(11450), part(11460), -1.42, 0.09, 0.009)
        for (let d = 11450; d < 11460; d += 1.25) {
          if (d + 0.62 <= a.distance || d >= b.distance) continue
          for (const r of [-1.56, 0.09]) paint.strip(part(d), part(d + 0.62), r, r + 0.14, 0.016)
        }
      }
      if (kind === 'asphalt' && section[3] >= 0 && section[4] >= 0) {
        if (section[5] === 1 && i % 5 < 2) paint.strip(a, b, -0.76, -0.64, 0.009)
        if (section[5] === 2) paint.strip(a, b, 0.42, 0.55, 0.009)
      }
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
    }
    for (const [s, zebra] of crossings) {
      // This crossing follows the cycleway. Its measured markings
      // run lengthwise rather than across the entire carriageway.
      if (s === 11455 || s === 13364) continue
      if (s < bands[from].distance || s >= bands[Math.min(from + 384, bands.length - 1)].distance)
        continue
      const [, left, right] = profile(s)
      const width = (left + right) / 10
      const count = Math.floor(width / (zebra ? 1 : 0.7))
      const step = width / count
      for (let k = 0; k < count; k++) {
        const r = -left / 10 + (k + 0.5) * step
        for (const [a, b] of zebra
          ? [
              [-1.6, 0],
              [0, 1.6],
            ]
          : [
              [-1.6, -1.45],
              [1.45, 1.6],
            ])
          paint.strip(
            course.at(s + a, 3.8),
            course.at(s + b, 3.8),
            r - step * 0.25,
            r + step * 0.25,
            0.014,
          )
      }
    }
    curbs.build(root, kerb, 'Bordsteine')
    road.build(root, asphalt, 'Asphalt')
    stones.build(root, paving, 'Pflaster')
    verge.build(root, gravel, 'Bankett')
    paint.build(root, edge, 'Markierungen')
  }
  const oxide = asphalt.clone()
  oxide.color.setHex(0xb65a52)
  crossing.build(root, oxide, 'Radfurt')
  return {
    root,
    asphalt,
    junction: { paving, paint: edge },
    update() {},
    dispose() {
      disposeGroup(root)
    },
  }
}

/** Lamp stations and sides are surveyed independently of the bridge rails. */
export function streetLights(course: Circuit, ground?: (x: number, z: number) => number) {
  const root = new T.Group()
  root.name = 'Grafenberg · Straßenlaternen und Brückengeländer'
  const poles = new StreetObjects()
  const lamps: XYZ[] = []
  for (const [s, lateral] of lights) {
    const p = course.at(s)
    const dir = Math.sign(lateral)
    const angle = Math.atan2(p.dx, p.dz)
    if (course.viaduct(s)) continue
    const side = lateral / 10
    const foot = offset(p, side, -0.55)
    if (!clearOfTracks(foot, 0.07)) continue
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

type Fixtures = { benches: number[][]; stops: number[][]; shelters: number[][] }

/** Stops are mapped points, shelter axes are measured along the carriageway.
 * The shelters were deliberately left out of the solid building layer. */
export function furniture(course: Circuit, ground: (x: number, z: number) => number, sites: Fixtures) {
  const root = new T.Group()
  root.name = 'Grafenberg · Bänke und Haltestellen'
  const objects = new StreetObjects()
  const glass = new StreetObjects()
  const steel = 0x47535c
  const wood = 0x946241
  function local(x: number, z: number, angle: number) {
    const y = ground(x, z),
      cos = Math.cos(angle),
      sin = Math.sin(angle)
    return (u: number, h: number, v = 0) => ({
      x: x + u * cos + v * sin,
      y: y + h,
      z: z - u * sin + v * cos,
    })
  }
  for (const [a, b, angle] of sites.benches) {
    const p = local(a / 10, b / 10, angle)
    for (const u of [-0.66, 0.66]) {
      objects.box(p(u, 0.1), 0.07, 0.72, 0.38, angle, steel)
      objects.beam(p(u, 0.36, 0.2), p(u, 0.91, 0.31), 0.033, steel, false)
    }
    for (let i = 0; i < 4; i++) objects.box(p(0, 0.48, (i - 1.5) * 0.13), 1.85, 0.057, 0.11, angle, wood)
    for (const h of [0.69, 0.84]) objects.box(p(0, h, 0.12 + h * 0.17), 1.85, 0.115, 0.062, angle, wood)
  }
  for (const [a, b, angle] of sites.stops) {
    if (!clearOfTracks({ x: a / 10, z: b / 10 }, 0.3)) continue
    const p = local(a / 10, b / 10, angle)
    objects.beam(p(0, -0.45), p(0, 3.2), 0.039, steel)
    objects.box(p(0, 2.88), 0.58, 0.64, 0.09, angle, 0x31734e)
    objects.box(p(0, 2.88), 0.49, 0.54, 0.101, angle, 0xf2da61)
    for (const u of [-0.1, 0.1]) objects.box(p(u, 2.88), 0.056, 0.32, 0.115, angle, 0x276137)
    objects.box(p(0, 2.88), 0.2, 0.063, 0.115, angle, 0x276137)
    objects.box(p(0, 2.41), 0.57, 0.25, 0.09, angle, 0xe5e5dd)
  }
  for (const [station, side] of sites.shelters) {
    const axis = course.at(station)
    if (!shelterClearOfTracks(axis, side / 10)) continue
    const { x, z } = offset(axis, side / 10)
    const angle = Math.atan2(-axis.dz, axis.dx) + (side < 0 ? Math.PI : 0)
    const p = local(x, z, angle)
    for (const u of [-1.6, 0, 1.6]) objects.box(p(u, 1.03, 0.59), 0.09, 2.84, 0.09, angle, steel)
    for (const u of [-0.8, 0.8]) glass.box(p(u, 1.28, 0.59), 1.52, 2.15, 0.047, angle, 0xa7c8c0)
    objects.box(p(0, 2.49), 3.7, 0.16, 1.66, angle, steel)
    objects.box(p(0, 2.44, -0.84), 3.7, 0.06, 0.04, angle, 0xce3930)
    objects.box(p(0, 0.48, 0.27), 2.88, 0.087, 0.63, angle, 0x798188)
    for (const u of [-1.17, 1.17]) objects.box(p(u, 0.08, 0.22), 0.09, 0.8, 0.48, angle, steel)
  }
  objects.build(root, new T.MeshStandardMaterial({ roughness: 0.76 }))
  glass.build(
    root,
    new T.MeshStandardMaterial({ transparent: true, opacity: 0.28, depthWrite: false }),
    false,
  )
  return {
    root,
    update() {},
    dispose() {
      disposeGroup(root)
    },
  }
}
