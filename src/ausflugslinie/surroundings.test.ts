import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Mesh, Raycaster, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { passages } from '../../tools/clearance/passages'
import { lateralRoom, obstructedOrbits } from '../../tools/clearance/room'
import { groundFor } from '../../tools/encounters/ground'
import { plan } from '../grunewald/plan'
import { sections } from '../havel-course'
import { planHavelPeople } from '../havelmenschen'
import { exclusions as trails } from '../waldsaum'
import { circuits } from '../world/course'
import { havelSites } from '../world/havelSites'
import { offset, Path } from '../world/path'
import { rideCamera } from '../world/rideCamera'
import { createStops, groundExclusions, stopExclusions } from './index'
import { footprint, masts, shelters } from './sites'

vi.mock('../grunewald/brushes', () => ({ brush: () => ({}) }))

const course = circuits.havel
const assets = process.env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets')
const everything = { floor: -2, height: 6 }

function stretch(from: number, to: number, right: number) {
  return new Path(
    Array.from({ length: Math.ceil(to - from) + 1 }, (_, i) =>
      offset(course.at(Math.min(to, from + i)), right),
    ),
    false,
  )
}
const near = (p: { x: number; z: number }, range: number) =>
  masts.some((m) => Math.hypot(m.x - p.x, m.z - p.z) < range)

describe.each([
  ['Basisrelief', ''],
  ['DGM1', assets],
])('Haltestellen im Umfeld, %s', (name, path) => {
  it.skipIf(!!path && !existsSync(join(path, 'havel-terrain/grunewald-v1.bin')))(
    'clears the road, the bus door, people, trails and lamps and stands on the ground',
    async () => {
      const ground = await groundFor(course, path)
      const stage = createStops(course, ground)
      try {
        const { root } = stage
        // The complete asphalt with 5 cm to spare. No height is exempt, so
        // this also covers the side camera 2.38 m left of the wheel track.
        expect(passages(course, { left: 5.85, right: 1.75, ...everything })(root)).toEqual([])
        // Include oblique angles in the replay orbit around the return stop.
        const orbit = lateralRoom(course)
        orbit.observe(root)
        expect(obstructedOrbits(course, orbit)).toEqual([])
        // The bus stops from 8,797 to 8,808 m with its door at 8,799 m.
        const solid = (m: Mesh) => !m.name.includes('Wege')
        const kerb = passages(stretch(8796, 8799.7, -6.8), {
          left: 1.05,
          right: 1.05,
          floor: 0,
          height: 3,
        })
        expect(kerb(root, solid)).toEqual([])
        const body = passages(stretch(8797.6, 8807.5, -4.55), {
          left: 1.6,
          right: 1.25,
          floor: 0,
          height: 4.2,
        })
        expect(body(root, solid)).toEqual([])

        let walkers = 0
        for (const person of planHavelPeople(course, ground).people) {
          const line = [person, ...(person.path ?? [])]
          if (!line.some((p) => near(p, 45))) continue
          walkers++
          const track = new Path(
            line.length > 1 ? line : [person, { ...person, x: person.x + 0.1 }],
            false,
          )
          expect(
            passages(track, { left: 0.7, right: 0.7, floor: 0.1, height: 2.1 })(root, solid),
          ).toEqual([])
        }
        expect(walkers).toBeGreaterThan(0)
        const { lights } = havelSites(course, ground)
        for (const own of [...stopExclusions, ...groundExclusions(course)]) {
          for (const p of trails)
            expect(Math.hypot(p.x - own.x, p.z - own.z)).toBeGreaterThan(p.radius + own.radius)
          for (const p of lights)
            expect(Math.hypot(p.x - own.x, p.z - own.z)).toBeGreaterThan(own.radius + 0.5)
        }

        for (const site of shelters) {
          const { low, high } = footprint(site, ground)
          const built = root.getObjectByName(site.place + ' · Glas')
          if (path) expect(high - low).toBeLessThan(0.3)
          else if (site.place === 'Lindwerder') expect(built).toBeDefined()
        }
        if (path)
          for (const place of ['Havelchaussee', 'Lindwerder'])
            expect(root.getObjectByName(place + ' · Glas')).toBeDefined()
        // Paths rest on the terrain without floating or disappearing.
        for (const mesh of root.children as Mesh[]) {
          if (!mesh.name.includes('Wege')) continue
          const { position, trail } = mesh.geometry.attributes
          for (let i = 0; i < position.count; i++) {
            if (trail.getW(i) < 6) continue
            const gap = position.getY(i) - ground(position.getX(i), position.getZ(i))
            expect(gap).toBeGreaterThan(-0.01)
            expect(gap).toBeLessThan(0.06)
          }
        }
      } finally {
        stage.dispose()
      }
    },
    60000,
  )
})

