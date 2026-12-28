import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  Box3,
  DataTexture,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Ray,
  Triangle,
  Vector3,
} from 'three'
import { circuits } from '../world/course'
import { Path } from '../world/path'
import { Alignment } from './alignment'
import { createBridges } from './index'
import { createTramCar } from './tram'
import { car, lines } from './tramMotion'

const services = lines.flatMap(({ east, west }) => [east, west])
const course = circuits.city
const bridge = course.geography.bridges.find((b) => b.pylons.length === 1)!

describe('B80D model', () => {
  const tram = createTramCar(services)
  const { geometry, ranges } = tram
  const p = geometry.getAttribute('position')
  const n = geometry.getAttribute('normal')
  const index = geometry.index!
  afterAll(() => geometry.dispose())

  function bounds(from: number, to: number) {
    const box = new Box3()
    for (let i = from; i < to; i++)
      box.expandByPoint(new Vector3().fromBufferAttribute(p, index.getX(i)))
    return box
  }

  it('keeps the published size of the car and reaches the contact wire', () => {
    const { min, max } = bounds(0, ranges.detail)
    expect(max.x - min.x).toBeCloseTo(car.length, 1)
    expect(max.z).toBeLessThan(1.4)
    expect(max.z + min.z).toBeCloseTo(0, 5)
    // Twelve flat facets leave 13 mm under the lowest edge of a wheel.
    expect(min.y).toBeGreaterThan(-0.001)
    expect(min.y).toBeLessThan(0.015)
    expect(max.y).toBeCloseTo(car.wire, 2)
    let skin = 0
    for (let i = 0; i < ranges.shell; i++) skin = Math.max(skin, p.getZ(index.getX(i)))
    expect(2 * skin).toBeCloseTo(2.65, 2)
  })

  it('stays within one small mesh, three distance ranges and a twelve-triangle shadow', () => {
    console.info(
      'Tram triangles',
      ranges.shell / 3,
      ranges.detail / 3,
      ranges.signs / 3,
      ranges.caster[1] / 3,
    )
    expect(ranges.shell / 3).toBeLessThan(1400)
    expect(ranges.detail / 3).toBeLessThan(4000)
    expect(ranges.signs / 3).toBeLessThan(5200)
    expect(ranges.caster[1] / 3).toBe(12)
    expect(geometry.groups).toHaveLength(0)
    const hull = bounds(ranges.caster[0], ranges.caster[0] + ranges.caster[1])
    const body = bounds(0, ranges.shell)
    expect(body.containsBox(hull)).toBe(true)
    for (let i = 0; i < p.count; i++)
      expect(
        Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i) + n.getX(i) + n.getY(i) + n.getZ(i)),
      ).toBe(true)
  })

  it('has a closed skin with open windows and a saloon behind them', () => {
    const triangles: Triangle[] = []
    for (let i = 0; i < ranges.shell; i += 3) {
      const t = new Triangle()
      t.setFromAttributeAndIndices(p, index.getX(i), index.getX(i + 1), index.getX(i + 2))
      triangles.push(t)
    }
    const hit = new Vector3()
    // Depth of the first front face behind the 2.65 m profile.
    const depth = (x: number, y: number, sign: number, rise = 0) => {
      const ray = new Ray(
        new Vector3(x, y - rise * (4 - car.half), sign * 4),
        new Vector3(0, rise, -sign).normalize(),
      )
      let best = Infinity
      for (const t of triangles)
        if (ray.intersectTriangle(t.a, t.b, t.c, true, hit)) best = Math.min(best, 4 - hit.z * sign)
      return best - (4 - car.half)
    }
    for (const sign of [-1, 1])
      for (const dir of [-1, 1]) {
        for (let x = 0.4; x < 12.9; x += 0.19)
          for (const y of [0.8, 1.4, 1.87, 2.76, 2.9, 3.1])
            expect(depth(dir * x, y, sign), `${x} ${y}`).toBeLessThan(0.66)
        for (const x of [2, 5, 6, 8.8, 10]) {
          expect(depth(dir * x, 2.2, sign)).toBeGreaterThan(2)
          expect(depth(dir * x, 2.2, sign)).toBeLessThan(2.7)
          expect(depth(dir * x, 2.58, sign)).toBeLessThan(0.2)
          // Looking up from the promenade, the ray ends on the far wall or ceiling.
          for (const rise of [0.03, 0.07, 0.11, 0.15, 0.2])
            for (const y of [1.95, 2.2, 2.44])
              expect(depth(dir * x, y, sign, rise), `${x} ${y} ${rise}`).toBeLessThan(2.7)
        }
      }
  })

  it('swaps complete, distinct destinations in the reserved part of the index', () => {
    const seen = new Set<string>()
    for (const service of services) {
      tram.show(service)
      const slot = Array.from(index.array.slice(ranges.detail, ranges.signs))
      expect(slot.some(Boolean)).toBe(true)
      seen.add(slot.join())
      const { min, max } = bounds(ranges.detail, ranges.detail + slot.filter(Boolean).length)
      expect(max.y).toBeLessThan(2.98)
      expect(min.y).toBeGreaterThan(2.68)
    }
    expect(seen.size).toBe(6)
  })
})

