import {
  Group,
  Mesh,
  MeshStandardMaterial,
  Raycaster,
  ShaderLib,
  Vector3,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from 'three'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { createOldTowns, exclusions } from './index'
import { evening } from './fabric'
import { lamplight } from '../world/lamplight'
import type { Options } from './river'

// The standalone worktree need not have long-course yet. Rounded samples of
// the right bank from f38d8d4 (© OpenStreetMap contributors, ODbL 1.0).
const points = (rows: number[][]) => rows.map(([x, z, y = 0]) => ({ x, y, z }))
const fallback: Options = {
  route: points([
    [-3850, -11780, 9.3],
    [-3856, -11754, 9.2],
    [-3855, -11738, 9.1],
    [-2443, -10314, 3.8],
    [-2439, -10280, 3.1],
    [-2436, -10250, 3.3],
    [-2287, -9430, 5.1],
    [-2282, -9392, 5.1],
    [-2279, -9350, 5.1],
    [-2475.3, -8155.4, 3.5],
    [-2485.9, -8116.9, 3.6],
    [-2499.6, -8083.6, 3.8],
    [-2521.5, -8045.5, 4.2],
    [-2540.6, -8010.3, 4.6],
    [-2559.7, -7975.2, 4.8],
    [-2571.7, -7954.4, 4.8],
    [-2592.5, -7920.3, 4.6],
    [-2612.3, -7885.5, 4.8],
    [-2630.1, -7849.7, 5.5],
    [-2638.2, -7831.4, 5.8],
    [-2647.1, -7813.5, 5.7],
    [-2668.2, -7775, 5],
    [-2674, -7760, 4.8],
    [-2686.1, -7721.9, 4.5],
    [-2693.2, -7703.2, 4.4],
    [-2709.3, -7666.6, 4],
    [-2725, -7630, 3.7],
  ]),
  eastBank: points([
    [-2537, -8052],
    [-2581, -7963],
    [-2666, -7816],
    [-2843, -7493],
    [-2892, -7455],
    [-2904, -7431],
  ]),
}
const course =
  Object.values(import.meta.glob<Options>('../long-course/index.ts', { eager: true }))[0] ?? fallback
const terrain = (x: number, z: number) => (z < -10000 ? 9 : x < -2660 ? 4.7 : 6)
const towns = createOldTowns(course, terrain)
const meshes = towns.root.children as Mesh[]
const find = (name: string) => meshes.find((mesh) => mesh.name.includes(name))!
afterAll(() => towns.dispose())

describe('Historische Rheinfront', () => {
  it('links each street light to the centre of a modelled six-sided lantern', () => {
    expect(towns.lamps).toHaveLength(7)
    for (const { x, y, z } of towns.lamps) {
      towns.update(x, z, 0)
      const bounds = new Vector3(Infinity, Infinity, Infinity)
      const max = bounds.clone().negate()
      const v = new Vector3()
      for (const mesh of meshes) {
        if (!mesh.visible) continue
        const { position, finish } = mesh.geometry.attributes
        for (let i = 0; i < finish.count; i++) {
          if (finish.getX(i) >> 3 !== evening.lantern) continue
          v.fromBufferAttribute(position, i)
          if (Math.hypot(v.x - x, v.z - z) > 0.4) continue
          bounds.min(v)
          max.max(v)
        }
      }
      expect(max.y - bounds.y).toBeCloseTo(0.61)
      expect(bounds.lerp(max, 0.5).distanceTo(new Vector3(x, y, z))).toBeLessThan(0.002)
    }
  })

  it('keeps the light switch across shader rebuilds, with shared path lighting and fixed buffers', () => {
    const stage = createOldTowns(course, terrain)
    const lights = lamplight([stage], new Group())
    const meshes = stage.root.children as Mesh[]
    const material = meshes[0].material as MeshStandardMaterial
    const finishes = meshes.map((m) => m.geometry.attributes.finish)
    const compile = () => {
      const shader = { ...ShaderLib.standard, uniforms: {} } as WebGLProgramParametersWithUniforms
      material.onBeforeCompile(shader, {} as WebGLRenderer)
      return shader.uniforms
    }
    const day = compile()
    expect(day.townDusk.value).toBe(false)
    stage.setDusk(true)
    lights.setDusk(true)
    stage.update(-2679, -7748, 0)
    const restored = compile()
    expect(restored.townDusk).toBe(day.townDusk)
    expect(restored.townDusk.value).toBe(true)
    expect(restored.lampFront.value.w).toBe(1)
    expect(restored.cyclist.value.toArray()).toEqual([-2679, -7748])
    const frame = restored.townFrames.value[evening.palace - 1]
    expect(new Vector3(-2669.74, 4.7, -7758.81).applyMatrix4(frame).length()).toBeLessThan(0.001)
    stage.setDusk(false)
    expect(restored.townDusk.value).toBe(false)
    meshes.forEach((m, i) => expect(m.geometry.attributes.finish).toBe(finishes[i]))
    lights.dispose()
    stage.dispose()
  })

  it('uses complete indexed triangles with finite data, one material and one mesh per site', () => {
    expect(meshes).toHaveLength(16)
    expect(new Set(meshes.map((m) => m.material)).size).toBe(1)
    let bytes = 0
    for (const mesh of meshes) {
      const g = mesh.geometry
      const count = g.attributes.position.count
      expect(g.index!.array.every((i) => i < count)).toBe(true)
      expect(g.index!.count % 3).toBe(0)
      expect(g.boundingSphere!.radius).toBeGreaterThan(1)
      for (const attr of Object.values(g.attributes)) {
        expect(attr.count).toBe(count)
        expect(attr.array.every(Number.isFinite)).toBe(true)
        bytes += attr.array.byteLength
      }
      bytes += g.index!.array.byteLength
    }
    expect(bytes).toBeLessThan(7 * 1024 * 1024)
  })

  it('covers measured LoD2 centres without clearing the entire neighbourhood', () => {
    const filtered = (x: number, z: number) =>
      exclusions.some((e) => Math.hypot(e.x - x, e.z - z) < e.radius)
    for (const [x, z] of [
      [-2663, -7742],
      [-2657, -7723],
      [-2581, -7847],
      [-2463, -8114],
      [-2193, -10142],
      [-2266, -9391],
      [-2244, -10128],
      [-2537, -7972],
      [-2800, -7316],
    ])
      expect(filtered(x, z)).toBe(true)
    expect(filtered(-2540, -7721)).toBe(false)
    expect(filtered(-2477, -7996)).toBe(false)
  })

  it('separates the belfry of St. Remigius from its panelled stage in the approach view', () => {
    // Local tower axis at 2.78 m, as in remigius(). Terrain is 9 m here.
    const mesh = find('Remigius')
    const { position, color } = mesh.geometry.attributes
    const c = Math.cos(-0.52),
      s = Math.sin(-0.52)
    const dark: number[] = [],
      belfry: number[] = []
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) + 2204,
        z = position.getZ(i) + 10135.6
      const u = x * c + z * s - 2.78,
        v = z * c - x * s
      if (color.getX(i) > 0.06 || Math.max(Math.abs(u), Math.abs(v)) > 3.3) continue
      const y = position.getY(i) - 9
      if (y < 10.7 || y > 17.5) continue
      dark.push(y)
      belfry.push(i)
    }
    expect(dark.length).toBeGreaterThan(100)
    expect(Math.min(...dark)).toBeGreaterThan(14.9)
    expect(Math.max(...dark)).toBeLessThan(16.6)
    // The approach at 330 to 510 m uses the middle tier, which has the relief.
    const p = course.route.reduce((a, b) =>
      Math.abs(Math.hypot(b.x + 2204, b.z + 10135.6) - 400) <
      Math.abs(Math.hypot(a.x + 2204, a.z + 10135.6) - 400)
        ? b
        : a,
    )
    towns.update(p.x, p.z, 0)
    expect(mesh.visible).toBe(true)
    const drawn = new Set(mesh.geometry.index!.array.slice(0, mesh.geometry.drawRange.count))
    expect(belfry.every((i) => drawn.has(i))).toBe(true)
  })

  it('has a real opening through the river wall and solid basalt beside it', () => {
    const mesh = find('Kaiserpfalz')
    const angle = Math.PI / 2 + 0.2225
    const direction = new Vector3(Math.sin(angle), 0, -Math.cos(angle))
    const hits = (along: number) => {
      const start = new Vector3(
        -2669.74 + along * Math.cos(angle),
        4.7 + 8.22,
        -7758.81 + along * Math.sin(angle),
      )
      start.addScaledVector(direction, -1.2)
      return new Raycaster(start, direction, 0, 1.56).intersectObject(mesh).length
    }
    towns.update(-2679, -7748, 0)
    expect(hits(18.5)).toBe(0)
    expect(hits(16)).toBeGreaterThan(0)
  })

  it('keeps the riding corridor clear along the complete right-bank section', () => {
    // Each projected triangle must lie outside the 5.2 m corridor. Checking
    // both ends and all edges catches long beams spanning the road too.
    const route = course.route
    const bins = new Map<number, number[]>()
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1],
        b = route[i]
      if (b.z < -12000 || b.z > -7200 || Math.hypot(a.x - b.x, a.z - b.z) > 65) continue
      for (
        let j = Math.floor((Math.min(a.z, b.z) - 3) / 16);
        j <= Math.floor((Math.max(a.z, b.z) + 3) / 16);
        j++
      ) {
        let bin = bins.get(j)
        if (!bin) bins.set(j, (bin = []))
        bin.push(i)
      }
    }
    const start = new Vector3(),
      end = new Vector3(),
      a = new Vector3(),
      b = new Vector3(),
      c = new Vector3()
    const near = (p: Vector3, q: Vector3, r: Vector3) => {
      const x = r.x - q.x,
        z = r.z - q.z
      const t = Math.max(0, Math.min(1, ((p.x - q.x) * x + (p.z - q.z) * z) / (x * x + z * z || 1)))
      return (p.x - q.x - x * t) ** 2 + (p.z - q.z - z * t) ** 2 < 2.6 ** 2
    }
    const side = (p: Vector3, q: Vector3, r: Vector3) =>
      (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x)
    const crosses = (p: Vector3, q: Vector3) =>
      near(p, start, end) ||
      near(start, p, q) ||
      near(end, p, q) ||
      (side(p, q, start) * side(p, q, end) < 0 && side(start, end, p) * side(start, end, q) < 0)
    for (const { geometry: g, name } of meshes) {
      const indices = g.index!.array,
        v = g.attributes.position
      for (let j = 0; j < indices.length; j += 3) {
        a.fromBufferAttribute(v, indices[j])
        b.fromBufferAttribute(v, indices[j + 1])
        c.fromBufferAttribute(v, indices[j + 2])
        const lo = Math.min(a.x, b.x, c.x) - 3,
          hi = Math.max(a.x, b.x, c.x) + 3
        for (
          let k = Math.floor(Math.min(a.z, b.z, c.z) / 16);
          k <= Math.floor(Math.max(a.z, b.z, c.z) / 16);
          k++
        ) {
          for (const i of bins.get(k) ?? []) {
            start.copy(route[i - 1])
            end.copy(route[i])
            if (Math.min(start.x, end.x) > hi || Math.max(start.x, end.x) < lo) continue
            if (crosses(a, b) || crosses(b, c) || crosses(c, a)) throw new Error(name + ' / ' + i)
          }
        }
      }
    }
  })

  it('reduces indexed detail with distance and culls every site at the start', () => {
    const mesh = find('Kaiserpfalz')
    const { x, z } = mesh.geometry.boundingSphere!.center
    const ranges = [0, 224, 721].map((d) => {
      towns.update(x + d, z, 0)
      expect(mesh.visible).toBe(true)
      return mesh.geometry.drawRange.count
    })
    expect(ranges[0]).toBeGreaterThan(ranges[1])
    expect(ranges[1]).toBeGreaterThan(ranges[2])
    expect(ranges[2]).toBeGreaterThan(0)
    let peak = 0
    for (const p of course.route) {
      towns.update(p.x, p.z, 1)
      let n = 0
      for (const m of meshes) if (m.visible) n += m.geometry.drawRange.count / 3
      peak = Math.max(peak, n)
    }
    expect(peak).toBeLessThan(76000)
    towns.update(-1030, -2377, 10)
    expect(meshes.every((m) => !m.visible)).toBe(true)
  })

  it('releases all geometry and the shared surface once, even on repeated dispose', () => {
    const other = createOldTowns({ route: [], eastBank: [] }, () => 5)
    new Group().add(other.root)
    const solids = other.root.children as Mesh[]
    const material = solids[0].material as MeshStandardMaterial
    const dispose = vi.spyOn(material, 'dispose')
    const calls = solids.map((mesh) => vi.spyOn(mesh.geometry, 'dispose'))
    other.dispose()
    other.dispose()
    expect(other.root.parent).toBeNull()
    expect(other.root.children).toHaveLength(0)
    expect(dispose).toHaveBeenCalledOnce()
    for (const call of calls) expect(call).toHaveBeenCalledOnce()
  })
})
