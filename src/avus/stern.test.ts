import { Mesh, MeshStandardMaterial, ShapeUtils, Vector2, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { offset } from '../world/path'
import { places } from '../waldsaum/sites'
import { treeExclusions } from './alignment'
import { cars as models } from '../ferry/coachwork'
import { contact, footing, grosserStern, paving, standing, surface } from './stern'
import { banks, clearings, covers, kiosk, lamp, parked, patches, signs } from './stern-survey'

const course = circuits.havel
const flat = () => 23.4
// A slope of 6 % with bumps of a few centimetres, like the DGM beside the road.
const rough = (x: number, z: number) =>
  23.35 + 0.03 * Math.sin(x * 1.3) * Math.cos(z * 0.9) + 0.02 * Math.max(0, -(x + 945) - (z - 2275))
const lateral = (x: number, z: number) => {
  const { distance } = course.project({ x, z })
  const f = course.at(distance)
  return { s: distance, r: f.dx * (z - f.z) - f.dz * (x - f.x) }
}

describe('Großer Stern', () => {
  it('starts flush with the asphalt and leaves the riding lane alone', () => {
    const height = paving(course, flat)
    const geo = surface(course, height, flat)
    const p = geo.getAttribute('position')
    let inner = Infinity
    for (let i = 0; i < p.count; i++) {
      const { s, r } = lateral(p.getX(i), p.getZ(i))
      const edge = r > 0 ? r - 1.65 : -3.15 - r
      inner = Math.min(inner, edge)
      if (edge < 2.5) {
        const lift = p.getY(i) - course.at(s).y
        // Paint adds 14 mm and the clamp for rises stays clear of the wheels.
        expect(lift).toBeLessThan(0.13)
      }
    }
    expect(inner).toBeGreaterThan(-0.06)
    expect(inner).toBeLessThan(0)
    // The two millimetre lap must never climb onto the lane itself.
    for (const s of [2675, 2690, 2705])
      for (const r of [-3.0, -1.5, 0, 1.5]) {
        const f = offset(course.at(s), r)
        expect(covers(f.x, f.z)).toBe(false)
      }
    geo.dispose()
  })

  it('tiles every surveyed patch once, facing up', () => {
    const geo = surface(course, flat, flat)
    const p = geo.getAttribute('position'),
      bed = geo.getAttribute('bed'),
      index = geo.index!
    let area = 0
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => index.getX(i + k))
      const up =
        (p.getZ(b) - p.getZ(a)) * (p.getX(c) - p.getX(a)) -
        (p.getX(b) - p.getX(a)) * (p.getZ(c) - p.getZ(a))
      expect(up).toBeGreaterThan(0)
      // Flat field and paint. The bevel at the road and the banks slope.
      const level = [a, b, c].every((v) => Math.abs(p.getY(v) - 23.4) < 1e-4)
      if (level && bed.getX(a) < 3) area += up / 2
    }
    const plan = patches.reduce((sum, { outline, road }) => {
      const ring = road ? [...outline, ...road.chord] : outline
      return sum + Math.abs(ShapeUtils.area(ring.map(([x, z]) => new Vector2(x, z))))
    }, 0)
    expect(plan).toBeGreaterThan(900)
    // The strip over the gutter is not level.
    expect(plan - area).toBeGreaterThan(5)
    expect(plan - area).toBeLessThan(45)
    expect(index.count / 3).toBeLessThan(5000)
    geo.dispose()
  })

  it('rounds the free edges and lets them run out gently into the ground', () => {
    // No free corner turns by more than 45 degrees between its two ends.
    let sharpest = 0
    for (const { line } of banks.filter((b) => b.line.length > 8))
      for (let i = 1; i < line.length - 1; i++) {
        const [a, b, c] = [line[i - 1], line[i], line[i + 1]]
        const u = [b[0] - a[0], b[1] - a[1]],
          v = [c[0] - b[0], c[1] - b[1]]
        const turn = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]))
        const shared = patches.filter((q) => q.outline.some((p) => p[0] === b[0] && p[1] === b[1]))
        if (shared.length === 1) sharpest = Math.max(sharpest, turn)
      }
    expect((sharpest * 180) / Math.PI).toBeLessThan(45)

    const height = paving(course, rough)
    const geo = surface(course, height, rough)
    const p = geo.getAttribute('position'),
      n = geo.getAttribute('normal'),
      bed = geo.getAttribute('bed')
    const slopes: number[] = []
    let toes = 0
    for (let i = 0; i < p.count; i++) {
      if (bed.getX(i) !== 2 || covers(p.getX(i), p.getZ(i))) continue
      if (p.getY(i) < rough(p.getX(i), p.getZ(i)) - 0.03) toes++
      slopes.push(n.getY(i))
    }
    expect(toes).toBeGreaterThan(slopes.length * 0.3)
    // Trodden soil, not a step. Only a few folds at inner corners are steeper.
    slopes.sort((a, b) => a - b)
    console.log({
      verge: slopes.length,
      median: slopes[slopes.length >> 1],
      steep: slopes[Math.floor(slopes.length * 0.05)],
    })
    expect(slopes[slopes.length >> 1]).toBeGreaterThan(0.96)
    expect(slopes[Math.floor(slopes.length * 0.05)]).toBeGreaterThan(0.9)
    geo.dispose()
  })

  it('rests every tyre on the drawn paving and shades the ground below', () => {
    const height = paving(course, rough)
    const paint = new MeshStandardMaterial()
    const { meshes } = grosserStern(course, rough, paint)
    const [floor, cars] = meshes as Mesh[]
    const rest = footing(floor.geometry)
    const p = cars.geometry.getAttribute('position'),
      n = cars.geometry.getAttribute('normal'),
      finish = cars.geometry.getAttribute('finish')
    expect(standing(height, rough)).toHaveLength(parked.length)
    const gaps: number[] = []
    for (const { x, z, yaw, van, scale } of parked) {
      const { front, rear } = van ? models.van : models.compact
      for (const d of [front, rear])
        for (const r of [0.79, -0.79]) {
          const u = x + (Math.sin(yaw) * d + Math.cos(yaw) * r) * scale,
            v = z + (Math.cos(yaw) * d - Math.sin(yaw) * r) * scale
          let low = Infinity
          for (let i = 0; i < p.count; i++)
            if (finish.getX(i) === 5 && Math.hypot(p.getX(i) - u, p.getZ(i) - v) < 0.2)
              low = Math.min(low, p.getY(i) - rest(p.getX(i), p.getZ(i)))
          gaps.push(low)
        }
    }
    expect(contact(parked[0], parked[0].x, parked[0].z)).toBeCloseTo(0.36)
    expect(gaps).toHaveLength(24)
    expect(Math.max(...gaps)).toBeLessThan(0.008)
    expect(Math.min(...gaps)).toBeGreaterThan(-0.025)

    // Same planes with and without cars, dark below them and even beside them.
    const f = floor.geometry.getAttribute('position'),
      c = floor.geometry.getAttribute('color'),
      bed = floor.geometry.getAttribute('bed')
    let dark = Infinity,
      bright = 0
    for (let i = 0; i < f.count; i++) {
      if (bed.getX(i) > 1) continue
      const shade = Math.min(...parked.map((car) => contact(car, f.getX(i), f.getZ(i))))
      if (shade < 0.4) dark = Math.min(dark, c.getX(i))
      if (shade === 1) bright = Math.max(bright, c.getX(i))
    }
    expect(dark).toBeLessThan(bright * 0.45)

    // Glass, rubber and paint respond to light in their own way.
    expect(new Set(finish.array)).toEqual(new Set([0, 2, 4, 5]))
    // The hatch has one collapsed face per car, which never reaches the screen.
    const own = new Vector3()
    let empty = 0
    for (let i = 0; i < n.count; i++) {
      const size = own.fromBufferAttribute(n, i).length()
      if (size < 0.5) empty++
      else expect(size).toBeCloseTo(1, 4)
    }
    expect(empty).toBeLessThanOrEqual(8)
    const count = (mesh: Mesh) => mesh.geometry.index!.count / 3
    console.log({ gaps: [Math.min(...gaps), Math.max(...gaps)], floor: count(floor), cars: count(cars) })
    expect(count(cars)).toBeLessThan(2600)
    expect(count(floor)).toBeLessThan(4200)
    // The new parts stay inside the former bounds of the junction.
    const { center, radius } = cars.geometry.boundingSphere!
    expect(Math.hypot(center.x + 940, center.z - 2279)).toBeLessThan(8)
    expect(radius).toBeLessThan(26)
    for (const mesh of meshes) mesh.geometry.dispose()
  })

  it('keeps cars, posts and the house well clear of rider and camera', () => {
    for (const { x, z, van } of parked) {
      // Even a car turned the wrong way stays outside 4.5 m.
      expect(Math.abs(lateral(x, z).r) - (van ? 2.7 : 2.4)).toBeGreaterThan(4.5)
      expect(covers(x, z)).toBe(true)
    }
    for (const [i, a] of parked.entries())
      for (const b of parked.slice(i + 1)) {
        const dx = b.x - a.x,
          dz = b.z - a.z
        const across = Math.abs(dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw))
        const along = Math.abs(dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw))
        expect(across > 2 || along > 4.7).toBe(true)
      }
    for (const { x, z } of [...signs, lamp, kiosk]) expect(lateral(x, z).r).toBeLessThan(-6.9)
    // Nothing from the forest edge stands on the paving any more.
    for (const [, kind, , x, z] of places) expect(covers(x, z), kind).toBe(false)
  })

  it('masks the paving for trees and grass without a wide halo', () => {
    for (const disc of clearings) expect(treeExclusions).toContain(disc)
    for (let s = 2673; s < 2768; s += 3)
      for (let r = -30; r < 24; r += 1) {
        const p = offset(course.at(s), r)
        if (!covers(p.x, p.z)) continue
        expect(clearings.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.radius + 1.2)).toBe(true)
      }
    expect(clearings.length).toBeLessThan(300)
  })

  it('varies the parked row without a run of equal cars', () => {
    expect(new Set(parked.map((car) => car.paint)).size).toBe(parked.length)
    for (const { scale, van } of parked) {
      expect(scale * (van ? 2 * models.van.end : 2 * models.compact.end)).toBeGreaterThan(4)
      expect(scale * (van ? 2 * models.van.end : 2 * models.compact.end)).toBeLessThan(5.2)
    }
  })

  it('stays within two batches, shades only up close and frees its own texture', () => {
    const paint = new MeshStandardMaterial()
    const { meshes, select } = grosserStern(course, flat, paint)
    expect(meshes).toHaveLength(2)
    const [floor, cars] = meshes as Mesh[]
    expect(cars.material).toBe(paint)
    const lights = cars.geometry.getAttribute('finish')
    // The shader interpolates the finish. A transition from paint (0) to
    // rubber (5) within a triangle would turn the sills into lamps (2/3).
    const triangles = cars.geometry.index!
    let mixed = 0
    for (let i = 0; i < triangles.count; i += 3) {
      const kind = lights.getX(triangles.getX(i))
      if (kind !== lights.getX(triangles.getX(i + 1)) || kind !== lights.getX(triangles.getX(i + 2)))
        mixed++
    }
    expect(mixed).toBe(0)
    // Only the lens of the lamp responds to dusk.
    for (let i = 0; i < lights.count; i++)
      if (lights.getX(i) === 2)
        expect(cars.geometry.getAttribute('position').getX(i)).toBeCloseTo(lamp.x + 0.25, 0)
    const at = (s: number) => {
      const p = course.at(s)
      select(p.x, p.z)
      return [floor.visible, cars.visible, cars.castShadow]
    }
    expect(at(2695)).toEqual([true, true, true])
    expect(at(2560)).toEqual([true, true, false])
    expect(at(2250)).toEqual([false, false, false])
    expect(at(3150)).toEqual([false, false, false])
    const material = floor.material as MeshStandardMaterial
    const shader = {
      uniforms: {} as Record<string, { value: { dispose(): void } }>,
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <color_fragment>',
    }
    material.onBeforeCompile(shader as never, {} as never)
    expect(shader.fragmentShader).toContain('vPlan')
    const release = vi.spyOn(shader.uniforms.sternGrain.value, 'dispose')
    material.dispose()
    expect(release).toHaveBeenCalledOnce()
    for (const mesh of meshes) mesh.geometry.dispose()
  })
})
