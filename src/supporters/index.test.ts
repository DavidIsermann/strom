import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { Group, InstancedMesh, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { columns, decodeStrip, groundSampler, rows, strips, type Tile } from '../fernrelief/field'
import * as course from '../long-course'
import { fanSpots } from '../messe'
import { bone, shoulder, sideOffset } from '../promenade-people/rig'
import { Path, offset } from '../world/path'
import { cast } from './groups'
import { createSupporters } from './index'
import { grip, handSpan, matchKit } from './kit'
import { createFanPose, type Ground } from './pose'
import { kits } from './print'

const out = new Path(course.route.slice(0, 1000), false)
const back = new Path(course.route.slice(-1000), false)
const slope = (x: number, z: number) => 7 + 0.06 * (x + 2600) - 0.08 * (z + 3100)
const fans = cast(course.route)

describe('Stockum · supporters', () => {
  it('uses every meeting point and keeps companions clear of one another and the fairground flagpoles', () => {
    expect(fans).toHaveLength(18)
    expect(fanSpots.map((_, n) => fans.filter((fan) => fan.group === n).length)).toEqual([
      2, 3, 3, 3, 2, 3, 2,
    ])
    let nearest = Infinity
    for (let t = 0; t < 40; t += 0.25) {
      const poses = fans.map(({ sample, offset }) => sample(t + offset))
      for (const [i, p] of poses.entries()) {
        for (const spot of fanSpots) {
          nearest = Math.min(nearest, Math.hypot(p.x - spot.x - 4.5, p.z - spot.z + 1.6))
        }
        for (let j = 0; j < i; j++) {
          nearest = Math.min(nearest, Math.hypot(p.x - poses[j].x, p.z - poses[j].z))
        }
      }
    }
    expect(nearest).toBeGreaterThan(0.9)
  })

  it('rejects a future lane crossing a group even between widely spaced samples', () => {
    const { x, z } = fanSpots[1]
    const crossed = cast([
      { x: x + 120, y: 7, z },
      { x: x - 120, y: 7, z },
    ])
    expect(crossed.some((f) => f.group === 1)).toBe(false)
    expect(crossed.some((f) => f.group === 6)).toBe(true)
  })

  it('keeps every vertex, including fingertips and cloth, outside both lanes', () => {
    const pose = createFanPose(slope)
    const models = kits.map((kit) => matchKit(kit, 2))
    const v = new Vector3(),
      alt = new Vector3()
    let minimum = Infinity
    for (const { kit, sample, offset, look, gaze, wave } of fans) {
      const model = models[kits.indexOf(kit)]
      const points = model.getAttribute('position'),
        binding = model.getAttribute('figureJoints')
      let maxRadius2 = 0,
        separation = Infinity
      for (let i = 0; i < 96; i++) {
        const t = i * 0.39
        const state = sample(t + offset)
        const joints = pose(kit, look, state, t, gaze, wave)
        separation = Math.min(separation, out.project(state).separation, back.project(state).separation)
        for (let k = 0; k < points.count; k++) {
          const joint = joints[binding.getX(k)]
          if (!joint.elements[15]) continue // collapsed accessory, e.g. no glasses
          v.fromBufferAttribute(points, k).applyMatrix4(joint)
          const mix = binding.getZ(k)
          if (mix) v.lerp(alt.fromBufferAttribute(points, k).applyMatrix4(joints[binding.getY(k)]), mix)
          maxRadius2 = Math.max(maxRadius2, (v.x * look.width) ** 2 + (v.z * look.height) ** 2)
        }
      }
      const radius = Math.sqrt(maxRadius2)
      expect(radius).toBeLessThan(kit === 'classic' ? 1.86 : 0.92)
      minimum = Math.min(minimum, separation - radius)
    }
    expect(minimum).toBeGreaterThan(3.4)
    for (const model of models) model.dispose()
  })

  it('keeps the grips attached through scarf and flag swings', () => {
    const pose = createFanPose(slope)
    for (const { kit, sample, look, gaze, wave } of fans) {
      if (kit !== 'terrace' && kit !== 'classic') continue
      for (let i = 0; i < 50; i++) {
        const t = i * 0.116
        const joints = pose(kit, look, sample(t), t, gaze, wave)
        for (const side of kit === 'terrace' ? [0, 1] : [1]) {
          const sign = 2 * side - 1
          const hand = joints[bone.hand + side * sideOffset]
          const forearm = joints[bone.elbow + side * sideOffset]
          const handle = new Vector3(kit === 'terrace' ? handSpan * sign : 0, 0, 0).applyMatrix4(
            joints[grip],
          )
          // The shaft or selvage crosses all four fingers. A hand anchored
          // only at the centre of its palm can turn through the fabric.
          const across = new Vector3(0, 0, -1).transformDirection(hand)
          const shaft = kit === 'terrace' ? new Vector3(sign, 0, 0) : new Vector3(0, 1, 0)
          expect(across.dot(shaft.transformDirection(joints[grip]))).toBeGreaterThan(0.999)
          const palm = new Vector3(sign * shoulder, -0.157, 0).applyMatrix4(hand)
          expect(palm.distanceTo(handle)).toBeLessThan(0.001)
          const wrist = new Vector3(sign * shoulder, -0.081, 0)
          expect(wrist.clone().applyMatrix4(hand).distanceTo(wrist.applyMatrix4(forearm))).toBeLessThan(
            0.001,
          )
        }
      }
    }
  })

  function verifyFeet(ground: Ground, portrait = false) {
    const pose = createFanPose(ground)
    const world = new Matrix4(),
      v = new Vector3()
    const soles = kits.map((kit) => {
      const model = matchKit(kit, 2, portrait)
      const pos = model.getAttribute('position'),
        binding = model.getAttribute('figureJoints')
      const sole = []
      for (let i = 0; i < pos.count; i++) {
        const joint = binding.getX(i)
        if (joint === bone.foot || joint === bone.foot + sideOffset) {
          sole.push({ joint, point: new Vector3().fromBufferAttribute(pos, i) })
        }
      }
      model.dispose()
      return sole
    })
    let error = 0
    for (const { kit, sample, offset, look, gaze, wave } of fans) {
      for (let i = 0; i < 360; i++) {
        const t = i * 0.103
        const state = sample(t + offset)
        const joints = pose(kit, look, state, t, gaze, wave)
        world.makeRotationY(state.heading).scale(v.set(look.width, look.height, look.height))
        world.setPosition(state.x, ground(state.x, state.z), state.z)
        let lowest = Infinity
        for (const { joint, point } of soles[kits.indexOf(kit)]) {
          v.copy(point).applyMatrix4(joints[joint]).applyMatrix4(world)
          lowest = Math.min(lowest, v.y - ground(v.x, v.z))
        }
        error = Math.max(error, Math.abs(lowest))
      }
    }
    expect(error).toBeLessThan(0.012)
  }

  it('plants a sole through steps and turns on a 10% compound grade', () => verifyFeet(slope))
  it('plants the fitted trainers through steps and turns on a 10% compound grade', () =>
    verifyFeet(slope, true))

  const cache = process.env.FERNRELIEF_CACHE
  it.skipIf(!cache)('plants the shoes on the actual local fernrelief triangles', () => {
    const strip = strips - 1
    const tiles = new Array<Tile>((strip * columns * rows) / strips)
    tiles.push(...decodeStrip(gunzipSync(readFileSync(cache + '/' + strip + '.bin')), strip))
    const ground = groundSampler({ tiles, width: columns, depth: rows })
    verifyFeet(ground)
    verifyFeet(ground, true)
  })

  it.each([
    ['outbound', out],
    ['return', back],
  ] as const)('frames both props and bounds ride cost · %s', (_, path) => {
    const stage = createSupporters(course, slope)
    const camera = new PerspectiveCamera(49.5, 16 / 9, 0.12, 4250)
    const pose = createFanPose(slope)
    for (const { kit, group, sample, look, gaze, wave } of fans) {
      if (kit !== 'terrace' && kit !== 'classic') continue
      const d = path.project(fanSpots[group]).distance - 18
      const eye = offset(path.at(d), -0.58, 1.88)
      const aim = offset(path.at(d + 8.59), 0.45, 1.33)
      camera.position.set(eye.x, eye.y, eye.z)
      camera.lookAt(aim.x, aim.y, aim.z)
      camera.updateMatrixWorld()
      for (let t = 0; t < 4; t += 0.25) {
        const state = sample(t)
        const joints = pose(kit, look, state, t, gaze, wave)
        const world = new Matrix4()
          .makeRotationY(state.heading)
          .scale(new Vector3(look.width, look.height, look.height))
          .setPosition(state.x, path.at(d).y - 0.12, state.z)
        const center = kit === 'terrace' ? new Vector3() : new Vector3(0.28, 0.65, 0)
        center.applyMatrix4(joints[grip]).applyMatrix4(world).project(camera)
        expect(Math.max(Math.abs(center.x), Math.abs(center.y), center.z)).toBeLessThan(1)
      }
    }
    const start = path.project(fanSpots[path === out ? 0 : 4]).distance - 170
    let peak = 0,
      calls = 0,
      shadows = 0
    for (let i = 0; i <= 620; i++) {
      const { x, z } = path.at(start + i)
      stage.update(x, z, i / 9)
      let triangles = 0,
        draws = 0,
        casts = 0
      for (const mesh of stage.root.children as Mesh[]) {
        if (!mesh.visible) continue
        draws++
        if (mesh.castShadow) casts++
        triangles +=
          mesh instanceof InstancedMesh
            ? (mesh.count * mesh.geometry.index!.count) / 3
            : mesh.geometry.drawRange.count / 3
      }
      calls = Math.max(calls, draws)
      shadows = Math.max(shadows, casts)
      peak = Math.max(peak, triangles)
    }
    expect(peak).toBeGreaterThan(10000)
    expect(peak).toBeLessThan(32000)
    expect(calls).toBeLessThanOrEqual(12)
    expect(shadows).toBeLessThanOrEqual(7)
    stage.dispose()
  })

  it('skips terrain and uploads away from Stockum and disposes resources exactly once', () => {
    const ground = vi.fn(slope)
    const stage = createSupporters(course, ground)
    const parent = new Group().add(stage.root)
    expect(stage.root.visible).toBe(false)
    expect(ground).not.toHaveBeenCalled()
    const { x, z } = fanSpots[1]
    stage.update(x, z, 0)
    expect(stage.root.visible).toBe(true)
    const resources = new Set<{ dispose(): void }>()
    for (const mesh of stage.root.children as Mesh[]) {
      const geometry = mesh.geometry
      resources.add(geometry)
      for (const material of [mesh.material].flat()) {
        resources.add(material)
        if ('map' in material && material.map) resources.add(material.map as { dispose(): void })
      }
      if (mesh instanceof InstancedMesh) {
        resources.add(mesh)
        resources.add(mesh.customDepthMaterial!)
        for (const a of Object.values(geometry.attributes))
          expect(a.array.every(Number.isFinite)).toBe(true)
      }
    }
    ground.mockClear()
    stage.update(0, 0, 3)
    expect(stage.root.children.every((mesh) => !mesh.visible)).toBe(true)
    expect(ground).not.toHaveBeenCalled()
    const spies = [...resources].map((resource) => vi.spyOn(resource, 'dispose'))
    stage.dispose()
    stage.dispose()
    stage.update(x, z, 5)
    expect(ground).not.toHaveBeenCalled()
    expect(parent.children).toHaveLength(0)
    expect(stage.root.children).toHaveLength(0)
    for (const spy of spies) expect(spy).toHaveBeenCalledOnce()
  })
})
