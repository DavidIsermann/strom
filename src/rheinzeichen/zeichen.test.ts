import { describe, expect, it } from 'vitest'
import {
  Mesh,
  PerspectiveCamera,
  ShaderLib,
  Vector3,
  type MeshStandardMaterial,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three'
import { circuits, wittlaer759 } from '../world/course'
import { rideCamera } from '../world/rideCamera'
import { createRiverSigns, lettering, stations } from './index'
import { frontLens } from '../rider/bicycle'

describe('Leinpfad', () => {
  const course = circuits.long
  it('keeps the complete 759 inside the 920 × 535 chase pan at the milestone', () => {
    const p = course.at(wittlaer759)
    const signs = createRiverSigns(course, () => p.y)
    signs.setDusk(true)
    signs.update(p.x, p.z, 0)
    const { eye, target, fov } = rideCamera(course, wittlaer759, 'chase')
    const camera = new PerspectiveCamera(fov, 920 / 535, 0.12, 4250)
    camera.position.copy(eye)
    camera.lookAt(target.x, target.y, target.z)
    camera.updateMatrixWorld()
    const board = signs.root.children.find((m) => m.visible) as Mesh
    const { position, uv } = board.geometry.attributes
    const { left, step, scale } = lettering(759)
    // Outer stroke bounds in the atlas, including half the 16-unit pen.
    for (const x of [left - 8 * scale, left + 2 * step + 70 * scale]) {
      const t = (x / 864 - uv.getX(0)) / (uv.getX(1) - uv.getX(0))
      for (const y of [0.4, 1.6]) {
        const point = new Vector3().fromBufferAttribute(position, 0)
        point.lerp(new Vector3().fromBufferAttribute(position, 1), t)
        point.y += y
        point.project(camera)
        expect(Math.abs(point.x)).toBeLessThan(0.99)
        expect(Math.abs(point.y)).toBeLessThan(1)
      }
    }
    signs.dispose()
  })

  it('tracks the handlebar on approach and clears the return after a jump or light switch', () => {
    const signs = createRiverSigns(course, () => 3.5)
    const mat = (signs.root.children[0] as Mesh).material as MeshStandardMaterial
    const shader = { ...ShaderLib.standard, uniforms: {} } as WebGLProgramParametersWithUniforms
    mat.onBeforeCompile(shader, {} as WebGLRenderer)
    const { dusk, lens, tangent } = shader.uniforms
    expect(dusk.value).toBe(false)
    expect(mat.emissive.getHex()).toBe(0)
    signs.setDusk(true)
    expect(dusk.value).toBe(true)
    for (const { at } of stations) {
      const p = course.at(at - 8, 3.8)
      signs.update(p.x, p.z, 0)
      const heading = new Vector3(p.dx, course.grade(at - 8) / 100, p.dz)
      const expected = new Vector3(p.x, p.y + frontLens.y, p.z).addScaledVector(heading, -frontLens.z)
      expect(tangent.value.distanceTo(heading)).toBeLessThan(0.005)
      expect(lens.value.distanceTo(expected)).toBeLessThan(0.01)
      const far = course.at(at - 50)
      signs.update(far.x, far.z, 0)
      expect(tangent.value.length()).toBe(0)
    }
    signs.setDusk(false)
    expect(dusk.value).toBe(false)
    signs.dispose()
  })
  it('faces the water, with readable numerals from the approaching cycle path', () => {
    const signs = createRiverSigns(course, () => 3.5)
    expect(signs.root.visible).toBe(false)
    for (const { km, at } of stations) {
      const p = course.at(at - 7)
      signs.update(p.x, p.z, 7)
      const meshes = signs.root.children.filter((m) => m.visible)
      expect(meshes).toHaveLength(1)
      const mesh = meshes[0] as Mesh
      expect(mesh.name).toBe('Rheinkilometer ' + km)
      const pos = mesh.geometry.getAttribute('position')
      const a = new Vector3().fromBufferAttribute(pos, 0)
      const b = new Vector3().fromBufferAttribute(pos, 1)
      const c = new Vector3().fromBufferAttribute(pos, 2)
      expect(a.distanceTo(b)).toBeCloseTo(4.5, 2)
      expect(b.distanceTo(c)).toBeCloseTo(2, 2)
      const front = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a))
      expect(front.dot(new Vector3(p.x, p.y, p.z).sub(a))).toBeGreaterThan(0)
    }
    signs.dispose()
    expect(signs.root.children).toHaveLength(0)
  })
  it('avoids a cut in the chase camera and respects reduced motion at the sign', () => {
    let last = rideCamera(course, wittlaer759 - 50, 'chase')
    let largest = 0
    for (let d = -49.9; d < 50; d += 0.1) {
      const view = rideCamera(course, wittlaer759 + d, 'chase')
      const fixed = rideCamera(course, wittlaer759 + d, 'chase', true)
      const shift = Math.hypot(view.eye.x - last.eye.x, view.eye.z - last.eye.z)
      expect(shift).toBeLessThan(0.16)
      largest = Math.max(largest, Math.hypot(fixed.eye.x - view.eye.x, fixed.eye.z - view.eye.z))
      last = view
    }
    expect(largest).toBeGreaterThan(1.5)
    expect(largest).toBeLessThan(3)
  })
})
