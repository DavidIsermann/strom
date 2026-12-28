import { expect, it } from 'vitest'
import * as THREE from 'three'
import { readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Path, offset, type XYZ } from '../../src/world/path'
import { cuts } from '../../src/havel-terrain/contours'
import { decode, type Route } from '../../src/havel-terrain/field'
import { fallback } from '../../src/havel-terrain/fallback'
import { fitRoad, profile } from '../../src/havel-terrain/road'
import { railAxes } from '../../src/havel-terrain/railbed'
import { refine } from '../../src/havel-terrain/lod'
import { mesh } from '../../src/havel-terrain/mesh'

const course = process.env.HAVEL_COURSE
const assets = process.env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets')
type Ride = { route: XYZ[]; sections: Route['sections']; spans: Route['spans'] }

function heightFile() {
  const input = readFileSync(join(assets, 'havel-terrain/grunewald-v1.bin'))
  return decode(new Response(input).body!.pipeThrough(new DecompressionStream('gzip')))
}

// Test the actual published triangles, including the shader's interpolated
// heights. Bin the road probes so testing an entire lap stays inexpensive.
function clearance(root: THREE.Group, eye: XYZ, probes: XYZ[]) {
  const points = new Map<number, XYZ[]>()
  function bin(x: number, z: number) {
    return Math.floor(x / 8) + 4096 * Math.floor(z / 8)
  }
  for (const p of probes) {
    const key = bin(p.x, p.z)
    let group = points.get(key)
    if (!group) points.set(key, (group = []))
    group.push(p)
  }
  let minimum = Infinity,
    at: XYZ | undefined
  const hits = new Set<XYZ>()
  let triangles = 0
  for (const page of root.children) {
    if (!(page instanceof THREE.Mesh)) throw new Error('Expected terrain mesh')
    const g: THREE.BufferGeometry = page.geometry
    const { start, count } = g.drawRange
    const p = g.getAttribute('position'),
      m = g.getAttribute('havelMorph'),
      vertices = g.index!.array
    function height(i: number) {
      const r = m.getY(i)
      const y = p.getY(i)
      if (!r) return y
      const d = Math.hypot(p.getX(i) - eye.x, p.getZ(i) - eye.z)
      const t = THREE.MathUtils.smoothstep(d, r - 6 - Math.min(0.24 * r, 55), r - 6)
      return y * (1 - t) + 0.005 * m.getX(i) * t
    }
    triangles += count / 3
    for (let k = start; k < start + count; k += 3) {
      const a = vertices[k],
        b = vertices[k + 1],
        c = vertices[k + 2]
      const x = p.getX(a),
        z = p.getZ(a)
      if (Math.abs(x - eye.x) > 610 || Math.abs(z - eye.z) > 610) continue
      const u = p.getX(b) - x,
        v = p.getZ(b) - z,
        w = p.getX(c) - x,
        t = p.getZ(c) - z
      const det = u * t - v * w
      if (!(det < 0)) throw new Error('Inverted or degenerate triangle')
      for (let j = Math.floor((z + Math.min(0, v, t)) / 8); j <= (z + Math.max(0, v, t)) / 8; j++) {
        for (let i = Math.floor((x + Math.min(0, u, w)) / 8); i <= (x + Math.max(0, u, w)) / 8; i++) {
          const bucket = points.get(i + 4096 * j)
          if (!bucket) continue
          for (const q of bucket) {
            const s = ((q.x - x) * t - (q.z - z) * w) / det
            const f = ((q.z - z) * u - (q.x - x) * v) / det
            if (s < -1e-8 || f < -1e-8 || s + f > 1 + 1e-8) continue
            hits.add(q)
            const ground = (1 - s - f) * height(a) + s * height(b) + f * height(c)
            if (q.y - ground < minimum) {
              minimum = q.y - ground
              at = q
            }
          }
        }
      }
    }
  }
  expect(hits.size).toBe(probes.length)
  expect(minimum, JSON.stringify(at)).toBeGreaterThan(0.05)
  return { minimum, triangles }
}

