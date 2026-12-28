import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Mesh, Vector3 } from 'three'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { data } from '../../src/eichkamp/pavement'
import { crossings } from '../../src/eichkamp/footprint'
import streets from '../../src/eichkamp/streets.json'
import { createGleisbogen } from '../../src/gleisbogen'
import { createTankstelle, indoors } from '../../src/gleisbogen/tankstelle'
import { coat } from '../../src/gleisbogen/tankstelle/model'
import { clearings, front, roof, shop, wash, type Frame } from '../../src/gleisbogen/tankstelle/survey'
import { sections } from '../../src/havel-course'
import { createHavelstadt } from '../../src/havelstadt'
import { circuits } from '../../src/world/course'
import { havelSites } from '../../src/world/havelSites'
import { offset, type XYZ } from '../../src/world/path'
import { rideCamera, type CameraView } from '../../src/world/rideCamera'
import { Raster, triangles } from '../avus/raster'
import { passages } from '../clearance/passages'
import { groundFor } from '../encounters/ground'

const course = circuits.havel
const assets = process.env.STROM_ASSETS ?? 'public'
const measured = existsSync(join(assets, 'havel-terrain/grunewald-v1.bin'))
type Ground = (x: number, z: number) => number

const local = (f: Frame, p: Pick<XYZ, 'x' | 'z'>) => {
  const x = p.x - f.x,
    z = p.z - f.z
  return [x * f.dx + z * f.dz, z * f.dx - x * f.dz]
}
function* corners(mesh: Mesh) {
  const { position, finish } = mesh.geometry.attributes
  for (let i = 0; i < position.count; i++)
    yield { p: new Vector3().fromBufferAttribute(position, i), kind: finish.getX(i) }
}

