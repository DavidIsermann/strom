import * as T from 'three'
import { lamps as lights } from './lights.json'
import { surfaceAt } from '../grafenberg-course'
import type { Circuit } from '../world/course'
import { bakedSurface, disposeGroup, StreetObjects, Surface } from '../world/geometry'
import { offset, type XYZ } from '../world/path'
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

/** The riding line, finish and oncoming bikes share the same level four-metre strip.
 * Beyond it the material changes from paving to a gravel verge outside town. */
export function createHillRoad(course: Circuit, manager?: T.LoadingManager) {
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
  for (const { from, to } of course.geography.spans) bands.push(course.at(from, 3.8), course.at(to, 3.8))
  bands.sort((a, b) => a.distance - b.distance)
  for (let from = 0; from < bands.length - 1; from += 384) {
    const road = new Surface(4),
      stones = new Surface(3),
      verge = new Surface(4),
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
      const side = built ? stones : verge
      const width = bridge ? 3.8 : built ? 3.75 : 2.5
      const drop = bridge ? 0 : -0.065
      side.strip(a, b, -width, -2, drop, 0, 0.79, 1)
      side.strip(a, b, 2, width, 0, drop, 1, 0.79)
      for (const sign of [-1, 1]) {
        side.strip(a, b, sign * width, sign * (width + 0.27), drop, -0.22, 0.75, 0.49)
        // White edge lines on the ascent and descent of the K 7.
        if (kind === 'asphalt' && s > 5100 && s < 7880)
          paint.strip(a, b, sign * 1.86, sign * 1.94, 0.008)
      }
    }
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
