import { InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { createPeople, type Pedestrian } from './index'
import { createMotion } from './motion'
import { bone, createRig, hipX, pack, phone, shoulder, sideOffset, soleBack, soleFront } from './rig'
import { dress } from './wardrobe'

const person: Pedestrian = {
  x: 0,
  y: 0,
  z: 0,
  heading: 0,
  action: 'walk',
  path: [{ x: 0, y: 0, z: -8.2 }],
}

describe('promenade animation', () => {
  it.each(['walk', 'run'] as const)(
    'locks heel and toe through %s launch, braking and reversal',
    (action) => {
      const walker = { ...person, action }
      const pose = createRig()
      const o = { ...dress(walker, 3), width: 0.91, height: 1.04 }
      o.stride = (action === 'walk' ? 1.37 : 2.02) * o.height
      const sample = createMotion(walker, o.speed)
      const duration = sample(0).trip!.duration
      const world = new Matrix4()
      const scale = new Vector3(o.width, o.height, o.height)
      const prev = Array.from({ length: 4 }, () => new Vector3())
      const point = new Vector3()
      let maxSlide = 0,
        contacts = 0,
        maxLift = 0
      const bins = [0, 0, 0, 0]
      for (let i = 0; i <= (duration + 1.6) * 120; i++) {
        const time = i / 120
        const state = sample(time)
        const joints = pose(o, state, time)
        world.makeRotationY(state.heading).scale(scale).setPosition(state.x, state.y, state.z)
        let floor = Infinity
        for (let k = 0; k < 4; k++) {
          const side = k >> 1
          const joint = joints[bone.foot + sideOffset * side]
          point
            .set(hipX * (2 * side - 1), -0.95, k % 2 ? soleBack : -soleFront)
            .applyMatrix4(joint)
            .applyMatrix4(world)
          floor = Math.min(floor, point.y)
          if (i && point.y < 1e-8 && prev[k].y < 1e-8) {
            maxSlide = Math.max(maxSlide, point.distanceTo(prev[k]))
            bins[time < 0.52 ? 0 : time < duration - 0.52 ? 1 : time < duration ? 2 : 3]++
            contacts++
          }
          prev[k].copy(point)
        }
        maxLift = Math.max(maxLift, floor)
      }
      expect(contacts).toBeGreaterThan(240)
      expect(Math.min(...bins)).toBeGreaterThan(12)
      expect(maxSlide).toBeLessThan(0.0001)
      if (action === 'walk') expect(maxLift).toBeLessThan(0.001)
    },
  )

  it('keeps wrists continuous through the turn and reproduces the pose on a seek', () => {
    const pose = createRig()
    const o = { ...dress(person, 1), phone: false }
    const sample = createMotion(person, o.speed)
    const point = new Vector3(),
      previous = new Vector3()
    let velocity = 0,
      acceleration = 0
    const previousDelta = new Vector3(),
      delta = new Vector3()
    for (let i = 0; i < 1200; i++) {
      const time = i / 120
      const state = sample(time)
      const joints = pose(o, state, time)
      point.set(-shoulder, -0.081, 0).applyMatrix4(joints[bone.hand])
      delta.subVectors(point, previous)
      if (i > 1) {
        velocity = Math.max(velocity, delta.length())
        acceleration = Math.max(acceleration, delta.distanceTo(previousDelta))
      }
      previous.copy(point)
      previousDelta.copy(delta)
    }
    expect(velocity).toBeLessThan(0.04)
    expect(acceleration).toBeLessThan(0.003)
    const at = (time: number) => pose(o, sample(time), time).map((m) => m.toArray())
    const first = at(2.49)
    at(1e4)
    expect(at(2.49)).toEqual(first)
  })

  it('attaches phone, cup and bag to the right bones and clears stale props', () => {
    const pose = createRig(),
      o = dress(person, 2)
    const sample = createMotion(person, o.speed)
    const state = sample(2)
    const withPhone = pose({ ...o, phone: true, pack: true, cup: false }, state, 2)
    const grip = new Vector3(shoulder - 0.034, -0.149, -0.029).applyMatrix4(
      withPhone[bone.hand + sideOffset],
    )
    expect(grip.distanceTo(new Vector3().setFromMatrixPosition(withPhone[phone]))).toBeLessThan(1e-8)
    expect(withPhone[pack]).toEqual(withPhone[bone.spine])
    const seated = pose(
      { ...o, sitting: true, cup: true, pack: false, phone: false },
      createMotion({ ...person, action: 'sit' }, 1)(3),
      3,
    )
    expect(seated[pack].elements.every((v) => v === 0)).toBe(true)
    expect(seated[phone].elements.every((v) => v === 0)).toBe(true)
    expect(new Vector3(0, 1, 0).transformDirection(seated[bone.cup]).y).toBeCloseTo(1)
  })
})

describe('shared rendering resources', () => {
  it('resumes expressions on the same timeline after a LOD switch', () => {
    const actor = { ...person, action: 'stand' as const }
    const crowd = createPeople([actor])
    const o = dress(actor, 0)
    const period = 3.4 + 2.5 * o.manner
    const blink = 3 * period + 0.16 - 7 * o.phase
    const read = (time: number, z: number) => {
      crowd.update(0, z, time)
      const mesh = crowd.root.children.find(
        (m) => m instanceof InstancedMesh && m.visible,
      ) as InstancedMesh
      const info = mesh.geometry.getAttribute('personInfo')
      return [info.getZ(0), info.getW(0)]
    }
    const closed = read(blink, 3)
    expect(closed[0]).toBeCloseTo(1)
    expect(read(blink + 0.25, 3)[0]).toBe(0)
    expect(read(blink + 1, 3)[1]).not.toBe(closed[1])
    expect(read(blink, 30)).toEqual(closed)
    expect(read(blink, 3)).toEqual(closed)
    crowd.dispose()
  })

  it('uses the same atlas across detail levels and releases both maps exactly once', () => {
    const crowd = createPeople([{ ...person, action: 'stand', y: 1.45 }])
    const meshes = crowd.root.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh)
    const shade = crowd.root.children.find((m) => !(m instanceof InstancedMesh)) as Mesh
    const material = meshes[0].material
    if (!(material instanceof MeshStandardMaterial) || !material.map) throw Error('missing atlas')
    for (const mesh of meshes) {
      expect(mesh.material).toBe(material)
      const g = mesh.geometry
      expect(g.getAttribute('uv').count).toBe(g.getAttribute('position').count)
      for (const a of Object.values(g.attributes)) expect(a.array.every(Number.isFinite)).toBe(true)
    }
    const dispose = vi.spyOn(material.map, 'dispose')
    const shadeDispose = vi.spyOn(shade.geometry, 'dispose')
    crowd.update(0, 0, 2)
    expect(shade.visible).toBe(true)
    expect(shade.geometry.getAttribute('position').getY(0)).toBeCloseTo(1.459, 4)
    crowd.update(0, 29, 2)
    expect(shade.visible).toBe(false)
    expect(meshes[4].count).toBe(1)
    crowd.dispose()
    crowd.dispose()
    crowd.update(0, 0, 3)
    expect(dispose).toHaveBeenCalledOnce()
    expect(shadeDispose).toHaveBeenCalledOnce()
    expect(shade.visible).toBe(false)
  })
})
