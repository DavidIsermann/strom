import { Group, Mesh, SkinnedMesh, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { circuits } from '../world/course'
import { createCyclingLife } from './index'

function closeUp() {
  const life = createCyclingLife(circuits.city, () => 0)
  const { x, z } = circuits.city.at(0)
  function frame(t: number) {
    life.update(x, z, t)
    life.root.updateMatrixWorld(true)
    const riders: SkinnedMesh[] = []
    life.root.traverseVisible((obj) => {
      if (obj instanceof SkinnedMesh) riders.push(obj)
    })
    expect(riders).toHaveLength(1)
    return riders[0]
  }
  return { life, frame }
}

describe('Rheinradweg', () => {
  it('articulates both wheels, crank, knees and shoes, even at low detail', () => {
    const { life, frame } = closeUp()
    for (const t of [0, 14, 20]) {
      const rider = frame(t)
      const bone = (name: string) => rider.skeleton.getBoneByName(name)!
      const point = (name: string) => rider.worldToLocal(bone(name).getWorldPosition(new Vector3()))
      const wheel = bone('front').rotation.x,
        rear = bone('rear').rotation.x
      const crank = bone('crank').rotation.x
      const left = point('left knee'),
        right = point('right knee')
      const start = rider.position.clone()
      frame(t + 0.12)
      const distance = start.distanceTo(rider.position)
      expect((wheel - bone('front').rotation.x) * 0.35).toBeCloseTo(distance, 1)
      expect((rear - bone('rear').rotation.x) * 0.35).toBeCloseTo(distance, 1)
      expect(crank - bone('crank').rotation.x).toBeGreaterThan(0.45)
      expect(left.distanceTo(point('left knee'))).toBeGreaterThan(0.01)
      expect(right.distanceTo(point('right knee'))).toBeGreaterThan(0.01)
      for (const side of ['left', 'right']) {
        const pedal = point(side + ' pedal')
        const knee = point(side + ' knee')
        const ankle = point(side + ' ankle')
        expect(pedal.distanceTo(ankle)).toBeCloseTo(0.12, 1)
        expect(knee.distanceTo(ankle)).toBeGreaterThan(0.38)
        expect(knee.distanceTo(ankle)).toBeLessThan(0.46)
        expect(knee.z).toBeLessThan(ankle.z)
      }
    }
    life.dispose()
  })

  it('keeps animated geometry at human scale, on the ground and inside the cycle lane', () => {
    const { life, frame } = closeUp()
    frame(0)
    for (const t of [18.5, 19, 19.5, 20, 20.5, 21]) {
      const rider = frame(t)
      rider.computeBoundingBox()
      const { min, max } = rider.boundingBox!
      expect(Math.max(-min.x, max.x)).toBeLessThan(0.4)
      expect(max.y).toBeGreaterThan(1.63)
      expect(max.y).toBeLessThan(1.94)
      expect(min.y).toBeCloseTo(0, 2)
      expect(max.z - min.z).toBeGreaterThan(1.65)
      expect(max.z - min.z).toBeLessThan(2.1)
    }
    life.dispose()
  })

  it('reduces distant triangles, casts near shadows and keeps a two-rider pass under budget', () => {
    const course = circuits.city
    const life = createCyclingLife(course, () => 0)
    const { x, z } = course.at(4120)
    let peak = 0,
      calls = 0,
      near = 0,
      far = 0
    for (let i = 0; i < 190; i++) {
      life.update(x, z, i * 0.1)
      let triangles = 0,
        count = 0
      life.root.traverseVisible((obj) => {
        if (!(obj instanceof Mesh)) return
        const n =
          ((obj.geometry.index?.count ?? obj.geometry.attributes.position.count) / 3) * (obj.count ?? 1)
        triangles += n * (obj.castShadow ? 2 : 1)
        count += obj.castShadow ? 2 : 1
        if (obj instanceof SkinnedMesh && obj.castShadow) near = Math.max(near, n)
      })
      if (!i) far = triangles
      peak = Math.max(peak, triangles)
      calls = Math.max(calls, count)
    }
    expect(far).toBeGreaterThan(0)
    expect(far).toBeLessThan(6000)
    expect(near).toBeGreaterThan(far)
    expect(peak).toBeLessThan(60000)
    expect(calls).toBeLessThanOrEqual(5)
    life.dispose()
  })

  it('detaches and releases all encountered geometry, skeletons and materials only once', () => {
    const course = circuits.city
    const life = createCyclingLife(course, () => 0)
    const parent = new Group().add(life.root)
    const resources = new Map<{ dispose(): void }, number>()
    for (const d of [0, 395, 815, 4120]) {
      const { x, z } = course.at(d)
      for (let t = 0; t < 27; t += 0.5) {
        life.update(x, z, d + t)
        life.root.traverseVisible((obj) => {
          if (!(obj instanceof Mesh)) return
          for (const asset of [
            obj.geometry,
            obj.material,
            ...(obj instanceof SkinnedMesh ? [obj.skeleton] : []),
          ]) {
            if (resources.has(asset)) continue
            resources.set(asset, 0)
            const dispose = asset.dispose.bind(asset)
            asset.dispose = () => {
              resources.set(asset, resources.get(asset)! + 1)
              dispose()
            }
          }
        })
      }
    }
    expect(resources.size).toBeGreaterThan(0)
    life.dispose()
    life.dispose()
    expect(parent.children).toHaveLength(0)
    expect(life.root.children).toHaveLength(0)
    expect([...resources.values()].every((n) => n === 1)).toBe(true)
  })
})

it('varies outfits between encounters with the same bicycle, reusing the draw buffers', () => {
  const course = circuits.city
  const life = createCyclingLife(course, () => 0)
  function marketAt(d: number) {
    const p = course.at(d)
    life.update(p.x, p.z, d)
    const meshes: Mesh[] = []
    life.root.traverseVisible((o) => {
      if (o instanceof SkinnedMesh) meshes.push(o)
    })
    const geometry = meshes[0].geometry
    return { geometry, colors: Array.from(geometry.getAttribute('color').array) }
  }
  const a = marketAt(0),
    b = marketAt(1150)
  expect(a.geometry === b.geometry).toBe(true)
  expect(a.colors.some((c, i) => Math.abs(c - b.colors[i]) > 0.15)).toBe(true)
  expect(marketAt(0).colors).toEqual(a.colors)
  life.dispose()
})

it('rolls actual tyre vertices and keeps both cleats attached throughout each pedal stroke', () => {
  const course = circuits.city
  const life = createCyclingLife(course, () => 0)
  for (const [gate, speed] of [
    [0, 4.6],
    [395, 6.6],
    [815, 5.2],
    [1670, 7.3],
  ]) {
    const p = course.at(gate)
    life.update(p.x, p.z, gate)
    let front = -1,
      rear = -1
    let previous: Vector3[] = []
    for (let i = 0; i < 32; i++) {
      const travel = (gate ? 126 : 98) - 10 + i * 0.25
      life.update(p.x, p.z, gate + travel / speed)
      life.root.updateMatrixWorld(true)
      const m = life.root.children.find(
        (obj) => obj instanceof SkinnedMesh && obj.visible,
      ) as SkinnedMesh
      if (!i) {
        const pos = m.geometry.getAttribute('position')
        for (let v = 0; v < pos.count; v++) {
          if (pos.getY(v) < 0.001) {
            if (pos.getZ(v) < 0) front = v
            else rear = v
          }
        }
        expect(Math.min(front, rear)).toBeGreaterThan(-1)
      }
      const now = [front, rear].map((index) => m.getVertexPosition(index, new Vector3()))
      for (let j = 0; j < previous.length; j++) {
        // A 25 cm advance subtends a chord of just under 24.5 cm on 700c tyres.
        expect(previous[j].distanceTo(now[j])).toBeCloseTo(0.245, 2)
      }
      previous = now
      for (const side of ['left', 'right']) {
        const ankle = m.skeleton.getBoneByName(side + ' ankle')!
        const pedal = m.skeleton.getBoneByName(side + ' pedal')!
        const shoe = ankle.localToWorld(new Vector3(0, -0.084, -0.086))
        expect(shoe.distanceTo(pedal.getWorldPosition(new Vector3()))).toBeLessThan(0.001)
      }
    }
  }
  life.dispose()
})

it('keeps a distant solo rider under 2200 triangles', () => {
  const { life, frame } = closeUp()
  const mesh = frame(0)
  expect(mesh.geometry.index!.count / 3).toBeLessThan(2200)
  life.dispose()
})

it('lifts the leading cyclist’s left glove for the greeting, then returns to the hood', () => {
  const course = circuits.city
  const life = createCyclingLife(course, () => 0)
  const p = course.at(4120)
  function gloveHeight(gap: number) {
    life.update(p.x, p.z, (126 - gap) / 7.8)
    life.root.updateMatrixWorld(true)
    const m = life.root.children.find(
      (o) => o instanceof SkinnedMesh && o.visible && o.name.endsWith('road'),
    ) as SkinnedMesh
    const finger = m.skeleton.getBoneByName('left fingers')
    return finger ? m.worldToLocal(finger.getWorldPosition(new Vector3())).y : 0
  }
  const rest = gloveHeight(126)
  const raised = gloveHeight(7)
  const after = gloveHeight(-3)
  expect(raised - rest).toBeGreaterThan(0.14)
  expect(raised - rest).toBeLessThan(0.29)
  expect(after).toBeCloseTo(rest, 3)
  life.dispose()
})
