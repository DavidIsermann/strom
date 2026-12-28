import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3, type BufferGeometry } from 'three'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { passages } from '../../tools/clearance/passages'
import { groundSampler } from '../terrain/field'
import { north, rhine } from '../terrain/grid'
import { heightPlanes } from '../terrain/heightPlanes'
import { circuits } from '../world/course'
import { relief } from '../world/fallback/relief'
import { offset } from '../world/path'
import { rideCamera } from '../world/rideCamera'
import { bond, wall } from './geometry'
import { createLandmarks } from './index'

const origin = [-452, 9.4, 1240] as const
const views = ['cockpit', 'chase', 'side', 'wide'] as const
const stretches = [[1040, 1100], [1950, 2080]]

let scene: ReturnType<typeof createLandmarks>
let landtag: Mesh<BufferGeometry>
beforeAll(() => {
  scene = createLandmarks()
  landtag = scene.root.getObjectByName('Landtag NRW') as Mesh<BufferGeometry>
  landtag.updateWorldMatrix(true, false)
})
afterAll(() => scene.dispose())

/** Outline of the previous building in plan, including roofs and overhangs. */
function covered(x: number, z: number) {
  const slack = .012
  const disk = (a: number, b: number, r: number) => Math.hypot(x - a, z - b) <= r + slack
  const box = (a: number, b: number, w: number, d: number, turn = 0) => {
    const u = (x - a) * Math.cos(turn) + (z - b) * Math.sin(turn)
    const v = (z - b) * Math.cos(turn) - (x - a) * Math.sin(turn)
    return Math.abs(u) <= w / 2 + slack && Math.abs(v) <= d / 2 + slack
  }
  if (disk(0, 0, 30.21) || disk(-33, 17, 10.78) || disk(39, -11, 10.78) || disk(0, 46, 8.82)) return true
  if (box(0, -30.3, 15.45, 5.42) || box(0, -30, 15.14, 6.26)) return true
  if ([[-30, 34], [34, 13], [14, 33]].some(([a, b]) => box(a, b, 19.3, 23.3, .31))) return true
  const r = Math.hypot(x - 5, z - 16), angle = Math.atan2(z - 16, x - 5)
  return [[1.65, 3.29], [-.74, 1.27]].some(([from, to]) => {
    const step = (to - from) / 27, edge = .15 / r
    for (const a of [angle, angle + 2 * Math.PI]) {
      if (a < from - edge || a > to + edge) continue
      const j = Math.min(26, Math.max(0, Math.floor((a - from) / step)))
      // Cores reach 65.45 m, the glazed storeys between them 64.31 m.
      const near = [j, Math.floor((a - from) / step - .1), Math.floor((a - from) / step + .1)]
      const core = near.some(i => i % 9 === 0 || i === 26)
      return r > 45.7 && r <= (core ? 65.47 : 64.33)
    }
    return false
  })
}

it('keeps every vertex within the previous plan of the building', () => {
  const p = landtag.geometry.getAttribute('position')
  const outside = new Set<string>()
  for (let i = 0; i < p.count; i++) {
    if (!covered(p.getX(i), p.getZ(i)))
      outside.add([p.getX(i), p.getY(i), p.getZ(i)].map(v => v.toFixed(2)).join(' '))
  }
  expect([...outside].slice(0, 12)).toEqual([])
})

it('stays inside the budget and keeps the distant silhouette cheap', () => {
  const triangles = [100, 300, 900].map(d => {
    scene.update(origin[0] + d, origin[2], 0)
    return landtag.geometry.drawRange.count / 3
  })
  expect(triangles[0]).toBeLessThan(23_000)
  expect(triangles[1]).toBeLessThan(14_500)
  expect(triangles[2]).toBeLessThan(7_000)
  let bytes = landtag.geometry.index!.array.byteLength
  for (const a of Object.values(landtag.geometry.attributes)) bytes += a.array.byteLength
  expect(bytes).toBeLessThan(3_000_000)
  expect(landtag.children).toHaveLength(0)
  expect(landtag.material).toBe((scene.root.getObjectByName('Tonhalle') as Mesh).material)
})

it('measures the masonry in metres and hangs vertical joints in a running bond', () => {
  const { position: p, uv, surface, normal: n } = landtag.geometry.attributes
  const index = landtag.geometry.index!
  let area = 0
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => index.getX(i + k))
    if (Math.round(surface.getX(a)) !== 8 || Math.abs(n.getY(a)) > .7) continue
    for (const [s, t] of [[a, b], [b, c], [c, a]]) {
      const real = Math.hypot(p.getX(s) - p.getX(t), p.getY(s) - p.getY(t), p.getZ(s) - p.getZ(t))
      const mapped = Math.hypot(uv.getX(s) - uv.getX(t), uv.getY(s) - uv.getY(t)) / wall.scale
      expect(Math.abs(mapped - real)).toBeLessThan(.02 + real * .004)
      area += real
    }
    expect(uv.getY(a) / wall.scale - wall.shift).toBeCloseTo(p.getY(a), 1)
  }
  expect(area).toBeGreaterThan(1000)
  // Seven courses fill one 3.47 m panel of the street cladding.
  expect(bond.height * 7).toBeCloseTo(3.47, 3)
})