for (const variant of ['base', 'dgm'])
  describe.skipIf(variant === 'dgm' && !measured)('Tankstelle am Abzweig, ' + variant, () => {
    let ground: Ground, corner: ReturnType<typeof createTankstelle>
    beforeAll(async () => {
      ground = await groundFor(course, variant === 'dgm' ? assets : '')
      corner = createTankstelle(course, ground)
    }, 60000)
    afterAll(() => corner?.dispose())

    it('stays behind the sidewalk, clear of the rider and of every camera', () => {
      const lane = passages(course, { left: 4.8, right: 4.8, floor: -2, height: 9 })
      expect(lane(corner.mesh)).toEqual([])
      const walk = crossings(data.sidewalk)
      let tall = Infinity,
        over = Infinity,
        onWalk = 0
      for (const { p } of corners(corner.mesh)) {
        const { distance, separation } = course.project(p)
        const h = p.y - course.position(distance).y
        // Kerbs and planting beds slide under the slabs, nothing rises from them.
        if (h < 0.42) continue
        // The roof of the side door hangs above head height.
        if (h > 2.6) over = Math.min(over, separation)
        else tall = Math.min(tall, separation)
        if (h < 2.6 && walk(p.x, p.z)) onWalk++
      }
      const points = Array.from(corners(corner.mesh), ({ p }) => p)
      let eye = Infinity
      for (let s = 19300; s < 19470; s += 2)
        for (const view of ['chase', 'side', 'cockpit', 'wide'] as CameraView[]) {
          const shot = rideCamera(course, s, view)
          const { x, y, z } = shot.eye
          for (const p of points) eye = Math.min(eye, Math.hypot(p.x - x, p.y - y, p.z - z))
        }
      console.log(
        variant,
        'aufgehende Teile ab',
        tall.toFixed(2),
        'm, oben ab',
        over.toFixed(2),
        'm, Kamera',
        eye.toFixed(2),
        'm',
      )
      expect(onWalk).toBe(0)
      expect(tall).toBeGreaterThan(5.35)
      expect(over).toBeGreaterThan(5.15)
      expect(eye).toBeGreaterThan(4)
    }, 30000)

    it('keeps lamps, signals and signs free', () => {
      const { lights } = havelSites(course, ground)
      const posts = [...lights, ...streets.props.map(([, , x, z]) => ({ x, z }) as XYZ)].filter(
        (p) => Math.hypot(p.x - 716, p.z + 2028) < 70,
      )
      expect(posts.length).toBeGreaterThan(5)
      let nearest = Infinity
      for (const { p } of corners(corner.mesh)) {
        if (p.y < ground(p.x, p.z) + 0.45) continue
        for (const q of posts) nearest = Math.min(nearest, Math.hypot(p.x - q.x, p.z - q.z))
      }
      console.log(variant, 'nächster Mast', nearest.toFixed(2), 'm')
      expect(nearest).toBeGreaterThan(0.8)
    })

    it('lays the asphalt above the terrain and keeps wild growth out of it', () => {
      const { position, finish } = corner.mesh.geometry.attributes
      const index = corner.mesh.geometry.index!
      let low = Infinity,
        high = 0,
        steep = 0,
        wild = 0
      const v = [new Vector3(), new Vector3(), new Vector3()]
      for (let i = 0; i < index.count; i += 3) {
        if (finish.getX(index.getX(i)) !== coat.asphalt) continue
        v.forEach((p, k) => p.fromBufferAttribute(position, index.getX(i + k)))
        const area = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0]))
        if (area.length() < 0.02) continue
        // Slivers narrower than 0.3 m have no slope that anyone could see.
        const longest = Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0]))
        if (area.length() / longest > 0.3)
          steep = Math.max(steep, Math.hypot(area.x, area.z) / Math.abs(area.y))
        for (const [a, b] of [
          [1 / 3, 1 / 3],
          [0.6, 0.2],
          [0.2, 0.6],
          [0.2, 0.2],
          [0.5, 0.5],
        ]) {
          const p = v[0]
            .clone()
            .multiplyScalar(1 - a - b)
            .addScaledVector(v[1], a)
            .addScaledVector(v[2], b)
          if (indoors(p.x, p.z)) continue
          const gap = p.y - ground(p.x, p.z)
          low = Math.min(low, gap)
          high = Math.max(high, gap)
          if (!clearings.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < c.radius)) wild++
        }
      }
      console.log(variant, { low, high, steep, wild })
      expect(low).toBeGreaterThan(0.005)
      // The steepest spot is a 12 cm hump of the measured relief at the bed next to the wash hall.
      expect(steep).toBeLessThan(variant === 'dgm' ? 0.32 : 0.18)
      expect(wild).toBe(0)
    })

    it('joins the existing cutting with one draw and one shadow, and only near the corner', () => {
      const stage = createGleisbogen(course, ground)
      const mesh = stage.root.getObjectByName(corner.mesh.name) as Mesh
      const total = mesh.geometry.index!.count / 3
      const memory = [mesh.geometry.index!, ...Object.values(mesh.geometry.attributes)].reduce(
        (n, a) => n + a.array.byteLength,
        0,
      )
      const seen: number[] = []
      let coarse = Infinity
      for (let s = 0; s < course.length; s += 5) {
        const p = course.position(s)
        stage.update(p.x, p.z, 0)
        if (!mesh.visible || !stage.root.visible) continue
        seen.push(s)
        coarse = Math.min(coarse, mesh.geometry.drawRange.count / 3)
      }
      console.log(variant, {
        total,
        coarse,
        kB: Math.round(memory / 1024),
        from: seen[0],
        to: seen.at(-1),
      })
      expect(total).toBeLessThan(9000)
      expect(coarse).toBeLessThan(6500)
      expect(seen[0]).toBeGreaterThan(19050)
      expect(seen.at(-1)).toBeLessThan(19750)
      expect(mesh.castShadow).toBe(true)
      const gone = vi.fn()
      mesh.geometry.addEventListener('dispose', gone)
      ;(mesh.material as { addEventListener: (n: string, f: () => void) => void }).addEventListener(
        'dispose',
        gone,
      )
      stage.setDusk?.(true)
      stage.setDusk?.(false)
      stage.dispose()
      stage.dispose()
      expect(gone).toHaveBeenCalledTimes(2)
    })

    it('replaces the two brick boxes in the view of the rider', async () => {
      vi.stubGlobal('fetch', async (path: string) =>
        variant === 'dgm'
          ? new Response(new Uint8Array(readFileSync(join(assets, path))))
          : new Response(null, { status: 404 }),
      )
      const city = await createHavelstadt(course, sections, ground, havelSites(course, ground).buildings)
      vi.unstubAllGlobals()
      // Generic walls of the shop and the wash hall with all their fittings.
      const boxes: XYZ[][] = []
      let shown = 0
      for (const m of city.root.children as Mesh[]) {
        const { center, radius } =
          m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere!)
        if (Math.hypot(center.x - 716, center.z + 2028) > radius + 40) continue
        for (const { points } of triangles(m)) {
          const mid = { x: (points[0].x + points[1].x) / 2, z: (points[0].z + points[1].z) / 2 }
          if (Math.hypot(mid.x - 722, mid.z + 2023) > 26) continue
          boxes.push(points)
          for (const p of points) {
            const [u, v] = local(shop, p),
              [a, b] = local(wash, p)
            const top = p.y - shop.y
            const inShop = u > -0.38 && u < front + 0.38 && v > -8.38 && v < 0.45 && top < 3.86
            const inWash = a > -0.39 && a < 11.77 && Math.abs(b) < 3.01 && top < 4.49
            // Side door towards Jafféstraße: both its roof and its step are enclosed.
            const inDoor =
              a > 3.2 && a < 5.34 && b > -3.56 && b < 0 && (top < -0.04 || (top > 3.4 && top < 3.78))
            if (!inShop && !inWash && !inDoor) shown++
          }
        }
      }
      const at = (s: number, view: CameraView, now: boolean) => {
        const f = new Raster(240, 135, rideCamera(course, s, view))
        const step = 3
        for (let x = 640; x < 800; x += step)
          for (let z = -2090; z < -1970; z += step) {
            const q = [
              [x, z],
              [x + step, z],
              [x + step, z + step],
              [x, z + step],
            ].map(([a, b]) => ({ x: a, z: b, y: ground(a, b) }))
            f.triangle([q[0], q[1], q[2]], 1)
            f.triangle([q[0], q[2], q[3]], 1)
          }
        for (let k = 19280; k < 19500; k += 4) {
          const [a, b] = [course.at(k), course.at(k + 4)]
          const [l, r, n, m] = [offset(a, -12), offset(a, 5.2), offset(b, 5.2), offset(b, -12)]
          for (const p of [l, r, n, m]) p.y += 0.05
          f.triangle([l, r, n], 2)
          f.triangle([l, n, m], 2)
        }
        for (const b of boxes) f.triangle(b, 3)
        if (now) f.mesh(corner.mesh, 4)
        const pct = (id: number) => Math.round(1000 * f.share(id)) / 10
        return { boden: pct(1), kasten: pct(3), tankstelle: pct(4) }
      }
      const table: Record<string, object> = {}
      for (const s of [19310, 19330, 19350, 19375, 19395]) {
        const before = at(s, 'chase', false),
          after = at(s, 'chase', true)
        table[s] = {
          'Boden vorher': before.boden,
          'Boden jetzt': after.boden,
          'Kästen vorher': before.kasten,
          'Kästen jetzt': after.kasten,
          Tankstelle: after.tankstelle,
        }
        expect(after.kasten).toBe(0)
        expect(after.tankstelle).toBeGreaterThan(s === 19310 ? 2 : 4)
        expect(after.boden).toBeLessThan(before.boden)
      }
      console.table(table)
      console.log(variant, 'Ecken außerhalb der Hülle:', shown, 'von', boxes.length * 3)
      if (variant === 'dgm') expect(boxes.length).toBeGreaterThan(100)
      expect(shown).toBe(0)
      expect(roof.eaves - 0.35).toBeGreaterThan(4)
      city.dispose()
    }, 60000)
  })
