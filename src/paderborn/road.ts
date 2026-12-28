import * as T from 'three'
import type { Circuit } from '../world/course'
import { bakedSurface, disposeGroup, StreetObjects, Surface } from '../world/geometry'
import { offset, type XYZ } from '../world/path'
import { grain } from './terrain'

export function town(s: number) {
  return (
    s < 3590 ||
    (s > 8070 && s < 9080) ||
    (s > 13640 && s < 15160) ||
    (s > 17220 && s < 18190) ||
    s > 20450
  )
}

/** The riding line, finish and oncoming bikes share the same level four-metre strip.
 * Beyond it the material changes from paving to a gravel verge outside town. */
export function createValleyRoad(course: Circuit, manager?: T.LoadingManager) {
  const root = new T.Group()
  root.name = 'Paderborn · Fahrbahn'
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
      const built = town(s) || bridge
      const paved = s < 850 || s > 24340 || (s > 8550 && s < 8840) || (s > 23150 && s < 23400)
      const lane = paved ? stones : road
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
      const width = bridge ? 3.8 : built ? 4.65 : 2.45
      const drop = bridge ? 0 : -0.065
      side.strip(a, b, -width, -2, drop, 0, 0.79, 1)
      side.strip(a, b, 2, width, 0, drop, 1, 0.79)
      for (const sign of [-1, 1]) {
        side.strip(a, b, sign * width, sign * (width + 0.27), drop, -0.22, 0.75, 0.49)
        if (!paved && (s < 3590 || s > 20450 || bridge)) {
          paint.strip(a, b, sign * 1.86, sign * 1.94, 0.008)
        }
      }
      if (!paved && built && !bridge && i % 4 === 0) paint.strip(a, b, -0.77, -0.7, 0.009)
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

/** Street lights stop at the edge of town. Reflectors mark the descent in their place. */
export function streetLights(course: Circuit) {
  const root = new T.Group()
  root.name = 'Paderborn · Straßenlaternen und Brückengeländer'
  const poles = new StreetObjects()
  const lamps: XYZ[] = []
  for (let s = 12; s < course.length; s += 33) {
    const p = course.at(s)
    const dir = Math.floor(s / 33) % 2 ? 1 : -1
    const angle = Math.atan2(p.dx, p.dz)
    if (course.viaduct(s)) continue
    if (town(s)) {
      const side = dir * 5.05
      const foot = offset(p, side, -0.55)
      poles.beam(foot, offset(p, side, 5.75), 0.064, 0x44494a)
      poles.beam(offset(p, side, 5.5), offset(p, dir * 3.86, 5.87), 0.049, 0x414446)
      poles.box(offset(p, dir * 3.66, 5.85), 0.86, 0.13, 0.32, angle, 0x363f40)
      poles.box(offset(p, dir * 3.66, 5.77), 0.74, 0.043, 0.25, angle, 0xffefcf)
      lamps.push(offset(p, dir * 3.66, 5.72))
    } else if ((s > 5650 && s < 6900) || (s > 10300 && s < 13700)) {
      for (const r of [-5, 5]) {
        poles.box(offset(p, r, 0.29), 0.13, 1.14, 0.085, angle, 0xe1dfd1)
        poles.box(offset(p, r, 0.63), 0.14, 0.27, 0.09, angle, 0x292a2b)
        poles.box(offset(p, r, 0.64), 0.075, 0.14, 0.095, angle, 0xffdc9e)
      }
    }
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