describe('Stadtbahn on the Oberkasseler Brücke', () => {
  let stage: ReturnType<typeof createBridges>
  let mesh: InstancedMesh
  const line = new Alignment(bridge, course.geography.route)
  const axis = new Path(bridge.points, false)
  const centre = axis.position(axis.length / 2)
  const period = (line.length + 670) / 12.6
  const pose = new Matrix4()
  beforeAll(() => {
    stage = createBridges(course.geography)
    mesh = stage.root.getObjectByName('Stadtbahn') as InstancedMesh
  }, 15000)
  afterAll(() => stage.dispose())

  function place(t: number) {
    stage.update(centre.x, centre.z, t)
    return Array.from({ length: mesh.visible ? mesh.count : 0 }, (_, i) => {
      mesh.getMatrixAt(i, pose)
      const e = pose.elements
      const { distance } = axis.project({ x: e[12], z: e[14] })
      const f = axis.at(distance)
      return {
        s: distance,
        d: (e[14] - f.z) * f.dx - (e[12] - f.x) * f.dz,
        flow: Math.sign(e[0] * f.dx + e[2] * f.dz),
        scale: Math.hypot(e[0], e[1], e[2]),
        nose: new Vector3(car.length / 2, 0, 0).applyMatrix4(pose),
        matrix: pose.clone(),
      }
    })
  }

  it('alternates right-hand running with 100 s between trains, never two at once', () => {
    expect(period).toBeGreaterThan(90)
    expect(period).toBeLessThan(110)
    const counts = new Map<number, Set<string>>()
    let busy = 0
    for (let i = 0; i < 6 * period * 2; i++) {
      const cars = place(i / 2)
      if (!cars.length) continue
      busy++
      const run = Math.floor(((i / 2) * 12.6 + 241) / (line.length + 670)) % 6
      if (!counts.has(run)) counts.set(run, new Set())
      for (const c of cars) {
        expect(c.d * c.flow).toBeCloseTo(3.22, 1)
        expect(c.flow).toBe(run % 2 ? -1 : 1)
      }
      if (cars.length === 2 && cars.every((c) => c.scale > 0.999))
        expect(cars[0].nose.distanceTo(cars[1].nose)).toBeCloseTo(car.length, 1)
      counts.get(run)!.add(String(cars.length))
    }
    expect([...counts.keys()].sort()).toEqual([0, 1, 2, 3, 4, 5])
    for (const [run, sizes] of counts) expect(sizes.has('2')).toBe(run > 1)
    expect(busy / (12 * period)).toBeLessThan(0.6)
  })

  it('has no gaps, jumps or pops while a train crosses, and repeats after a seek', () => {
    const from = -241 / 12.6 + period * 3
    let last: ReturnType<typeof place> = []
    let crossed = 0
    for (let i = 0; i < period * 20; i++) {
      const cars = place(from + i / 20)
      for (const c of cars) {
        const before = last.map((p) => p.nose.distanceTo(c.nose))
        // Every car grows out of the abutment. Then its nose keeps line speed.
        if (Math.min(Infinity, ...before) > 1) expect(c.scale).toBeLessThan(0.06)
        else if (c.scale > 0.999) {
          expect(Math.min(...before.map((m) => Math.abs(m - 12.6 / 20)))).toBeLessThan(0.03)
          crossed++
        }
      }
      for (const p of last)
        if (!cars.some((c) => c.nose.distanceTo(p.nose) < 1)) expect(p.scale).toBeLessThan(0.06)
      last = cars
    }
    expect(crossed).toBeGreaterThan(1500)
    const at = () => place(from + 41).map((c) => c.matrix.elements)
    const before = at()
    place(4)
    stage.update(1e5, 1e5, 9)
    expect(mesh.visible).toBe(false)
    expect(at()).toEqual(before)
  })

  it('rolls on the rails, touches the wire and clears everything built on the deck', () => {
    // Offset and height of every static vertex relative to the axis.
    const root = stage.root.getObjectByName(bridge.name)!
    const tris: { s: [number, number]; d: [number, number]; h: [number, number] }[] = []
    root.traverse((m) => {
      if (!(m instanceof Mesh) || m instanceof InstancedMesh) return
      const { index, attributes } = m.geometry
      if (!index) return
      const p = attributes.position
      const local = Array.from({ length: p.count }, (_, i) => {
        const { distance } = axis.project({ x: p.getX(i), z: p.getZ(i) })
        const f = line.at(distance)
        const x = p.getX(i) - f.center.x,
          z = p.getZ(i) - f.center.z
        return [distance, z * f.dx - x * f.dz, p.getY(i) - f.center.y]
      })
      for (let i = 0; i < index.count; i += 3) {
        const t = [0, 1, 2].map((k) => local[index.getX(i + k)])
        const span = (k: number): [number, number] => [
          Math.min(...t.map((q) => q[k])),
          Math.max(...t.map((q) => q[k])),
        ]
        tris.push({ s: span(0), d: span(1), h: span(2) })
      }
    })
    expect(tris.length).toBeGreaterThan(10000)
    // Body, mirrors and pantograph as three boxes with 10 cm of reserve.
    let rail = -Infinity
    let wire = Infinity
    let side = Infinity
    for (const sign of [-1, 1]) {
      const c = sign * 3.22
      for (const { d, h } of tris) {
        const off = [d[0] - c, d[1] - c]
        const gap = Math.max(off[0], -off[1])
        if (gap < 0.8 && h[1] < 0.3) rail = Math.max(rail, h[1])
        if (gap < 0.9 && h[0] > 5.2 && h[0] < 6) wire = Math.min(wire, h[0])
        if (h[1] > 0.2 && h[0] < 5.15) side = Math.min(side, gap)
      }
    }
    console.info('Tram clearances', { rail, wire, side: side - car.half, mirror: side - 1.36 })
    expect(rail).toBeCloseTo(0.07, 1)
    expect(side - car.half).toBeGreaterThan(0.1)
    expect(wire - 0.07 - car.wire).toBeGreaterThan(-0.03)
    expect(wire - 0.07 - car.wire).toBeLessThan(0.04)
  })

  it('stays far above every rider and camera that passes underneath', () => {
    for (const id of ['city', 'north'] as const) {
      let height = Infinity
      for (const p of circuits[id].sections(2)) {
        const { separation, distance } = axis.project(p)
        // Outer edge of the train including the reach of the camera boom.
        if (separation > 3.22 + car.half + 8) continue
        height = Math.min(height, axis.at(distance).y + 0.07 - p.y)
      }
      console.info('Tram above the course', id, height)
      // Wide view 3.4 m above the lane, plus the deck itself.
      expect(height).toBeGreaterThan(3.4 + 3.4 + 1)
    }
  })

  it('draws the saloon only nearby and the light hull in the shadow pass', () => {
    const draw = mesh.geometry.drawRange
    const count = (metres: number) => {
      const p = axis.position(axis.length / 2)
      const f = axis.at(axis.length / 2)
      // Half-way through the first run, seen square to the track.
      stage.update(p.x + f.dz * metres, p.z - f.dx * metres, (line.length / 2 - 181) / 12.6)
      return mesh.visible ? draw.count : 0
    }
    const [near, medium, far, gone] = [90, 260, 600, 1000].map(count)
    expect(gone).toBe(0)
    expect(near).toBeGreaterThan(medium)
    expect(medium).toBeGreaterThan(far)
    count(90)
    Reflect.apply(mesh.onBeforeShadow, mesh, [])
    expect(draw.count).toBe(36)
    Reflect.apply(mesh.onAfterShadow, mesh, [])
    expect(draw).toMatchObject({ start: 0, count: near })
    expect(Array.isArray(mesh.material)).toBe(false)
    // The shared vehicle shader keys off instance colours.
    expect(mesh.instanceColor).toBeNull()
  })

  it('lights the lamps, ceiling and windows from the shared dusk atlas', () => {
    const day = mesh.material
    stage.setDusk(true)
    const material = mesh.material as MeshStandardMaterial
    expect(material).not.toBe(day)
    const map = material.emissiveMap as DataTexture
    const { width, height, data } = map.image
    const { uv2, position } = mesh.geometry.attributes
    // Same bilinear lookup in linear light as on the GPU.
    const texel = (x: number, y: number, c: number) => (data![4 * (y * width + x) + c] / 255) ** 2.2 * 4
    const light = (i: number) => {
      const u = uv2.getX(i) * width - 0.5,
        w = Math.round(uv2.getY(i) * height - 0.5)
      const k = Math.floor(u)
      return [0, 1, 2].map((c) => texel(k, w, c) * (1 - u + k) + texel(k + 1, w, c) * (u - k))
    }
    const mean = (test: (x: number, y: number, z: number) => boolean) => {
      const sum = [0, 0, 0]
      let n = 0
      for (let i = 0; i < position.count; i++) {
        if (!uv2.getX(i) || !test(position.getX(i), position.getY(i), position.getZ(i))) continue
        light(i).forEach((q, c) => (sum[c] += q))
        n++
      }
      expect(n).toBeGreaterThan(0)
      return sum.map((q) => q / n)
    }
    const head = mean((x, y, z) => x > 13.49 && y < 1 && Math.abs(z) > 0.63)
    const tail = mean((x, y, z) => x < -13.49 && y < 1 && Math.abs(z) < 0.62)
    const upper = mean((x, y, z) => Math.abs(x) < 11 && y > 2.6 && y < 2.7 && Math.abs(z) > 1.1)
    const lower = mean((x, y, z) => Math.abs(x) < 11 && y > 1.85 && y < 1.95 && Math.abs(z) > 1.1)
    console.info('Tram dusk', { head, tail, upper, lower })
    expect(head[1]).toBeGreaterThan(1.5)
    expect(tail[0]).toBeGreaterThan(8 * tail[1])
    expect(upper[0]).toBeGreaterThan(2 * lower[0])
    expect(upper[0]).toBeLessThan(0.28)
    stage.setDusk(false)
    expect(mesh.material).toBe(day)
  })

  it('releases its geometry and instances once', () => {
    const own = createBridges({ route: [], bridges: [bridge] })
    const tram = own.root.getObjectByName('Stadtbahn') as InstancedMesh
    let count = 0
    tram.addEventListener('dispose', () => count++)
    tram.geometry.addEventListener('dispose', () => count++)
    own.dispose()
    own.dispose()
    expect(count).toBe(2)
    expect(own.root.children).toHaveLength(0)
  })
})
