import * as T from 'three'
import { lamps as lights } from './lights.json'
import { surfaceAt } from '../grafenberg-course'
import type { Circuit } from '../world/course'
import { bakedSurface, disposeGroup, StreetObjects, Surface } from '../world/geometry'
import { offset, type XYZ } from '../world/path'
import { sections, crossings } from './streets.json'
import { createField } from './field'
import { grain } from './terrain'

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
  return sections[lo]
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
  const bands = course.sections(1.75, 3.8)
  const kerb = new T.MeshStandardMaterial({
    color: 0xbeb9ac,
    roughness: 0.94,
    side: T.DoubleSide,
    vertexColors: true,
  })
  kerb.userData.roadLight = true
  for (const { from, to } of course.geography.spans) bands.push(course.at(from, 3.8), course.at(to, 3.8))
  bands.sort((a, b) => a.distance - b.distance)
  for (let from = 0; from < bands.length - 1; from += 384) {
    const road = new Surface(4),
      stones = new Surface(3),
      verge = new Surface(4),
      curbs = new Surface(),
      paint = new Surface()
    for (let i = from; i < Math.min(from + 384, bands.length - 1); i++) {
      const a = bands[i],
        b = bands[i + 1],
        s = (a.distance + b.distance) / 2
      const bridge = course.viaduct(s)
      const built = urban(s) || bridge
      const kind = surfaceAt(s)
      const lane = kind === 'paving' ? stones : kind === 'gravel' ? verge : road
      // Short transverse intervals keep the road level through banked S-bends.
      const pa = profile(a.distance),
        pb = profile(b.distance),
        section = profile(s)
      for (const sign of [-1, 1]) {
        const col = sign < 0 ? 1 : 2
        const wa = pa[col] / 10,
          wb = pb[col] / 10
        const r = sign * wa,
          t = sign * wb
        lane.quad(
          offset(a, 0),
          offset(a, r),
          offset(b, t),
          offset(b, 0),
          0,
          a.distance,
          r,
          b.distance - a.distance,
        )
        const walk = section[col + 2] / 10
        const mouth = walk < 0 && !bridge
        const apron = walk > 0 && !bridge
        const outer = (w: number) =>
          sign *
          (bridge
            ? 3.8
            : mouth
              ? Math.max(4.65, w + 0.5)
              : apron
                ? w + walk
                : w + (built && w === 2 ? 1.75 : 0.5))
        const ra = outer(wa),
          rb = outer(wb)
        const h = apron ? 0.075 : 0
        const edgeAt = (p: typeof a, lateral: number) => {
          const q = offset(p, lateral)
          if (!bridge)
            q.y = mouth
              ? ground(q.x, q.z) + 0.046
              : apron
                ? Math.max(q.y, ground(q.x, q.z) + 0.12)
                : q.y - 0.065
          return q
        }
        const u = edgeAt(a, ra),
          v = edgeAt(b, rb)
        const top = apron ? 0.16 * sign : 0
        if (apron) {
          curbs.vertical(
            offset(a, r, h),
            offset(a, r),
            offset(b, t),
            offset(b, t, h),
            a.distance,
            b.distance,
            0.68,
          )
          curbs.quad(
            offset(a, r, h),
            offset(a, r + top, h),
            offset(b, t + top, h),
            offset(b, t, h),
            r,
            a.distance,
            top,
            b.distance - a.distance,
          )
        }
        const side = mouth ? road : apron || bridge || (built && wa === 2) ? stones : verge
        side.quad(
          offset(a, r + top, h),
          u,
          v,
          offset(b, t + top, h),
          r + top,
          a.distance,
          ra - r - top,
          b.distance - a.distance,
          mouth ? 1 : 0.87,
        )
        if (!mouth)
          side.quad(
            u,
            offset(a, ra + sign * 0.2, -0.23),
            offset(b, rb + sign * 0.2, -0.23),
            v,
            ra,
            a.distance,
            0.2,
            b.distance - a.distance,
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
  return {
    root,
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
