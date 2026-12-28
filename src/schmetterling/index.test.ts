import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Group, Mesh, type MeshLambertMaterial, Raycaster, ShaderLib, Vector3 } from 'three'
import { describe, expect, it, vi } from 'vitest'
import { passages } from '../../tools/clearance/passages'
import { groundFor } from '../../tools/encounters/ground'
import { avus } from '../eichkamp/avus'
import { streetLevel, track } from '../eichkamp/pavement'
import survey from '../eichkamp/streets.json'
import { circuits } from '../world/course'
import { offset, Path } from '../world/path'
import { havelSites } from '../world/havelSites'
import { rideCamera } from '../world/rideCamera'
import { createSchmetterling, treeExclusions } from './index'
import { reaches } from './leaves'

vi.mock('../grunewald/brushes', () => ({ brush: () => ({}) }))

const course = circuits.havel
const vorplatz = 'Schmetterlingsplatz · Vorplatz'
type Check = ReturnType<typeof passages>
const assets = process.env.STROM_ASSETS ?? join(homedir(), '.cache/strom-assets')
const clear = (path: Path, r: number, floor = -50, height = 65) =>
  passages(path, { left: r, right: r, floor, height })

// passages includes a 32 cm end allowance. Check the full vertical
// projection, so even the back of a bush counts toward a conflict.
function corridor(x: number, z: number, dx: number, dz: number, halfLength: number) {
  return new Path(
    [-1, 1].map((k) => ({
      x: x + k * dx * (halfLength - 0.32),
      z: z + k * dz * (halfLength - 0.32),
      y: 0,
    })),
    false,
  )
}

function surroundings(ground: (x: number, z: number) => number) {
  const { motorway } = avus(streetLevel(course, ground))
  const checks: Check[] = [
    clear(course, 4.4),
    ...survey.paths.slice(2).map((path) => {
      const road = new Path(
        track(path)
          .sections(3)
          .map(({ x, z }) => ({ x, z, y: motorway(x, z) })),
        false,
      )
      return clear(road, 5.25, -0.5, 4.4)
    }),
  ]
  for (const [type, , x, z, dx, dz] of survey.props as [
    string,
    string,
    number,
    number,
    number,
    number,
  ][]) {
    if (x < 430 || x > 800 || z < 0 || z > 410) continue
    if (type === 'bus') checks.push(clear(corridor(x, z, dx, dz, 6.18), 1.52))
    else if (type === 'shelter') checks.push(clear(corridor(x, z, dx, dz, 2.52), 0.94))
    else {
      const post = corridor(x, z, dx, dz, 0.61)
      const others = clear(post, 0.51)
      // Rough grass may grow up to the foot of a signpost, not across it.
      const above = clear(post, 0.51, ground(x, z) + 0.5)
      checks.push((root) => [
        ...others(root, (mesh) => mesh.name !== vorplatz),
        ...above(root, (mesh) => mesh.name === vorplatz),
      ])
    }
  }
  for (const { x, z, station } of havelSites(course, ground).lights) {
    if (station <= 316 || station > 21974) checks.push(clear(corridor(x, z, 1, 0, 0.5), 0.5))
  }
  // Standing groups 22063, 22104, 22115, 4 and 144. No dependence
  // on the separate pedestrian stage or on a machine-local track.
  for (const [s, r] of [
    [-67.37, 3.86],
    [-27, 9.6],
    [-16.7, 29],
    [1.7, 15.4],
    [-2.1, 14.4],
    [143.5, -4.9],
    [144.9, -4.9],
  ]) {
    const { x, z } = offset(course.at(s), r)
    checks.push(clear(corridor(x, z, 1, 0, 0.8), 0.8))
  }
  return checks
}