it.skipIf(!existsSync(join(assets, 'havel-terrain/grunewald-v1.bin')))(
  'shows both left shelters and all signs between the remaining trunks',
  async () => {
    const ground = await groundFor(course, assets)
    const before = await plan(course, sections, ground, havelSites(course, ground).trees)
    const trees = await plan(course, sections, ground, [
      ...havelSites(course, ground).trees,
      ...stopExclusions,
    ])
    const key = (t: { x: number; z: number }) => t.x + '/' + t.z
    const kept = new Set(trees.map(key))
    const felled = before.filter((t) => !kept.has(key(t)))
    // One shrub in the right-hand shelter. Every trunk keeps its place.
    expect(felled.length).toBeLessThanOrEqual(3)
    expect(felled.filter((t) => t.species !== 'S')).toEqual([])
    const local = trees.filter((t) => near(t, 70))
    const stage = createStops(course, ground)
    stage.update(masts[0].x, masts[0].z, 0)
    const ray = new Raycaster()
    function open(eye: Vector3, target: Vector3) {
      const way = target.clone().sub(eye)
      const length = way.length()
      for (let d = 1; d < length - 0.3; d += 0.4) {
        const p = eye.clone().addScaledVector(way, d / length)
        if (ground(p.x, p.z) > p.y) return false
      }
      for (const t of local) {
        const dx = t.x - eye.x,
          dz = t.z - eye.z
        const k = (dx * way.x + dz * way.z) / (way.x ** 2 + way.z ** 2)
        const y = eye.y + k * way.y - t.y
        const r = t.species === 'S' ? t.height * 0.4 : t.diameter / 2
        if (k > 0 && k < 1 && y < t.height && Math.hypot(dx - k * way.x, dz - k * way.z) < r)
          return false
      }
      return true
    }
    try {
      for (const [s, sites] of [
        [8785, [shelters[0], masts[0]]],
        [8752, [shelters[1], masts[1]]],
        [9870, [shelters[2], masts[2]]],
        [9838, [masts[3]]],
      ] as const) {
        const { eye, target } = rideCamera(course, s, 'chase', true)
        const from = new Vector3(eye.x, eye.y, eye.z)
        const view = new Vector3(target.x, target.y, target.z).sub(from).normalize()
        for (const site of sites) {
          const sign = 'target' in site
          const y = ground(site.x, site.z)
          let clear = 0
          const c = Math.cos(site.ride),
            q = Math.sin(site.ride)
          for (const u of [-1, -0.5, 0, 0.5, 1])
            for (const h of sign ? [2.4, 2.75, 3.05] : [0.5, 1.4, 2.3]) {
              const w = sign ? 0.2 * u : 2 * u
              const p = sign
                ? new Vector3(site.x - q * w, y + h, site.z + c * w)
                : new Vector3(site.x + c * w, y + h, site.z + q * w)
              clear += Number(open(from, p))
            }
          expect(clear, site.place + ' ' + s).toBeGreaterThanOrEqual(12)
          // Within a horizontal field of view of 78° at 16:9.
          const at = new Vector3(site.x, y + 1.5, site.z).sub(from).normalize()
          expect(Math.acos(at.dot(view))).toBeLessThan((39 * Math.PI) / 180)
          ray.set(from, new Vector3(site.x, y + (sign ? 2.75 : 2.32), site.z).sub(from).normalize())
          expect(ray.intersectObject(stage.root).length).toBeGreaterThan(0)
        }
      }
    } finally {
      stage.dispose()
    }
  },
  60000,
)
