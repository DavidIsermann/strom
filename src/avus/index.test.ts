import { InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Group } from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { createAVUS, treeExclusions } from './index'
import { inside, lane, lateral, length, median, outside, point, station } from './alignment'
import { dx, dz } from './survey'

const course = circuits.havel
const flat = () => 17

describe('A115 neben der Krone', () => {
  let stage: ReturnType<typeof createAVUS>
  beforeAll(() => {
    stage = createAVUS(course, flat)
  }, 30000)

  it('uses the Berlin frame and follows the widening tree belt', () => {
    for (const [s, lo, hi] of [
      [882, 16, 19],
      [1740, 13, 16],
      [2150, 34, 37],
      [4299, 37, 41],
      [6400, 31, 35],
    ]) {
      const p = course.at(s)
      const u = station(p.x, p.z)
      const v = lateral(p.x, p.z)
      const [x, , z] = point(u, v, p.y)
      expect(x).toBeCloseTo(p.x, 5)
      expect(z).toBeCloseTo(p.z, 5)
      expect(v - median(u) - outside(u)).toBeGreaterThan(lo)
      expect(v - median(u) - outside(u)).toBeLessThan(hi)
    }
    expect(course.project({ x: point(0, 0, 0)[0], z: point(0, 0, 0)[2] }).distance).toBeCloseTo(391, -1)
    for (let i = 0; i < length; i += 37) {
      const [x, , z] = point(i, median(i), 0)
      expect(treeExclusions.some((c) => Math.hypot(c.x - x, c.z - z) < c.radius)).toBe(true)
    }
  })
  it('keeps bounded batches and moving instances through a full lap', () => {
    let calls = 0,
      triangles = 0,
      vehicles = 0
    const m = new Matrix4()
    let laneError = 0,
      minGap = Infinity
    for (let s = 0; s < course.length; s += 7) {
      const p = course.at(s)
      stage.update(p.x, p.z, 24 + s / 7)
      if (s >= 400 && s <= 6640 && !stage.root.visible) throw Error('missing AVUS at ' + s)
      if (s > 7100 && s < 22100 && stage.root.visible) throw Error('outside the corridor at ' + s)
      let count = 0,
        tris = 0
      if (!stage.root.visible) continue
      for (const mesh of stage.root.children as Mesh[]) {
        if (!mesh.visible) continue
        count += mesh.castShadow ? 2 : 1
        const n = mesh instanceof InstancedMesh ? mesh.count : 1
        tris += (Math.min(mesh.geometry.drawRange.count, mesh.geometry.index!.count) / 3) * n
        if (!(mesh instanceof InstancedMesh)) continue
        vehicles = Math.max(vehicles, n)
        for (let j = 0; j < n; j++) {
          mesh.getMatrixAt(j, m)
          const a = m.elements
          const u = station(a[12], a[14]),
            v = lateral(a[12], a[14]) - median(u)
          const sign = Math.sign(a[8] * dx + a[10] * dz)
          const q = v * sign - inside(u) - 0.35
          laneError = Math.max(laneError, Math.min(Math.abs(q - lane * 0.5), Math.abs(q - lane * 1.5)))
          minGap = Math.min(minGap, Math.hypot(p.x - a[12], p.z - a[14]))
        }
      }
      calls = Math.max(calls, count)
      triangles = Math.max(triangles, tris)
    }
    console.log({ calls, triangles, vehicles, minGap, laneError })
    expect(calls).toBeGreaterThan(3)
    expect(calls).toBeLessThanOrEqual(10)
    expect(triangles).toBeLessThan(32000)
    expect(vehicles).toBeGreaterThan(4)
    expect(vehicles).toBeLessThan(24)
    expect(laneError).toBeLessThan(0.02)
    expect(minGap).toBeGreaterThan(12)
  }, 30000)

  it('retains the correct clock when revisiting and illuminates only the lenses', () => {
    const p = course.at(882)
    stage.update(p.x, p.z, 84)
    const fleets = stage.root.children.filter((m): m is InstancedMesh => m instanceof InstancedMesh)
    expect(fleets).toHaveLength(2)
    const mesh = fleets[0]
    const initial = mesh.instanceMatrix.array.slice(0, mesh.count * 16)
    stage.update(p.x, p.z, 84.25)
    expect(mesh.instanceMatrix.array.slice(0, 16)).not.toEqual(initial.slice(0, 16))
    const q = course.at(11200)
    stage.update(q.x, q.z, 90)
    expect(stage.root.visible).toBe(false)
    stage.update(p.x, p.z, 84)
    expect(mesh.instanceMatrix.array.slice(0, mesh.count * 16)).toEqual(initial)
    for (const f of fleets) {
      const flags = f.geometry.getAttribute('finish')
      expect(new Set(flags.array)).toEqual(new Set([0, 1, 2, 3]))
      // Headlamps only at the nose, tail lamps only at the back, and no
      // brake light or window tagged along with them.
      const { position } = f.geometry.attributes
      const lamps = [0, 0]
      for (let i = 0; i < flags.count; i++) {
        const lens = flags.getX(i)
        if (lens < 2) continue
        lamps[lens - 2]++
        expect(position.getZ(i) * (lens === 2 ? 1 : -1)).toBeGreaterThan(2)
        expect(position.getY(i)).toBeGreaterThan(0.48)
        expect(position.getY(i)).toBeLessThan(1.05)
        expect(Math.abs(position.getX(i))).toBeGreaterThan(0.39)
      }
      expect(lamps).toEqual([16, 16])
      // Including the dark underbody, no more than the former model.
      expect(f.geometry.index!.count / 3).toBeLessThanOrEqual(f.name.endsWith('Pkw') ? 386 : 390)
    }
    const shader = {
      uniforms: {},
      vertexShader: '#include <color_vertex>',
      fragmentShader: '#include <opaque_fragment>',
    }
    const material = mesh.material as MeshStandardMaterial
    material.onBeforeCompile(
      shader as Parameters<typeof material.onBeforeCompile>[0],
      {} as Parameters<typeof material.onBeforeCompile>[1],
    )
    expect(shader.uniforms).toMatchObject({ avusDusk: { value: false } })
    stage.setDusk!(true)
    expect(shader.uniforms).toMatchObject({ avusDusk: { value: true } })
    stage.setDusk!(false)
    expect(shader.uniforms).toMatchObject({ avusDusk: { value: false } })
  }, 30000)
  // Check lifetime of all shared resources while tearing down the fixture.
  afterAll(() => {
    const scene = new Group()
    scene.add(stage.root)
    const items = new Set<{ dispose(): void }>()
    for (const node of stage.root.children as Mesh[]) {
      if (node instanceof InstancedMesh) items.add(node)
      items.add(node.geometry)
      const m = node.material as MeshStandardMaterial
      items.add(m)
      if (m.map) items.add(m.map)
    }
    const disposed = [...items].map((obj) => vi.spyOn(obj, 'dispose'))
    stage.dispose()
    stage.dispose()
    stage.update(0, 0, 2)
    for (const release of disposed) expect(release).toHaveBeenCalledOnce()
    expect(stage.root.children).toHaveLength(0)
    expect(scene.children).toHaveLength(0)
  })
})
