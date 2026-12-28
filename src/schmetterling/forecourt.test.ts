import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import * as T from 'three'
import { describe, expect, it, vi } from 'vitest'
import { groundFor } from '../../tools/encounters/ground'
import { avus } from '../eichkamp/avus'
import { buildPavement, streetLevel } from '../eichkamp/pavement'
import { circuits } from '../world/course'
import { offset } from '../world/path'
import { rideCamera } from '../world/rideCamera'
import { createSchmetterling } from './index'
import { strip } from './forecourt'
import { turf } from './site'

vi.mock('../grunewald/brushes', () => ({ brush: () => ({}) }))

const course = circuits.havel
const assets = process.env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets')
const origin = course.at(0)
const aside = (x: number, z: number) => (z - origin.z) * origin.dx - (x - origin.x) * origin.dz

// The surveyed strip in world coordinates, and the distance to its edge.
const outline = strip.map(([s, r]) => offset(course.at(s), r))
function inside(x: number, z: number) {
  let hit = false
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]
    if (a.z > z !== b.z > z && x < a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z)) hit = !hit
  })
  return hit
}
function rim(x: number, z: number) {
  return Math.min(
    ...outline.map((a, i) => {
      const b = outline[(i + 1) % outline.length]
      const dx = b.x - a.x,
        dz = b.z - a.z
      const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
      return Math.hypot(x - a.x - t * dx, z - a.z - t * dz)
    }),
  )
}

describe('Vorplatz', () => {
  for (const [name, path] of [
    ['base', ''],
    ['DGM1', assets],
  ])
    it.skipIf(!!path && !existsSync(join(path, 'havel-terrain/grunewald-v1.bin')))(
      'seats the planted strip and the verges on the real paving and ' + name,
      async () => {
        const ground = await groundFor(course, path)
        const level = streetLevel(course, ground)
        const stage = createSchmetterling(course, ground)
        const place = stage.root.children.find((n) => n.name.endsWith('Vorplatz')) as T.Mesh
        const street = new T.Group()
        buildPavement(street, level, ground, avus(level).motorway, course, [])
        const paving = (street.children as T.Mesh[]).filter(({ geometry }) => {
          const { center, radius } = geometry.boundingSphere!
          return Math.hypot(center.x - origin.x, center.z - origin.z) < radius + 50
        })
        const over = (x: number, y: number, z: number) => {
          const ray = new T.Raycaster(new T.Vector3(x, y + 4, z), new T.Vector3(0, -1, 0), 0, 9)
          const [hit] = ray.intersectObjects(paving)
          return hit && y - hit.point.y
        }
        const p = place.geometry.getAttribute('position'),
          n = place.geometry.getAttribute('normal'),
          surface = place.geometry.getAttribute('surface')
        const seen = new Set<string>()
        let planted = 0,
          seams = 0
        for (let i = 0; i < p.count; i++) {
          if (surface.getZ(i) !== turf) continue
          const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]
          expect(n.getY(i)).toBeGreaterThan(0)
          // Neighbouring faces repeat their welded corners.
          const key = [x, y, z].map((v) => v.toFixed(3)).join()
          if (seen.has(key)) continue
          seen.add(key)
          if (inside(x, z) || rim(x, z) < 0.05) {
            // No floating edge, no setts breaking through the grass.
            const height = over(x, y, z)
            expect(height).toBeLessThan(0.2)
            const d = rim(x, z)
            if (d < 0.01) expect(height).toBeLessThan(0.005)
            if (d > 0.95) {
              expect(height).toBeGreaterThan(0.03)
              planted++
            }
          } else {
            const height = y - ground(x, z)
            expect(height).toBeGreaterThan(-0.08)
            expect(height).toBeLessThan(0.42)
            expect(aside(x, z)).toBeGreaterThan(5)
            const slab = over(x, y, z)
            if (slab !== undefined) expect(slab).toBeLessThan(0.05)
            if (height > 0.08) seams++
          }
        }
        expect(planted).toBeGreaterThan(20)
        expect(seams).toBeGreaterThan(100)
        stage.dispose()
      },
      60000,
    )

  it('keeps every camera well away and shows the board upright to the approaching rider', () => {
    const ground = () => 17.5
    const stage = createSchmetterling(course, ground)
    const place = stage.root.children.find((n) => n.name.endsWith('Vorplatz')) as T.Mesh
    const p = place.geometry.getAttribute('position')
    const points = Array.from({ length: p.count }, (_, i) => new T.Vector3().fromBufferAttribute(p, i))
    const corners = [...new Map(points.map((q) => [`${q.x.toFixed(1)},${q.z.toFixed(1)}`, q])).values()]
    let nearest = Infinity
    for (let s = -90; s <= 45; s += 0.5)
      for (const view of ['chase', 'side', 'cockpit', 'wide'] as const) {
        const { eye } = rideCamera(course, s, view)
        for (const q of corners) nearest = Math.min(nearest, Math.hypot(q.x - eye.x, q.z - eye.z))
      }
    expect(nearest).toBeGreaterThan(1.65)

    // The mirror image of a sign would swap the two ends of the name.
    const { eye, target, fov } = rideCamera(course, -45, 'chase')
    const camera = new T.PerspectiveCamera(fov, 16 / 9, 0.1, 500)
    camera.position.set(eye.x, eye.y, eye.z)
    camera.lookAt(target.x, target.y, target.z)
    camera.updateMatrixWorld(true)
    const foot = offset(course.at(-37.35), 11.55)
    const board = points
      .filter((q) => Math.hypot(q.x - foot.x, q.z - foot.z) < 0.47 && q.y > 17.5 + 0.255 + 2.9)
      .map((q) => q.clone().project(camera))
    const x = board.map((q) => q.x)
    expect(board.length).toBeGreaterThan(200)
    expect(Math.min(...x)).toBeGreaterThan(-1)
    expect(Math.max(...x)).toBeLessThan(1)
    expect((Math.max(...x) - Math.min(...x)) * 960).toBeGreaterThan(30)
    const color = place.geometry.getAttribute('color')
    const mean = (test: (r: number, g: number, b: number) => boolean) => {
      const some = points
        .filter(
          (q, i) =>
            Math.hypot(q.x - foot.x, q.z - foot.z) < 0.47 &&
            test(color.getX(i), color.getY(i), color.getZ(i)),
        )
        .map((q) => q.clone().project(camera))
      expect(some.length).toBeGreaterThan(3)
      return some.reduce((sum, q) => sum + q.x, 0) / some.length
    }
    const blue = mean((r, g, b) => b > 0.3 && r < 0.05)
    const red = mean((r, g, b) => r > 0.2 && g < 0.1 && b < 0.06)
    // The butterfly belongs at the end of the second line.
    expect(red).toBeGreaterThan(blue)
    stage.dispose()
  })
})
