import { describe, it, expect, vi } from 'vitest'
import * as T from 'three'
import { falloff, knee, lamplight, lightField, shoulder, stride } from './lamplight'
import { rearLens, frontLens } from '../rider/bicycle'

const point = { x: 2, y: 1, z: 8, dx: 0.6, dz: -0.8, distance: 5 }
const lamp = (x: number, y = 5, z = 0) => ({ x, y, z })
/** Light reaching a place through its grid cell, and the plain sum. */
function reach(lamps: { x: number; z: number }[], high: { x: number; z: number }[]) {
  const field = lightField(
    lamps.map((p) => lamp(p.x, 5, p.z)),
    [],
    high.map((p) => lamp(p.x, 12, p.z)),
  )
  return (px: number, pz: number) => {
    const entry = field.entry(px, pz)
    const data = field.list.image.data as Float32Array
    const first = Math.floor(entry / stride)
    let sum = 0
    for (let i = first; i < first + (entry % stride); i++)
      sum +=
        Math.max(
          0,
          1 - falloff[data[4 * i + 3]] * ((data[4 * i] - px) ** 2 + (data[4 * i + 2] - pz) ** 2),
        ) ** 2
    const all = [...lamps.map((p) => ({ ...p, k: 0 })), ...high.map((p) => ({ ...p, k: 1 }))]
    const plain = all.reduce(
      (total, p) => total + Math.max(0, 1 - falloff[p.k] * ((p.x - px) ** 2 + (p.z - pz) ** 2)) ** 2,
      0,
    )
    return { sum, plain, count: entry % stride }
  }
}
describe('fixed field of light', () => {
  it('finds the full light on both sides of every cell border and none outside', () => {
    const lamps = Array.from({ length: 60 }, (_, i) => ({
      x: -8021 + i * 7.3,
      z: 311 + 40 * Math.sin(i),
    }))
    const at = reach(lamps, [{ x: -7900, z: 320 }])
    let lit = 0
    for (let x = -8060; x < -7550; x += 1.7)
      for (let z = 250; z < 380; z += 1.9) {
        const { sum, plain } = at(x, z)
        expect(Math.abs(sum - plain)).toBeLessThan(1e-3)
        lit += +(sum > 0)
      }
    expect(lit).toBeGreaterThan(1000)
    // The grid origin is a whole metre, so borders are at x0 + 16 n.
    for (let border = -8053; border < -7550; border++)
      expect(Math.abs(at(border - 1e-4, 311).sum - at(border + 1e-4, 311).sum)).toBeLessThan(1e-3)
    expect(at(9999, 9999)).toEqual({ sum: 0, plain: 0, count: 0 })
  })
  it('stays valid without a single lamp and refuses an overfull cell', () => {
    const empty = lightField([])
    expect(empty.entry(0, 0)).toBe(0)
    expect(empty.cells.image).toMatchObject({ width: 1, height: 1 })
    expect(empty.list.image.height).toBe(1)
    empty.dispose()
    expect(() => lightField(Array.from({ length: stride }, () => lamp(0)))).toThrow('Rasterzelle')
  })
  it('caps dense groups smoothly and leaves ordinary pools unchanged', () => {
    expect(shoulder(1.4)).toBe(1.4)
    expect(shoulder(knee)).toBe(knee)
    let last = shoulder(0)
    for (let sum = 0.01; sum < 12; sum += 0.01) {
      const next = shoulder(sum)
      expect(next).toBeGreaterThan(last)
      expect(next - last).toBeLessThan(0.0101)
      last = next
    }
    expect(last).toBeLessThan(knee + 1)
  })
})
function compile(mat: T.Material) {
  const program = {
    fragmentShader: '#include <opaque_fragment>',
    uniforms: {} as Record<string, T.IUniform>,
  }
  mat.onBeforeCompile(program as Parameters<T.Material['onBeforeCompile']>[0], {} as T.WebGLRenderer)
  return program
}
it('lights mapped roads and the actual rider, preserving shader hooks and hiding the lenses in cockpit view', () => {
  const bike = new T.Group()
  const ground = new T.MeshStandardMaterial()
  ground.userData.roadLight = true
  const previous = vi.fn()
  ground.onBeforeCompile = previous
  ground.customProgramCacheKey = () => 'asphalt'
  const root = new T.Group()
  const wall = new T.MeshStandardMaterial()
  root.add(new T.Mesh(new T.PlaneGeometry(), [ground, wall]), new T.Mesh(new T.PlaneGeometry(), ground))
  const jersey = new T.MeshLambertMaterial()
  const fabric = new T.MeshStandardMaterial()
  fabric.userData.roadLight = 'figure'
  root.add(new T.Mesh(new T.SphereGeometry(), fabric))
  bike.add(new T.Mesh(new T.SphereGeometry(), jersey))
  const lights = lamplight([{ root, lamps: [lamp(2, 5, 8)], lampPositions: [lamp(3, 10, 8)] }], bike)
  const { uniforms, fragmentShader } = compile(ground)
  expect(fragmentShader).toContain('vViewPosition')
  expect(ground.customProgramCacheKey()).toContain('asphalt')
  expect(previous).toHaveBeenCalledOnce()
  expect(compile(wall).uniforms.lampFront).toBeUndefined()
  expect(compile(jersey).uniforms.lampFront).toBe(uniforms.lampFront)
  expect(compile(jersey).fragmentShader).toContain('lightOnKit(normal*mat3(viewMatrix))')
  expect(compile(fabric).fragmentShader).toContain('#define STROM_LIT_FIGURE')
  expect(fragmentShader).not.toContain('#define STROM_LIT_FIGURE')
  expect(lights.root.visible).toBe(false)
  expect(uniforms.lampFront.value.w).toBe(0)
  // One shared pair of textures. The ride itself never touches the field.
  for (const map of ['lampCells', 'lampList']) {
    expect(uniforms[map].value).toBe(compile(fabric).uniforms[map].value)
    expect(uniforms[map].value.minFilter).toBe(T.NearestFilter)
  }
  const versions = [uniforms.lampCells.value.version, uniforms.lampList.value.version]
  lights.setDusk(true)
  bike.position.set(point.x, point.y, point.z)
  bike.rotation.set(0.03, 1, 0.08)
  lights.update(point, 3, 750)
  expect(uniforms.lampTangent.value.toArray()).toEqual([point.dx, 0.03, point.dz])
  expect(uniforms.lampFront.value.y).toBeCloseTo(point.y + frontLens.y - 0.03 * frontLens.z)
  expect(uniforms.lampRider.value.x).toBeGreaterThan(0.1)
  expect(uniforms.lampDirection.value.length()).toBeCloseTo(1)
  expect(uniforms.lampDirection.value.y).toBeGreaterThan(0)
  const vertices = lights.root.geometry.getAttribute('position')
  expect(vertices.count).toBe(3)
  for (const [index, lens] of [rearLens, frontLens].entries()) {
    const actual = new T.Vector3().fromBufferAttribute(vertices, index + 1)
    expect(actual.distanceTo(lens.clone().applyMatrix4(bike.matrixWorld))).toBeLessThan(0.000001)
  }
  bike.visible = false
  lights.update(point, -2, 750)
  expect(lights.root.geometry.drawRange.count).toBe(1)
  expect(uniforms.lampTangent.value.y).toBe(-0.02)
  lights.setDusk(false)
  expect(lights.root.visible).toBe(false)
  expect(uniforms.lampFront.value.w).toBe(0)
  const disposed = vi.fn()
  expect([uniforms.lampCells.value.version, uniforms.lampList.value.version]).toEqual(versions)
  lights.root.geometry.addEventListener('dispose', disposed)
  uniforms.lampCells.value.addEventListener('dispose', disposed)
  uniforms.lampList.value.addEventListener('dispose', disposed)
  lights.dispose()
  expect(disposed).toHaveBeenCalledTimes(3)
})

