import { describe, expect, it } from 'vitest'
import { Group, Mesh, Vector3 } from 'three'
import { profiles } from '../../src/deichweg/profile'
import * as geography from '../../src/long-course'
import { Path } from '../../src/world/path'
import { lanes, seats } from '../../src/landwege/sites'
import { centre, rows, Tracks, type Clearing } from '../../src/landwege/tracks'
import { review } from './audit'

const path = new Path(geography.route)
// Deliberately non-planar. The optional CLI uses the actual NRW/fernrelief assets.
const ground = (x: number, z: number) => 6 + 0.41 * Math.sin(x * 0.074) + 0.23 * Math.cos(z * 0.13)

describe('Landwege on the northern loop', () => {
  it('joins both DikeRoad outside edges, follows the terrain and sinks every tail', () => {
    const loop = profiles(geography)[1]
    expect(lanes.length).toBeGreaterThan(50)
    expect(seats.length).toBeGreaterThan(20)
    let largestError = 0,
      highestTail = -Infinity
    for (const lane of lanes) {
      const strip = rows(path, ground, lane)
      const mouth = strip[0]
      const side = lane[1] > 0 ? 2 : 0
      for (const point of mouth.section) {
        const s = lane[0] + point.u * mouth.scale
        const i = loop.findIndex((row) => row.s >= s)
        const a = loop[i - 1],
          b = loop[i]
        const edge = new Vector3().copy(a.points[side]).lerp(b.points[side], (s - a.s) / (b.s - a.s))
        largestError = Math.max(largestError, edge.distanceTo(point))
      }
      for (const v of strip.at(-1)!.section) highestTail = Math.max(highestTail, v.y - ground(v.x, v.z))
      const q = centre(strip[Math.floor(strip.length * 0.5)])
      expect(q.y - ground(q.x, q.z)).toBeCloseTo(0.052, 4)
    }
    expect(largestError).toBeLessThan(0.0011)
    expect(highestTail).toBeLessThan(-0.025)
  })
  it('has no inverted strip triangles, including flares and split corner vertices', () => {
    const tracks = new Tracks()
    for (const lane of lanes) tracks.append(path, ground, lane, [])
    const mesh = tracks.build()
    const position = mesh.getAttribute('position'),
      index = mesh.index!
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3()
    let minArea = Infinity
    for (let i = 0; i < index.count; i += 3) {
      a.fromBufferAttribute(position, index.getX(i))
      b.fromBufferAttribute(position, index.getX(i + 1)).sub(a)
      c.fromBufferAttribute(position, index.getX(i + 2)).sub(a)
      minArea = Math.min(minArea, b.cross(c).y)
    }
    expect(minArea).toBeGreaterThan(0)
    mesh.dispose()
  })
  it('allows room for the full wind displacement at both edges of an oblique entrance', () => {
    let smallest = Infinity
    for (const lane of lanes) {
      const cuts: Clearing[] = []
      const track = new Tracks()
      track.append(path, ground, lane, cuts)
      const p = path.at(lane[0])
      for (const { section, fade } of rows(path, ground, lane)) {
        if (fade > 0.8) continue
        for (const { x, z } of section.slice(1, -1)) {
          // The meadow stage plants within 12 m and adds 3 m to each exclusion.
          if (Math.abs((z - p.z) * p.dx - (x - p.x) * p.dz) > 14) continue
          const clearance = Math.max(...cuts.map((q) => q.radius + 3 - Math.hypot(q.x - x, q.z - z)))
          smallest = Math.min(smallest, clearance)
        }
      }
    }
    expect(smallest).toBeGreaterThanOrEqual(0.45)
  })
  it('keeps the riding corridor and all branches clear at every LOD, culls and releases resources', () => {
    const { details, report } = review(ground)
    const { road, asphalt, branches, metrics } = report
    expect(road).toEqual([])
    expect(asphalt).toEqual([])
    expect(branches).toEqual([])
    expect(metrics.calls).toBeLessThanOrEqual(10)
    expect(metrics.shadowCalls).toBeLessThanOrEqual(4)
    expect(metrics.shadowPeak).toBeLessThan(16000)
    expect(metrics.peak).toBeLessThan(22000)
    expect(metrics.bytes).toBeLessThan(11 * 1024 * 1024)
    const all = details.root.children as Mesh[]
    expect(all.every((m) => m.receiveShadow)).toBe(true)
    const scene = new Group()
    scene.add(details.root)
    const geometries = new Set(all.map((m) => m.geometry))
    const materials = new Set(all.flatMap((m) => m.material))
    let released = 0
    for (const resource of [...geometries, ...materials]) {
      resource.addEventListener('dispose', () => released++)
    }
    function visit(s: number) {
      const p = path.at(s)
      details.update(p.x, p.z, 1)
      const visible = all.filter((m) => m.visible)
      expect(details.root.visible).toBe(visible.length > 0)
      return visible
    }
    expect(visit(7939).some((m) => m.castShadow)).toBe(true)
    for (const s of [1800, 16790, 24526, 25607, 27807]) expect(visit(s)).toHaveLength(0)
    expect(visit(19970).length).toBeGreaterThan(0)
    expect(visit(7939).length).toBeGreaterThan(0)
    details.dispose()
    details.dispose()
    expect(released).toBe(geometries.size + materials.size)
    expect(scene.children).toHaveLength(0)
    expect(details.root.children).toHaveLength(0)
  })
})