for (const measured of [true, false]) {
  it.skipIf(!course)(
    'keeps the complete Grunewald lap clear · ' + (measured ? 'DGM1' : 'base'),
    async () => {
      const raw: Ride = JSON.parse(readFileSync(course!, 'utf8'))
      const path = new Path(raw.route)
      const route = {
        points: raw.route,
        distances: path.distances,
        sections: raw.sections,
        spans: raw.spans,
      }
      const field = measured ? await heightFile() : fallback(route)
      fitRoad(field, route)
      refine(field)
      const material = new THREE.MeshLambertMaterial()
      const obj = mesh(field, material)
      try {
        let min = Infinity,
          max = 0,
          nearest = Infinity,
          peak = 0
        for (let m = 0; m < path.length; m += 0.33) {
          const p = path.at(m),
            { left, right } = profile(raw.sections, path.length, m)
          const bridge = raw.spans.some((s) => s.from <= m && s.to >= m)
          for (let i = 0; i <= 12; i++) {
            const v = offset(p, -left + ((right + left) * i) / 12)
            const h = obj.ground(v.x, v.z)
            min = Math.min(min, v.y - h)
            if (!bridge) {
              if (h <= 0) throw new Error('Submerged at ' + m)
              max = Math.max(max, v.y - h)
            }
          }
        }
        expect(min).toBeGreaterThan(0.095)
        expect(max).toBeLessThan(0.21)
        for (const span of raw.spans) {
          const p = path.at((span.from + span.to) / 2)
          expect(p.y - obj.ground(p.x, p.z)).toBeGreaterThan(3.2)
        }
        // Every track at both stations and on the connecting line, not only
        // the slices under a bridge. The ballast extends to -1.78 m. Sleepers
        // are at +0.19 m, rail heads at +0.361 m.
        expect(railAxes).toHaveLength(17)
        for (const rows of railAxes) {
          const axis = new Path(
            rows.map(([x, z, y]) => ({ x, z, y })),
            false,
          )
          let high = -Infinity,
            low = Infinity
          for (const p of axis.sections(0.5)) {
            for (const lateral of [-2.08, -1.32, -0.752, 0, 0.752, 1.32, 2.08]) {
              const { x, z } = offset(p, lateral)
              const relative = obj.ground(x, z) - p.y
              if (Math.abs(lateral) <= 1.32) high = Math.max(high, relative)
              low = Math.min(low, relative)
            }
          }
          expect(high).toBeLessThan(0.14)
          expect(low).toBeGreaterThan(-1.78)
        }
        // Low banks on the lakeside of the route must not become hills if
        // the large terrain pack is unavailable.
        for (const [s, d, limit] of [
          [8349, -15, 4.6],
          [9795, -30, 1],
          [14410, -50, 2.4],
          [15290, -15, 2.8],
        ]) {
          const p = offset(path.at(s), d)
          expect(obj.ground(p.x, p.z)).toBeLessThan(limit)
        }
        for (const [level, ...pts] of cuts) {
          for (let k = 0; k + 3 < pts.length; k += 2) {
            const x = pts[k],
              z = pts[k + 1],
              dx = pts[k + 2] - x,
              dz = pts[k + 3] - z
            for (let j = 0; j <= 100; j++) {
              if (obj.ground(x + (j / 100) * dx, z + (j / 100) * dz) > level - 0.17)
                throw new Error('Blocked railway')
            }
          }
        }
        for (const [x, z] of [
          [-4280, 3740],
          [-3679, 2208],
          [-3505, -600],
          [-2650, -1380],
          [-2490, -2000],
        ]) {
          expect(obj.ground(x, z)).toBeLessThan(0)
        }
        expect(obj.ground(-3617, 1314)).toBeCloseTo(48.5, 0)
        expect(obj.ground(-3964, 2487)).toBeGreaterThan(1)
        for (let m = 0; m < path.length; m += 450) {
          const eye = path.at(m)
          obj.update(eye.x, eye.z)
          const probes: XYZ[] = []
          for (let d = m; d < Math.min(path.length, m + 450); d += 1) {
            const p = path.at(d),
              { left, right } = profile(raw.sections, path.length, d)
            for (let i = 0; i <= 7; i++) probes.push(offset(p, -left + ((right + left) * i) / 7))
          }
          const { minimum, triangles } = clearance(obj.root, eye, probes)
          peak = Math.max(peak, triangles)
          nearest = Math.min(nearest, minimum)
        }
        console.log({ min, max, nearest, peak })
        expect(peak).toBeLessThan(90_000)
      } finally {
        obj.dispose()
        material.dispose()
      }
    },
    45_000,
  )
}
