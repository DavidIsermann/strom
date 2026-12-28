import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  DoubleSide,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
  type Material,
} from 'three'
import { describe, expect, it, vi } from 'vitest'
import { passages } from '../../tools/clearance/passages'
import type { Circuit } from '../world/course'
import { offset, Path, type XYZ } from '../world/path'
import { createEichkamp, treeExclusions } from './index'
import { auerbach } from './avus'
import { Model } from './model'
import { data as paving, streetLevel, track } from './pavement'
import survey from './streets.json'

describe('Eichkamp', () => {
  it('joins both granite shoulders 40 mm below the top, then follows ground', () => {
    const road = new Path(
      [
        { x: 1, y: 5, z: 2 },
        { x: 13, y: 5.6, z: 2 },
        { x: 25, y: 6.2, z: 2 },
      ],
      false,
    )
    const level = streetLevel(road, () => 5.8)
    for (const direction of [-1, 1]) {
      const p = road.at(9.7)
      const edge = offset(p, direction < 0 ? -3.83 : 2.33)
      expect(p.y + 0.035 - level(edge.x, edge.z)).toBeCloseTo(0.04, 6)
      const outer = offset(p, direction * 15)
      expect(level(outer.x, outer.z)).toBeCloseTo(5.935, 5)
    }
  })
  it('keeps named junctions, the bus loop and every parking bay in the tree mask', () => {
    const labels = survey.props.map((item) => item[1])
    expect(labels).toContain('Schmetterlingsplatz|Eichkampstraße')
    expect(labels).toContain('Ragniter Allee|Heerstraße')
    expect(labels).toContain('S Grunewald')
    expect(survey.spaces.length).toBeGreaterThan(85)
    for (const [, , x, z] of survey.spaces)
      expect(treeExclusions.some((c) => c.x === x && c.z === z && c.radius > 2.6)).toBe(true)
    expect(treeExclusions.every((c) => [c.x, c.z, c.radius].every(Number.isFinite))).toBe(true)
  })
  it('has complete, indexed triangulations including the islands', () => {
    for (const parcels of [paving.asphalt, paving.mosaic, paving.sidewalk, paving.motorway]) {
      for (const [rings, indices] of parcels) {
        const count = rings.reduce((n, r) => n + r.length / 2, 0)
        expect(indices.length).toBe(3 * (count + 2 * (rings.length - 1) - 2))
        expect(indices.every((i) => i >= 0 && i < count)).toBe(true)
      }
    }
  })
  it('keeps the view through Auerbachstraße open on surveyed terrain and hides fallback infill', () => {
    const [x, z, dx, dz, depth] = survey.auerbach
    const gaze = new Raycaster(
      new Vector3(x - 8 * dx, 1.56, z - 8 * dz),
      new Vector3(dx, 0, dz).normalize(),
      0,
      depth + 8,
    )
    for (const filled of [false, true]) {
      const body = new Model()
      auerbach(body, (u, v) => (filled && (u - x) * dx + (v - z) * dz > -3 ? 2.5 : 0))
      const portal = new Mesh(body.geometry(), new MeshBasicMaterial({ side: DoubleSide }))
      const hits = gaze.intersectObject(portal)
      if (filled) expect(hits[0].distance).toBeGreaterThan(4)
      else expect(hits).toHaveLength(0)
      portal.geometry.dispose()
      portal.material.dispose()
    }
  })
  it('replays the traffic from world time and disposes shared geometry once', () => {
    const road = track(survey.paths[0]) as Circuit
    const stage = createEichkamp(road, () => 0)
    const scene = new Group()
    scene.add(stage.root)
    const vehicles = stage.root.children.filter(
      (m): m is InstancedMesh => m instanceof InstancedMesh && m.name.includes('Verkehr'),
    )
    const sample = (time: number) => {
      const p = road.at(530)
      stage.update(p.x, p.z, time)
      return vehicles.flatMap((m) => Array.from(m.instanceMatrix.array.subarray(0, 16 * m.count)))
    }
    const first = sample(13)
    expect(first.length).toBeGreaterThan(0)
    expect(sample(49)).not.toEqual(first)
    stage.setDusk?.(true)
    expect(sample(13)).toEqual(first)
    stage.update(9000, 9000, 15)
    expect(stage.root.visible).toBe(false)
    const model = vehicles[0].geometry
    const release = vi.spyOn(model, 'dispose')
    const sign = stage.root.children.find((m) => m.name.endsWith('Leuchtkästen')) as Mesh
    const releaseSign = vi.spyOn(sign.material as Material, 'dispose')
    stage.dispose()
    stage.dispose()
    expect(release).toHaveBeenCalledTimes(1)
    expect(releaseSign).toHaveBeenCalledTimes(1)
    expect(stage.root.children).toHaveLength(0)
    expect(scene.children).toHaveLength(0)
  }, 15000)
})

// In the shared survey cache the route comes from the actual TS export.
// The workspace can also be checked without any Berlin assets.
const courseFile = join(
  process.env.STROM_BERLIN_CACHE ?? join(homedir(), '.cache/strom-review/berlin-data'),
  'course.json',
)
it.skipIf(!existsSync(courseFile))(
  'clears the camera corridor and deck approaches on the surveyed loop',
  () => {
    const data = JSON.parse(readFileSync(courseFile, 'utf8')) as {
      route: XYZ[]
      spans: { from: number; to: number }[]
    }
    const course = Object.assign(new Path(data.route), { geography: data }) as Circuit
    const stage = createEichkamp(course, () => 23)
    try {
      expect(passages(course, { left: 3.15, right: 1.62, floor: 0.001, height: 4 })(stage.root)).toEqual(
        [],
      )
      const clear = passages(course, { left: 3.55, right: 3.55, floor: -50, height: 65 })
      expect(clear(stage.root, (m) => !m.name.includes('Straßenraum'))).toEqual([])
      const vehicles = new Group()
      vehicles.children = stage.root.children.filter((m) => m instanceof InstancedMesh)
      for (let d = 16140; d < course.length + 380; d += 96) {
        const p = course.at(d)
        stage.update(p.x, p.z, d / 8)
        expect(clear(vehicles)).toEqual([])
        expect(stage.root.children.filter((m) => m.visible).length).toBeLessThan(32)
      }
      for (const { x, z } of treeExclusions) {
        const m = course.project({ x, z }).distance
        expect(data.spans.every((s) => m < s.from - 15 || m > s.to + 15)).toBe(true)
      }
    } finally {
      stage.dispose()
    }
  },
  20000,
)