it('judges a surface by its shape before relief and hooks change the normal', () => {
  const chunk = '#include <normal_fragment_maps>'
  const source = `#include <normal_fragment_begin>\n${chunk}\n#include <opaque_fragment>`
  const root = new T.Group()
  const plain = new T.MeshStandardMaterial()
  const paved = new T.MeshLambertMaterial()
  // Several roads replace the chunk with their own relief.
  paved.onBeforeCompile = (program) => {
    program.fragmentShader = program.fragmentShader.replace(chunk, 'normal = bumped;')
  }
  for (const material of [plain, paved]) {
    material.userData.roadLight = true
    root.add(new T.Mesh(new T.PlaneGeometry(), material))
  }
  const lights = lamplight([{ root }], new T.Group())
  for (const [material, change] of [
    [plain, chunk],
    [paved, 'normal = bumped;'],
  ] as const) {
    const program = { fragmentShader: source, uniforms: {} }
    material.onBeforeCompile(program as never, {} as T.WebGLRenderer)
    const code = program.fragmentShader
    expect(code.split('vec3 lampFacing = normal;')).toHaveLength(2)
    expect(code.indexOf('#include <normal_fragment_begin>')).toBeLessThan(
      code.indexOf('lampFacing = normal'),
    )
    expect(code.indexOf('lampFacing = normal')).toBeLessThan(code.indexOf(change))
    expect(code).toContain('lampFacing*mat3(viewMatrix))')
  }
  lights.dispose()
})
