import { Group, Mesh, type MeshStandardMaterial, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { circuits } from '../world/course'
import { createStops, groundExclusions, stopExclusions } from './index'
import { crown, eave, signTop, signWidth } from './model'
import { masts, shelters } from './sites'

const course = circuits.havel
const flat = (x: number, z: number) => course.position(course.project({ x, z }).distance).y - 0.1

/** Station and signed offset, positive to the rider's right. */
function lane(p: { x: number; z: number }) {
  const { distance } = course.project(p)
  const a = course.at(distance)
  return { s: distance, right: (p.z - a.z) * a.dx - (p.x - a.x) * a.dz, a }
}

describe('Haltestellen der Linie 218', () => {
  it('keeps the surveyed stations, sides and bearings', () => {
    const at = masts.map(lane)
    for (const [i, [s, right]] of [
      [8800.4, -6.6],
      [8768.2, 2.15],
      [9900.1, -6.5],
      [9852.5, 2.65],
    ].entries()) {
      expect(at[i].s).toBeCloseTo(s, 0)
      expect(at[i].right).toBeCloseTo(right, 1)
      expect(masts[i].ride).toBeCloseTo(Math.atan2(at[i].a.dz, at[i].a.dx), 2)
      // The whole plate hangs beside the asphalt, not only the post.
      const edge = right < 0 ? -right - 5.8 : right - 1.7
      expect(edge - signWidth / 2).toBeGreaterThan(0.15)
    }
    for (const site of shelters) {
      const { right, a } = lane(site)
      expect(Math.sign(right)).toBe(site.side)
      expect(Math.abs(site.ride - Math.atan2(a.dz, a.dx))).toBeLessThan(0.04)
    }
  })

  it('builds closed heights from the scan and valid atlas panels', () => {
    const stage = createStops(course, flat)
    const body = stage.root.getObjectByName('Lindwerder · Ausstattung') as Mesh
    const { position, finish, uv } = body.geometry.attributes
    let roof = 0,
      sign = 0
    for (let i = 0; i < position.count; i++) {
      const p = new Vector3().fromBufferAttribute(position, i)
      if (Math.hypot(p.x - shelters[2].x, p.z - shelters[2].z) < 3) roof = Math.max(roof, p.y)
      if (Math.hypot(p.x - masts[2].x, p.z - masts[2].z) < 0.4) sign = Math.max(sign, p.y)
      if (finish.getX(i) < 16) continue
      expect(uv.getX(i)).toBeGreaterThan(0)
      expect(uv.getX(i)).toBeLessThan(1)
      expect(uv.getY(i)).toBeGreaterThan(0)
      expect(uv.getY(i)).toBeLessThan(1)
    }
    expect(crown).toBeGreaterThan(eave)
    const soil = flat(shelters[2].x, shelters[2].z)
    expect(roof - soil).toBeGreaterThan(crown - 0.05)
    expect(roof - soil).toBeLessThan(crown + 0.12)
    expect(sign - flat(masts[2].x, masts[2].z)).toBeCloseTo(signTop, 2)
    stage.dispose()
  })

  it('omits a shelter on a buried bank but keeps the sign', () => {
    const bank = (x: number, z: number) => flat(x, z) + Math.max(0, -lane({ x, z }).right - 9) * 0.6
    const stage = createStops(course, bank)
    expect(stage.root.getObjectByName('Lindwerder · Glas')).toBeUndefined()
    expect(stage.root.getObjectByName('Lindwerder · Ausstattung')).toBeDefined()
    // The shelter on the opposite side of the road is unaffected.
    expect(stage.root.getObjectByName('Havelchaussee · Glas')).toBeDefined()
    stage.dispose()
  })

  it('reserves the footprints without claiming the asphalt', () => {
    const discs = groundExclusions(course)
    for (const { x, z, ride, length, depth } of shelters)
      for (const u of [-0.42, -0.2, 0, 0.2, 0.42])
        for (const v of [-0.4, 0, 0.4]) {
          const c = Math.cos(ride),
            s = Math.sin(ride)
          const px = x + u * length * c - v * depth * s,
            pz = z + u * length * s + v * depth * c
          expect(discs.some((d) => Math.hypot(d.x - px, d.z - pz) < d.radius)).toBe(true)
        }
    for (const disc of [...stopExclusions, ...discs]) {
      const { right } = lane(disc)
      expect(right < 0 ? -right - 5.8 : right - 1.7).toBeGreaterThan(disc.radius - 0.05)
    }
  })

  it('stays within three calls, switches detail and is empty elsewhere', () => {
    const stage = createStops(course, flat)
    const meshes = stage.root.children as Mesh[]
    expect(meshes).toHaveLength(6)
    let calls = 0,
      triangles = 0,
      shadows = 0,
      active = 0
    const nearest = new Map<string, number>()
    for (let s = 0; s < course.length; s += 4) {
      const { x, z } = course.position(s)
      stage.update(x, z, 0)
      const visible = stage.root.visible ? meshes.filter((m) => m.visible) : []
      if (s < 8540 || s > 10120) expect(visible).toHaveLength(0)
      active += Number(visible.length > 0)
      const count = (list: Mesh[]) =>
        list.reduce((n, m) => n + Math.min(m.geometry.index!.count, m.geometry.drawRange.count) / 3, 0)
      calls = Math.max(calls, visible.length)
      triangles = Math.max(triangles, count(visible))
      const casting = visible.filter((m) => m.castShadow)
      expect(casting.length).toBeLessThanOrEqual(1)
      shadows = Math.max(shadows, count(casting))
      for (const m of visible) nearest.set(m.name, Math.max(nearest.get(m.name) ?? 0, count([m])))
    }
    expect(calls).toBe(3)
    expect(active * 4).toBeLessThan(1000)
    expect(triangles).toBeLessThan(6000)
    expect(shadows).toBeLessThan(5000)
    expect(nearest.size).toBe(6)
    const bytes = meshes.reduce(
      (n, { geometry: g }) =>
        n +
        g.index!.array.byteLength +
        Object.values(g.attributes).reduce((k, a) => k + a.array.byteLength, 0),
      0,
    )
    expect(bytes).toBeLessThan(1024 * 1024)
    for (const { geometry } of meshes)
      for (const a of Object.values(geometry.attributes))
        expect(a.array.every(Number.isFinite)).toBe(true)
    stage.dispose()
  })

  it('patches the shared shader for dusk and frees every resource once', () => {
    const stage = createStops(course, flat)
    const scene = new Group()
    scene.add(stage.root)
    const meshes = stage.root.children as Mesh[]
    const solid = meshes[0].material as MeshStandardMaterial
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <color_fragment>\n#include <emissivemap_fragment>',
    }
    type Compile = typeof solid.onBeforeCompile
    solid.onBeforeCompile(shader as Parameters<Compile>[0], {} as Parameters<Compile>[1])
    expect(shader.fragmentShader).toContain('stopDusk*.13')
    expect(shader.fragmentShader).toContain('enamel')
    expect(shader.uniforms.stopDusk.value).toBe(0)
    stage.setDusk?.(true)
    expect(shader.uniforms.stopDusk.value).toBe(1)
    let freed = 0
    const materials = new Set(meshes.map((m) => m.material as MeshStandardMaterial))
    expect(materials.size).toBe(3)
    for (const item of [...meshes.map((m) => m.geometry), ...materials])
      item.addEventListener('dispose', () => freed++)
    for (const name of ['grain', 'enamel'])
      (shader.uniforms[name].value as Mesh['geometry']).addEventListener('dispose', () => freed++)
    stage.dispose()
    stage.dispose()
    expect(freed).toBe(6 + 3 + 2)
    expect(scene.children).toHaveLength(0)
  })
})
