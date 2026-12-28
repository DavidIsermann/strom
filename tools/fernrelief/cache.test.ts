import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it, vi } from 'vitest'
import * as THREE from 'three'
import { createLongTerrain } from '../../src/fernrelief'
import { Path, offset, type XYZ } from '../../src/world/path'

const cache = process.env.FERNRELIEF_CACHE ?? ''

it.skipIf(!cache)(
  'fits the whole ride and frees streamed pages on the actual local assets',
  async () => {
    const course: {
      route: XYZ[]
      eastBank: XYZ[]
      westBank: XYZ[]
      spans: { from: number; to: number }[]
    } = JSON.parse(
      execFileSync('node', ['tools/fernrelief/course.mjs', process.env.COURSE || 'src/long-course'], {
        maxBuffer: 4 * 1024 * 1024,
        encoding: 'utf8',
      }),
    )
    const path = new Path(course.route)
    const requests = new Set()
    let open = 0,
      peakTextures = 0
    vi.stubGlobal('fetch', async (url: string) => {
      const file = url.slice('/fernrelief/'.length)
      requests.add(file)
      return new Response(readFileSync(join(cache, file)))
    })
    // Chrome exercises the shader separately. This test needs no GL context.
    vi.stubGlobal('createImageBitmap', async () => {
      peakTextures = Math.max(peakTextures, ++open)
      return {
        close() {
          open--
        },
      }
    })
    let terrain
    try {
      terrain = await createLongTerrain(course)
      const { ground, root } = terrain
      let min = Infinity,
        max = 0,
        probes = 0,
        wet = 0,
        peak = 0,
        closest = Infinity,
        rays = 0
      const airborne = (d: number) => course.spans.some((span) => d >= span.from && d <= span.to)
      for (let d = 0; d < path.length; d++) {
        const centre = path.at(d)
        for (const lateral of [-2.4, -1.8, -0.9, 0, 0.9, 1.8, 2.4]) {
          const { x, z, y } = offset(centre, lateral)
          const h = ground(x, z)
          if (!airborne(d)) {
            if (h <= 0) throw new Error('Flooded verge at ' + d)
            max = Math.max(max, y - h)
          }
          min = Math.min(min, y - h)
          probes++
        }
      }
      expect(min).toBeGreaterThan(0.065)
      expect(max).toBeLessThan(0.27)
      for (let k = 0; k < course.eastBank.length; k++) {
        const a = course.eastBank[k],
          b = course.westBank[k]
        if (a.z > -3 || b.z > -3) continue
        for (const t of [0.1, 0.5, 0.9]) {
          const h = ground(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)
          if (h >= 0) throw new Error('Dry Rhine cross section ' + k)
          wet++
        }
      }
      expect(wet).toBeGreaterThan(1500)
      // Harbour, Wendebecken and the central channel under the swing bridge.
      for (const [x, z] of [
        [-6812, -12135],
        [-5590, -10943],
        [-7463, -12698],
        [-7484, -12680],
      ]) {
        expect(ground(x, z)).toBeLessThan(-0.5)
      }
      const under = ground(-3946, -5049)
      expect(under).toBeGreaterThan(5)
      expect(under).toBeLessThan(7)
      // Probe the actual drawn LOD from directly below the rider to 500 m
      // ahead, including both levels of the A44 and all six ramp limits.
      const ray = new THREE.Raycaster()
      ray.ray.direction.set(0, -1, 0)
      const stations = [
        ...Array.from({ length: 100 }, (_, i) => (i * path.length) / 100),
        ...course.spans.flatMap((s) => [s.from, s.to]),
        4600,
        5100,
        31440,
      ]
      for (const d of stations) {
        const pos = path.at(d)
        terrain.update(pos.x, pos.z, d)
        await new Promise((resolve) => setImmediate(resolve))
        peak = Math.max(
          peak,
          root.children.reduce(
            (sum, page) => sum + (page as THREE.Mesh).geometry.drawRange.count / 3,
            0,
          ),
        )
        for (const ahead of [0, 56, 200, 500]) {
          const p = path.at(d + ahead)
          for (const side of [-2.4, -1.8, 0, 1.8, 2.4]) {
            const { x, z, y } = offset(p, side)
            ray.ray.origin.set(x, 100, z)
            const hit = ray.intersectObject(root, true)[0]
            if (!hit) throw new Error('Terrain hole at ' + (d + ahead))
            closest = Math.min(closest, y - hit.point.y)
            rays++
          }
        }
      }
      expect(closest).toBeGreaterThan(0.06)
      expect(peak).toBeLessThan(90000)
      expect(peakTextures).toBeLessThanOrEqual(10)
      expect(requests.size).toBeGreaterThan(50)
      const bytes = readdirSync(cache).reduce((sum, file) => sum + statSync(join(cache, file)).size, 0)
      expect(bytes).toBeLessThan(100e6)
      console.log({ probes, min, max, under, wet, rays, closest, peak, peakTextures, bytes })
      terrain.dispose()
      terrain.update(0, 0, 0)
      expect(open).toBe(0)
      expect(root.children).toHaveLength(0)
    } finally {
      terrain?.dispose()
      vi.unstubAllGlobals()
    }
  },
  120_000,
)
