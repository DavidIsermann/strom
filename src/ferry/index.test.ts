import { Group, Mesh, Vector3, type BufferGeometry, type ShaderMaterial } from 'three'
import { describe, expect, it } from 'vitest'
import * as course from '../long-course'
import { createRiverLife } from '../riverlife'
import { Path } from '../world/path'
import { createFerry, exclusions } from './index'

const ground = () => 3
const west = { x: -3155, z: -7616 }
const east = { x: -2894, z: -7456 }
const distance = (a: typeof west, b: typeof west) => Math.hypot(a.x - b.x, a.z - b.z)

describe('Michaela II', () => {
  it('lands the lowered apron between the guide piles, keeps the other end up and exchanges traffic', () => {
    const { root, update, dispose } = createFerry(course, ground)
    for (const [bank, t] of [
      [west, 0],
      [east, 168],
    ] as const) {
      const door = root.getObjectByName(bank === east ? 'Klappe Ost' : 'Klappe West')!
      const opposite = root.getObjectByName(bank === east ? 'Klappe West' : 'Klappe Ost')!
      const end = (node: typeof door) => node.localToWorld(new Vector3(0, 0, 5.5))
      const passage = []
      const gates = door.parent!.children.filter(
        (n) => n.name === 'Schranke' && n.position.z * door.position.z > 0,
      )
      const span = () => gates.map((n) => n.localToWorld(new Vector3(3.65, 0, 0)))
      update(bank.x, bank.z, t)
      expect(span()[0].distanceTo(span().at(-1)!)).toBeLessThan(0.2)
      for (let j = 0; j <= 64; j++) {
        update(bank.x, bank.z, t + j)
        expect(end(opposite).y).toBeGreaterThan(1.7)
        if (j >= 7 && j <= 57) {
          expect(span()[0].distanceTo(span().at(-1)!)).toBeGreaterThan(6.6)
          expect(distance(end(door), bank)).toBeLessThan(1.5)
          expect(end(door).y).toBeCloseTo(0.55, 1)
        }
        let count = 0
        root.traverseVisible((node) => {
          if (node.name === 'Pkw' && distance(node.getWorldPosition(new Vector3()), bank) < 5) count++
        })
        passage.push(count)
      }
      expect(passage.slice(6, 28).some((n) => n > 0)).toBe(true)
      expect(passage.slice(29, 55).some((n) => n > 0)).toBe(true)
      expect(end(door).y).toBeGreaterThan(1.7)
    }
    dispose()
  })

  it('crosses without turning around, grounding, sweeping the piles or meeting a freighter', () => {
    const { root, update, dispose } = createFerry(course, ground)
    const ships = createRiverLife(course)
    const ship = root.getObjectByName('Michaela II')!
    const banks = [new Path(course.westBank, false), new Path(course.eastBank, false)]
    const local = new Vector3()
    // Centres of the fixed east guide piles from kaiserswerth/river.ts.
    const piles = [
      [-2888.947, -7465.17],
      [-2902.667, -7458.83],
      [-3153.14, -7607.77],
      [-3147.7, -7620.49],
    ]
    let fender = Infinity
    let last: Vector3 | undefined
    let speed = 0,
      clearance = Infinity,
      margin = Infinity,
      angle = 0
    for (let i = 0; i <= 672; i++) {
      const t = i * 0.5
      update(-3025, -7550, t)
      ships.update(-3025, -7550, t)
      const p = ship.position
      if (last) speed = Math.max(speed, distance(last, p) * 2)
      last = p.clone()
      angle = Math.max(angle, Math.abs(ship.rotation.y - 1))
      for (const [x, z] of piles) {
        ship.worldToLocal(local.set(x, 0, z))
        const dx = Math.abs(local.x)
        const dz = Math.abs(local.z)
        const gap = (w: number, l: number) => Math.hypot(Math.max(0, dx - w), Math.max(0, dz - l)) - 0.45
        fender = Math.min(fender, gap(5.52, 16.5), gap(3.8, 22))
      }
      for (const v of ships.root.children) {
        if (!v.visible) continue
        local
          .copy(p)
          .sub(v.position)
          .applyAxisAngle(new Vector3(0, 1, 0), -v.rotation.y)
        clearance = Math.min(
          clearance,
          Math.hypot(Math.max(0, Math.abs(local.x) - 6), Math.max(0, Math.abs(local.z) - 55)) - 23,
        )
      }
      for (const side of [-1, 1])
        for (const end of [-1, 1]) {
          const q = ship.localToWorld(local.set(side * 4.2, 0, end * 15.8))
          for (const bank of banks) margin = Math.min(margin, bank.project(q).separation)
        }
      if (t % 168 > 64) {
        expect(ship.getObjectByName('Klappe Ost')!.localToWorld(local.set(0, 0, 5.5)).y).toBeGreaterThan(
          1.7,
        )
        expect(
          ship.getObjectByName('Klappe West')!.localToWorld(local.set(0, 0, 5.5)).y,
        ).toBeGreaterThan(1.7)
      }
    }
    expect(speed).toBeGreaterThan(2)
    expect(speed).toBeLessThan(4.17)
    expect(angle).toBeLessThan(0.82)
    expect(clearance).toBeGreaterThan(32)
    expect(fender).toBeGreaterThan(0.85)
    expect(margin).toBeGreaterThan(2)
    dispose()
    ships.dispose()
  })

  it('carries bikes and cars, reverses the wash, and repeats after a seek', () => {
    const { root, update, dispose } = createFerry(course, ground)
    const ship = root.getObjectByName('Michaela II')!
    const wake = root.getObjectByName('Fahrwasser')!
    const poses = []
    for (const t of [116, 284, 116 + 336 * 81]) {
      update(-3025, -7550, t)
      expect(wake.visible).toBe(true)
      let cars = 0,
        bikes = 0
      root.traverseVisible((node) => {
        if (distance(node.getWorldPosition(new Vector3()), ship.position) < 16) {
          if (node.name === 'Pkw') cars++
          if (node.name === 'Radgruppe') bikes++
        }
      })
      expect(cars).toBeGreaterThanOrEqual(3)
      expect(bikes).toBeGreaterThan(0)
      poses.push({ p: ship.position.clone(), heading: wake.getWorldDirection(new Vector3()) })
    }
    expect(poses[0].heading.dot(poses[1].heading)).toBeLessThan(-0.8)
    expect(poses[0].p.distanceTo(poses[2].p)).toBeLessThan(1e-6)
    update(east.x, east.z, 200)
    expect(wake.visible).toBe(false)
    dispose()
  })

  it('animates the radar, flags and wake from the same clock, including after a pause or seek', () => {
    const ferry = createFerry(course, ground)
    const sample = (t: number) => {
      ferry.update(-3024, -7522, t)
      const mast = ferry.root.getObjectByName('Mast und Flaggen') as Mesh
      const foam = ferry.root.getObjectByName('Fahrwasser') as Mesh<BufferGeometry, ShaderMaterial>
      const position = mast.geometry.attributes.position
      let flag = 0,
        radar = 0
      for (let i = 0; i < position.count; i++) {
        if (position.getY(i) > 10) radar = Math.max(radar, position.getX(i))
        if (position.getZ(i) < -8) flag = Math.max(flag, position.getX(i))
      }
      return {
        flag,
        radar,
        time: foam.material.uniforms.seconds.value,
        power: foam.material.uniforms.power.value,
      }
    }
    const a = sample(106)
    expect(sample(106)).toEqual(a)
    const b = sample(106.5)
    expect(b.time).toBeGreaterThan(a.time)
    expect(b.radar).not.toBeCloseTo(a.radar, 2)
    expect(b.flag).not.toBeCloseTo(a.flag, 2)
    expect(sample(66).power).toBeLessThan(a.power)
    expect(sample(106)).toEqual(a)
    ferry.dispose()
  })

  it('protects the two approach roads, respects the riding corridor, culls and releases resources', () => {
    const { root, update, dispose } = createFerry(course, ground)
    const scene = new Group().add(root)
    const route = new Path(course.route, false)
    for (const p of [west, east, { x: -3210, z: -7638 }, { x: -2869, z: -7398 }]) {
      expect(exclusions.some((e) => distance(e, p) < e.radius)).toBe(true)
    }
    for (const p of exclusions) expect(route.project(p).separation - p.radius).toBeGreaterThan(3)
    update(0, 0, 40)
    expect(root.visible).toBe(false)
    const visible = (x: number, z: number) => {
      update(x, z, 116)
      let triangles = 0,
        calls = 0
      root.traverseVisible((o) => {
        if (o instanceof Mesh) {
          expect(o.geometry.attributes.position.array.every(Number.isFinite)).toBe(true)
          triangles += o.geometry.index.count / 3
          calls++
        }
      })
      expect(calls).toBeLessThan(24)
      return triangles
    }
    const near = visible(-3025, -7550)
    expect(near).toBeLessThan(48000)
    expect(visible(-2200, -7550)).toBeLessThan(near / 3)
    const wake = root.getObjectByName('Fahrwasser') as Mesh<BufferGeometry, ShaderMaterial>
    let disposed = 0
    for (const resource of [wake.geometry, wake.material, wake.material.uniforms.grainMap.value]) {
      resource.addEventListener('dispose', () => disposed++)
    }
    dispose()
    dispose()
    expect(disposed).toBe(3)
    expect(scene.children).toHaveLength(0)
    expect(root.children).toHaveLength(0)
  })
})