describe('Schmetterlingsplatz', () => {
  it('keeps the complete camera strip clear, bounds the draw cost across zero and releases the shared map once', () => {
    const stage = createSchmetterling(course, () => 17.5)
    const scene = new Group()
    scene.add(stage.root)
    const meshes = stage.root.children as Mesh[]
    expect(stage.pendants).toHaveLength(4)
    const place = meshes.find((m) => m.name === vorplatz)!
    const size = (m: Mesh) => m.geometry.index!.count / 3
    expect(size(place)).toBeLessThanOrEqual(7000)
    expect(meshes.reduce((n, m) => n + (m === place ? 0 : size(m)), 0)).toBeLessThanOrEqual(30000)
    expect(clear(course, 4.4)(stage.root)).toEqual([])
    let maximum = 0
    for (let s = -405; s < 625; s += 1) {
      const { x, z } = course.at(s)
      stage.update(x, z, 1)
      const visible = meshes.filter((m) => m.visible)
      const triangles = visible.reduce((n, m) => n + m.geometry.drawRange.count / 3, 0)
      maximum = Math.max(maximum, triangles)
      // One extra draw around the square, none anywhere else on the lap.
      expect(visible.length).toBeLessThanOrEqual(place.visible ? 7 : 6)
      if (s < -130 || s > 130) expect(place.visible).toBe(false)
      if (s >= -110 && s <= 40) expect(place.visible).toBe(true)
      if (s >= -149 && s <= 310) expect(triangles).toBeGreaterThan(0)
    }
    expect(maximum).toBeLessThanOrEqual(36000)
    for (const mesh of meshes) {
      const g = mesh.geometry
      expect(g.boundingSphere?.radius).toBeGreaterThan(10)
      expect(g.getAttribute('position').array.every(Number.isFinite)).toBe(true)
      expect(g.index!.array.every((i) => i < g.getAttribute('position').count)).toBe(true)
    }
    const material = meshes[0].material as MeshLambertMaterial
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' } as Parameters<
      typeof material.onBeforeCompile
    >[0]
    material.onBeforeCompile(shader, {} as Parameters<typeof material.onBeforeCompile>[1])
    expect(shader.uniforms.squareDusk.value).toBe(0)
    stage.setDusk?.(true)
    expect(shader.uniforms.squareDusk.value).toBe(1)
    stage.setDusk?.(false)
    expect(shader.uniforms.squareDusk.value).toBe(0)
    stage.update(0, 3500, 2)
    expect(stage.root.visible).toBe(false)
    const releaseMap = vi.spyOn((meshes[1].material as MeshLambertMaterial).map!, 'dispose')
    const release = vi.spyOn(meshes[0].geometry, 'dispose')
    const releasePlace = vi.spyOn(place.geometry, 'dispose')
    stage.dispose()
    stage.dispose()
    expect(release).toHaveBeenCalledOnce()
    expect(releasePlace).toHaveBeenCalledOnce()
    expect(releaseMap).toHaveBeenCalledOnce()
    expect(scene.children).toHaveLength(0)
  }, 30000)

  it('switches the draw range of the shoots only after every one of them has dissolved', () => {
    const stage = createSchmetterling(course, () => 17.5)
    const greens = (stage.root.children as Mesh[]).filter((m) => m.name.startsWith('Gehölzsaum'))
    expect(greens).toHaveLength(3)
    const ranges = greens.map(() => -1)
    const v = new Vector3()
    let switches = 0,
      margin = Infinity
    for (let s = -420; s < 640; s += 0.5) {
      const { x, z } = course.at(s, 3.8)
      stage.update(x, z, 1)
      for (const [i, { visible, geometry }] of greens.entries()) {
        const { position, reach } = geometry.attributes
        const count = visible ? geometry.drawRange.count : 0
        const before = ranges[i]
        ranges[i] = count
        if (before < 0 || before === count) continue
        switches++
        for (const view of ['chase', 'side', 'wide', 'cockpit'] as const) {
          const eye = new Vector3().copy(rideCamera(course, s, view).eye)
          for (let j = Math.min(before, count); j < Math.max(before, count); j++) {
            const k = geometry.index!.getX(j)
            margin = Math.min(margin, v.fromBufferAttribute(position, k).distanceTo(eye) - reach.getX(k))
          }
        }
      }
    }
    // Three levels per tile, once on the way in and once on the way out.
    expect(switches).toBe(18)
    expect(margin).toBeGreaterThan(0)
    for (const { geometry } of greens) {
      const { reach } = geometry.attributes
      for (let k = 0; k < reach.count; k += 4) {
        const limit = reach.getX(k)
        expect(reaches.some((r) => limit <= r && limit >= Math.floor(0.86 * r))).toBe(true)
        for (let j = 1; j < 4; j++) expect(reach.getX(k + j)).toBe(limit)
      }
    }
    const { vertexShader, fragmentShader } = ShaderLib.lambert
    const shader = { uniforms: {}, vertexShader, fragmentShader } as Parameters<
      MeshLambertMaterial['onBeforeCompile']
    >[0]
    const material = greens[0].material as MeshLambertMaterial
    material.onBeforeCompile(shader, {} as Parameters<typeof material.onBeforeCompile>[1])
    expect(shader.vertexShader).toContain('leafKeep = 1.')
    expect(shader.fragmentShader).toContain('>= leafKeep) discard')
    stage.dispose()
  }, 30000)

  for (const [name, path] of [
    ['base', ''],
    ['DGM1', assets],
  ]) {
    it.skipIf(!!path && !existsSync(join(path, 'havel-terrain/grunewald-v1.bin')))(
      'fits ' + name + ' and leaves the bus, lamps, pedestrians, motorway and station entrance clear',
      async () => {
        const ground = await groundFor(course, path)
        const stage = createSchmetterling(course, ground)
        try {
          expect(
            surroundings(ground).flatMap((test, i) => test(stage.root).map((hit) => ({ i, ...hit }))),
          ).toEqual([])
          const [x, z, dx, dz] = survey.portal
          const ray = new Raycaster(
            new Vector3(x, ground(x, z) + 1.62, z),
            new Vector3(dx, 0, dz),
            0,
            13,
          )
          expect(ray.intersectObject(stage.root)).toHaveLength(0)
          expect(treeExclusions.every((c) => course.project(c).separation > c.radius + 3.35)).toBe(true)
          for (const [s, r] of [
            [-9, -7.62],
            [85, -7.7],
            [190, -7.8],
            [272, -7.85],
          ]) {
            const p = course.at(s)
            const base = offset(p, r)
            const eye = offset(p, -4)
            const hit = new Raycaster(
              new Vector3(eye.x, ground(base.x, base.z) + 0.4, eye.z),
              new Vector3(p.dz, 0, -p.dx),
              0,
              5,
            )
            expect(
              hit.intersectObjects(
                stage.root.children.filter((n) => n.name.includes('Schmetterlingsplatz')),
              ).length,
            ).toBeGreaterThan(0)
          }
        } finally {
          stage.dispose()
        }
      },
      90000,
    )
  }
})
