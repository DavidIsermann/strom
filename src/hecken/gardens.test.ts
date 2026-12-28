import { Mesh, Raycaster, Vector3 } from 'three'
import { afterAll, describe, expect, it } from 'vitest'
import { passages } from '../../tools/clearance/passages'
import { lateralRoom, obstructedOrbits } from '../../tools/clearance/room'
import * as geography from '../long-course'
import { circuits, wittlaer759 } from '../world/course'
import { clamp, mix, offset, Path, type XYZ } from '../world/path'
import { rideCamera } from '../world/rideCamera'
import { gardenSpan, gates, onBank, riverSteps } from './gardens'
import { createHedges } from './index'

const route = circuits.long
const first = route.distances.findIndex((s) => s > 24290)
const stretch = new Path(geography.route.slice(first, first + 45), false)
const start = route.distances[first]

/** Course metres and metres left of the riding line. */
function locate(p: Pick<XYZ, 'x' | 'z'>) {
  const { distance } = stretch.project(p)
  const at = stretch.at(distance)
  return { s: start + distance, left: (p.x - at.x) * at.dz - (p.z - at.z) * at.dx }
}

// The eased bank of the packed terrain, relative to the lane at 24,340 m.
const profile = [
  -0.12, -0.12, -0.12, -0.12, -0.12, -0.07, 0.05, 0.27, 0.54, 1.01, 1.76, 2.46, 3.03, 3.56, 4.03, 4.4,
  4.78,
]
function bank(x: number, z: number) {
  const { s, left } = locate({ x, z })
  const d = clamp(left, 0, 15.99)
  return route.at(s).y + mix(profile[Math.floor(d)], profile[Math.floor(d) + 1], d % 1)
}
const stage = createHedges(geography, bank)
const layers = stage.root.children.filter((node): node is Mesh => node instanceof Mesh)
afterAll(() => stage.dispose())

function move(s: number) {
  const p = route.at(s)
  stage.update(p.x, p.z, s / 8)
}
const across = (s: number, near: number, far: number, up = 0) =>
  new Path(
    Array.from({ length: 9 }, (_, i) => {
      const p = offset(route.at(s), -mix(near, far, i / 8))
      return { ...p, y: bank(p.x, p.z) + up }
    }),
    false,
  )

describe('Gärten am Leinpfad', () => {
  it('leaves room for the rider, the side camera and the free camera', () => {
    const part = new Path(
      [24300, 24320, 24340, 24360, 24380, 24400, 24420, 24446].map((s) => route.at(s)),
      false,
    )
    // Only grass up to 26 cm grows within three metres of the lane.
    expect(passages(part, { left: 3.2, right: 1.85, floor: 0.26, height: 6 })(stage.root)).toEqual([])
    expect(passages(part, { left: 2.25, right: 1.85, floor: -3, height: 6 })(stage.root)).toEqual([])
    for (const view of ['side', 'chase', 'wide', 'cockpit'] as const) {
      const eyes = new Path(
        Array.from({ length: 75 }, (_, i) => rideCamera(route, 24300 + 2 * i, view).eye),
        false,
      )
      const lens = passages(eyes, { left: 0.4, right: 0.4, floor: -0.4, height: 0.4 })
      expect(lens(stage.root), view).toEqual([])
    }
    const room = lateralRoom(route)
    room.observe(stage.root, undefined, true)
    expect(obstructedOrbits(route, room)).toEqual([])
  })

  it('keeps the public steps, both gates and the open plot before the field hedge free', () => {
    const { at, near, far } = riverSteps
    // The treads themselves stand up to 32 cm above the ground below them.
    const walk = { left: 0.5, right: 0.5, floor: 0.35, height: 2.1 }
    expect(passages(across(at, near, far - 0.4), walk)(stage.root)).toEqual([])
    for (const s of gates) {
      const path = { left: 0.42, right: 0.42, floor: 0.35, height: 2 }
      expect(passages(across(s, 1.8, 3.5), path)(stage.root)).toEqual([])
      expect(passages(across(s, 4.7, 8.6), path)(stage.root)).toEqual([])
    }
    // Lawn without any planting on the orthophoto. The view uphill stays open.
    const plot = { left: 3, right: 3, floor: -1, height: 6 }
    expect(passages(across(24445.6, 2, 13), plot)(stage.root)).toEqual([])
  })

  it('stays on its plots, far from the marker, and leaves the river side alone', () => {
    const point = new Vector3()
    let low = Infinity,
      high = 0,
      deepest = 0
    for (const { geometry } of layers) {
      const { position } = geometry.attributes
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i)
        expect(Number.isFinite(point.x + point.y + point.z)).toBe(true)
        if (point.x < -3375 || point.x > -3205 || point.z < -11420 || point.z > -11180) continue
        const { s, left } = locate(point)
        // The five willows on the river side and the field hedge are older.
        if (left < 0 || s > 24446) continue
        low = Math.min(low, s)
        high = Math.max(high, s)
        deepest = Math.max(deepest, left)
      }
    }
    expect(low).toBeGreaterThan(gardenSpan.from - 1)
    expect(high).toBeLessThan(gardenSpan.to + 0.5)
    expect(wittlaer759 - high).toBeGreaterThan(80)
    expect(deepest).toBeLessThan(riverSteps.far + 0.1)
  })

  it('maps surveyed offsets to the eased bank in order', () => {
    let last = -1
    for (let d = 0; d < 10.7; d += 0.1) {
      expect(onBank(d)).toBeGreaterThan(last)
      last = onBank(d)
    }
    expect(onBank(4.2)).toBeCloseTo(4.37, 1)
    expect(onBank(10.7)).toBeCloseTo(12.95, 5)
    expect(onBank(14)).toBeCloseTo(12.95, 5)
  })

  it('hides the bare bank from the reported position without another draw', () => {
    move(24335)
    expect(layers).toHaveLength(4)
    const { eye } = rideCamera(route, 24335, 'chase')
    const ray = new Raycaster()
    const from = new Vector3().copy(eye),
      to = new Vector3()
    let covered = 0,
      total = 0
    for (let s = 24338; s < 24383; s += 6)
      for (let d = 5.5; d < 12.5; d += 1.1) {
        const p = offset(route.at(s), -d)
        // End just below the ground, behind the planted sheet.
        to.set(p.x, bank(p.x, p.z) - 0.02, p.z).sub(from)
        ray.far = to.length()
        ray.set(from, to.normalize())
        total++
        if (ray.intersectObject(stage.root).length) covered++
      }
    expect(covered / total).toBeGreaterThan(0.95)
  })

  it('limits the added cost to the gardens', () => {
    let peak = 0,
      calls = 0
    for (let s = 24150; s < 24700; s++) {
      move(s)
      let triangles = 0,
        draws = 0
      for (const m of layers) {
        if (!m.visible) continue
        const passes = m.castShadow ? 2 : 1
        draws += passes
        triangles += (passes * m.geometry.drawRange.count) / 3
      }
      peak = Math.max(peak, triangles)
      calls = Math.max(calls, draws)
    }
    expect(calls).toBeLessThanOrEqual(6)
    expect(peak).toBeLessThanOrEqual(70000)
    move(24200)
    expect(layers.filter((m) => m.visible)).toHaveLength(0)
  })
})