it('carries the green-over-white pair through the crossing and reverses the side lights', () => {
  const ferry = createFerry(course, ground)
  const boat = ferry.root.getObjectByName('Michaela II')!
  ferry.setDusk(true)
  const data = ferry.reflectionLights
  for (const t of [116, 284]) {
    ferry.update(-3025, -7550, t)
    const eye = boat.localToWorld(new Vector3(110, 0, 0))
    ferry.update(eye.x, eye.z, t)
    const lenses = []
    for (let i = 0; i < data.length; i += 6) {
      if (data[i + 3] === 0) continue
      const local = boat.worldToLocal(new Vector3().fromArray(data, i))
      if (Math.abs(local.z) < 17 && local.y > 6)
        lenses.push({ ...local, r: data[i + 3], g: data[i + 4] })
    }
    const [upper, lower, side] = lenses.sort((a, b) => b.y - a.y)
    expect(lenses).toHaveLength(3)
    expect(upper.y - lower.y).toBeCloseTo(1, 1)
    expect(upper.g).toBeGreaterThan(upper.r * 10)
    expect(lower.r / lower.g).toBeCloseTo(1.13, 1)
    expect(side.x).toBeCloseTo(5.53)
    expect(side.r > side.g).toBe(t === 116)
  }
  ferry.update(0, 0, 116)
  expect(data.every((v) => v === 0)).toBe(true)
  ferry.dispose()
})

it('lights the Fährerweg signal only towards arrivals and follows the boarding window', () => {
  const stage = createFerry(course, ground)
  stage.setDusk(true)
  const data = stage.reflectionLights
  const signal = stage.root.children.find((m) => m.name === 'Freigabe' && m.position.x > -2900)!
  const { x, y, z } = signal.position
  function face(time: number, offset: number) {
    stage.update(x, z + offset, time)
    for (let i = 0; i < data.length; i += 6) {
      if (Math.hypot(data[i] - x, data[i + 2] - z) < 0.2) {
        return { height: data[i + 1], green: data[i + 4] > data[i + 3] }
      }
    }
  }
  expect(face(194, 12)).toEqual({ height: expect.closeTo(y), green: false })
  expect(face(195, 12)).toEqual({ height: expect.closeTo(y - 0.61), green: true })
  expect(face(195, -12)).toBeUndefined()
  expect(face(215, 12)).toEqual({ height: expect.closeTo(y), green: false })
  stage.dispose()
})