for (const id of ['city', 'north'] as const) {
  const course = circuits[id]
  const grid = id === 'city' ? rhine : north
  const file = join(process.env.STROM_ASSETS ?? 'public', 'terrain', grid.file)
  const surfaces = [['fallback', () => relief(course).ground]] as [string, () => (x: number, z: number) => number][]
  if (existsSync(file)) surfaces.push(['DGM1', () => {
    const bytes = gunzipSync(readFileSync(file))
    const field = heightPlanes(grid.vertices, () => grid.stride)
    field.write(bytes.subarray(4, 4 + grid.vertices * 2))
    return groundSampler(field.heights, grid)
  }])

  describe(id, () => {
    it('leaves five metres on both sides of the riding line', () => {
      expect(passages(course, { left: 5, right: 5, floor: .03, height: 3.9 })(landtag)).toEqual([])
    })

    it('never comes between a camera and the rider, including the bends', () => {
      const ray = new Raycaster()
      for (const [from, to] of stretches) for (let s = from; s <= to; s += 2) {
        const p = course.at(s, 3.8)
        for (const view of views) {
          const { eye } = rideCamera(course, s, view)
          for (const height of [.35, 1.55]) {
            const target = offset(p, 0, height)
            ray.ray.origin.copy(eye)
            ray.ray.direction.set(target.x - eye.x, target.y - eye.y, target.z - eye.z)
            ray.far = ray.ray.direction.length()
            ray.ray.direction.normalize()
            expect(ray.intersectObject(landtag), `${view} ${s}`).toHaveLength(0)
          }
        }
      }
    })

    it.each(surfaces)('founds every wall below the ground on the %s', (_, load) => {
      const ground = load()
      const ray = new Raycaster()
      const gaps: string[] = []
      // Aim at the wall ten centimetres above and below the ground line.
      function probe(name: string, x: number, z: number, nx: number, nz: number) {
        const wx = origin[0] + x, wz = origin[2] + z
        // The survey buries the wall towards the courtyard up to the glazing.
        if (ground(wx, wz) > origin[1] + 3.85) return
        for (const dy of [-.1, .1]) {
          ray.set(new Vector3(wx + nx * .5, ground(wx, wz) + dy, wz + nz * .5), new Vector3(-nx, 0, -nz))
          ray.far = 1.1
          if (!ray.intersectObject(landtag).length) gaps.push(`${name} ${x.toFixed(1)} ${z.toFixed(1)}`)
        }
      }
      const round = (name: string, x: number, z: number, r: number, from: number, to: number, n: number) => {
        for (let i = 0; i < n; i++) {
          const a = from + (to - from) * (i + .5) / n
          probe(name, x + r * Math.cos(a), z + r * Math.sin(a), Math.cos(a), Math.sin(a))
        }
      }
      round('hall', 0, 0, 30, 0, 2 * Math.PI, 90)
      round('pavilion', -33, 17, 10.46, 0, 2 * Math.PI, 24)
      round('pavilion', 39, -11, 10.46, 0, 2 * Math.PI, 24)
      round('pavilion', 0, 46, 8.5, 0, 2 * Math.PI, 24)
      for (const [from, to] of [[1.65, 3.29], [-.74, 1.27]]) for (let j = 0; j < 27; j++) {
        const step = (to - from) / 27, r = j % 9 === 0 || j === 26 ? 65.4 : 60
        round('wing', 5, 16, r, from + j * step, from + (j + 1) * step, 2)
      }
      for (const [x, z] of [[-30, 34], [34, 13], [14, 33]]) for (let side = 0; side < 4; side++) {
        const a = .31 + side * Math.PI / 2, r = side % 2 ? 11.5 : 9.5, w = side % 2 ? 9 : 11
        for (const t of [-1, -.5, 0, .5, 1]) probe('block', x + Math.cos(a) * r - Math.sin(a) * w * t,
          z + Math.sin(a) * r + Math.cos(a) * w * t, Math.cos(a), Math.sin(a))
      }
      for (let t = -7.5; t <= 7.5; t += 1.5) probe('terrace', t, -32.87, 0, -1)
      for (const x of [-7.63, 7.63]) for (const z of [-32.7, -31, -30]) probe('terrace', x, z, Math.sign(x), 0)
      expect(gaps).toEqual([])
    })
  })
}

it('shows closed, outward-facing surfaces from the saddle on both stretches', () => {
  // An open edge or reversed face would let the sky or a back face through.
  const both = new Mesh(landtag.geometry, new MeshBasicMaterial({ side: DoubleSide }))
  both.position.copy(landtag.position)
  both.updateMatrixWorld()
  const ray = new Raycaster()
  const seen = new Map<number, number>()
  const reversed: string[] = []
  const world = new Vector3()
  for (const [from, to] of stretches) for (let s = from; s <= to; s += 10) {
    const { eye, target } = rideCamera(circuits.city, s, 'chase')
    const yaw = Math.atan2(target.z - eye.z, target.x - eye.x)
    for (let i = 0; i < 12; i++) for (let k = 0; k < 7; k++) {
      const a = yaw - i * .067, t = k * .061 - .06
      ray.ray.origin.copy(eye)
      ray.ray.direction.set(Math.cos(a) * Math.cos(t), Math.sin(t), Math.sin(a) * Math.cos(t))
      ray.far = 130
      const hit = ray.intersectObject(both)[0]
      if (!hit) continue
      const { normal, surface } = landtag.geometry.attributes
      world.fromBufferAttribute(normal, hit.face!.a)
      if (hit.face!.normal.dot(ray.ray.direction) > 0 || world.dot(hit.face!.normal) < .9)
        reversed.push(`${s} ${hit.point.toArray().map((v, j) => (v - origin[j]).toFixed(2))}`)
      const kind = Math.round(surface.getX(hit.face!.a))
      seen.set(kind, (seen.get(kind) ?? 0) + 1)
    }
  }
  both.material.dispose()
  expect(reversed).toEqual([])
  for (const kind of [8, 9, 10]) expect(seen.get(kind) ?? 0).toBeGreaterThan(20)
})
