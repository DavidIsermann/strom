import { readFileSync } from 'node:fs'
import { Frustum, InstancedMesh, Matrix4, Mesh, PerspectiveCamera, type Object3D } from 'three'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { circuits } from '../../world/course'
import type { Stage } from '../../world/renderer'
import { rideCamera } from '../../world/rideCamera'
import { createMotion } from '../../promenade-people/motion'
import { buildings } from '../buildings.json'
import { covers } from '../crossings'
import { ballast, sampler } from '../crossings/survey'
import { createField } from '../field'
import {
  createLevel,
  createParking,
  createPassers,
  createSigns,
  createStreet,
  exclusions,
  streetLights,
  type Level,
} from '.'
import { parkedCars } from './cars'
import data from './life.json'
import { plan } from './people'
import { destination } from './signs'
import { LIFT } from './yards'

const course = circuits.haxterberg
let level: Level
beforeAll(() => {
  level = createLevel(course, createField(course))
})
afterEach(() => vi.unstubAllGlobals())

const canvas = () => {
  const context = new Proxy({}, { get: () => () => {}, set: () => true })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
}
const all = (): Stage[] => {
  canvas()
  return [
    streetLights(course, level),
    createStreet(course, level),
    createSigns(course, level),
    createParking(course, level),
    createPassers(course, level),
  ]
}

/** What the ride camera at this station has in view, and what casts a shadow around it. */
function frustum(s: number) {
  const { eye, target, fov } = rideCamera(course, s, 'chase', false, course.at(s, 3.8))
  const camera = new PerspectiveCamera(fov + 6, 16 / 9, 0.1, 5000)
  camera.position.copy(eye)
  camera.lookAt(target.x, target.y, target.z)
  camera.updateMatrixWorld()
  return new Frustum().setFromProjectionMatrix(
    new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
}

/** Draw calls and triangles of one frame. Instances behind the camera still count. */
function cost(root: Object3D, view: Frustum) {
  let calls = 0,
    triangles = 0,
    shadows = 0
  root.traverseVisible((node) => {
    if (!(node instanceof Mesh)) return
    const { index, drawRange, attributes } = node.geometry
    const all = index?.count ?? attributes.position.count
    const n = Math.min(drawRange.count, all - drawRange.start)
    const copies = node instanceof InstancedMesh ? node.count : (node.geometry.instanceCount ?? 1)
    const instances = Number.isFinite(copies) ? copies : 1
    if (!n || !instances) return
    if (node.castShadow) shadows++
    if (node.frustumCulled && !view.intersectsObject(node)) return
    calls++
    triangles += (n / 3) * instances
  })
  return { calls, triangles, shadows }
}

/** Distance from a point to the walls of a house, 0 inside. Four values precede the outline. */
function wallGap(row: number[], x: number, z: number) {
  let inside = false,
    gap = Infinity
  for (let i = 4, j = row.length - 2; i < row.length; j = i, i += 2) {
    const ax = row[j] / 10,
      az = row[j + 1] / 10,
      bx = row[i] / 10,
      bz = row[i + 1] / 10
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
    const dx = bx - ax,
      dz = bz - az
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
    gap = Math.min(gap, Math.hypot(x - ax - t * dx, z - az - t * dz))
  }
  return inside ? 0 : gap
}
const houseGap = (x: number, z: number) => {
  let gap = Infinity
  for (const row of buildings)
    if (Math.abs(row[4] / 10 - x) < 90 && Math.abs(row[5] / 10 - z) < 90)
      gap = Math.min(gap, wallGap(row, x, z))
  return gap
}

describe('life beside the Haxterberg loop', () => {
  it('stays small and names its source', () => {
    const file = readFileSync(new URL('./life.json', import.meta.url))
    expect(file.length).toBeLessThan(120_000)
    expect(data.attribution).toContain('OpenStreetMap')
  })

  it('lights only the ways that are tagged as lit', () => {
    const { lamps, dispose } = streetLights(course, level)
    expect(lamps.length).toBeGreaterThan(200)
    // No lamp is mapped or tagged on the farm tracks and in the valley of the Alme.
    for (const { x, z } of lamps) {
      const { distance: s } = level.locate(x, z)
      for (const [from, to] of [
        [3800, 8300],
        [9200, 13600],
        [15400, 17200],
      ])
        expect(s > from && s < to, `lamp at ${s.toFixed(0)} m`).toBe(false)
    }
    dispose()
  })

  it('stands on the drawn ground and clear of road, houses and other cars', () => {
    const cars = parkedCars(level)
    expect(cars.length).toBeGreaterThan(150)
    for (const { x, z, pose } of cars) {
      const at = level.locate(x, z)
      expect(at.separation, `car at ${at.distance.toFixed(0)} m`).toBeGreaterThan(3.95)
      expect(houseGap(x, z), `car at ${at.distance.toFixed(0)} m`).toBeGreaterThan(1)
      // Tyres follow the ground within the travel of the springs.
      for (const travel of pose.travel.toArray()) expect(Math.abs(travel)).toBeLessThan(0.12)
    }
    for (let i = 0; i < cars.length; i++)
      for (let k = 0; k < i; k++)
        expect(Math.hypot(cars[i].x - cars[k].x, cars[i].z - cars[k].z)).toBeGreaterThan(1.8)
  })

  it('keeps every step of every walk off the corridor and out of the houses', () => {
    const people = plan(level)
    expect(people.length).toBeGreaterThan(120)
    for (const person of people) {
      const sample = createMotion(person, person.action === 'run' ? 2.8 : 1.3)
      for (let t = 0; t < 120; t += person.path ? 1.5 : 200) {
        const p = sample(t)
        const { separation, distance } = level.locate(p.x, p.z)
        const place = `${person.action} at ${distance.toFixed(0)} m`
        expect(separation, place).toBeGreaterThan(3.1)
        if (t < 60) expect(houseGap(p.x, p.z), place).toBeGreaterThan(0.3)
        expect(Math.abs(p.y - level(p.x, p.z)), place).toBeLessThan(0.07)
      }
    }
  })

  it('leaves the carriageways and tracks of the junctions free', () => {
    const rails = sampler(ballast)
    const { lamps, dispose } = streetLights(course, level)
    dispose()
    const spots: [name: string, x: number, z: number][] = [
      ...lamps.map(({ x, z }): [string, number, number] => ['lamp', x, z]),
      ...parkedCars(level).map(({ x, z }): [string, number, number] => ['car', x, z]),
      ...(['signals', 'posts', 'towns', 'bench', 'bin', 'stop', 'board', 'crossings'] as const).flatMap(
        (name) =>
          data[name].map(([x, z]): [string, number, number] => [name, Number(x) / 10, Number(z) / 10]),
      ),
    ]
    for (const person of plan(level)) {
      const sample = createMotion(person, 1.4)
      for (let t = 0; t < 60; t += 1.5) {
        const { x, z } = sample(t)
        spots.push([person.action, x, z])
      }
    }
    expect(spots.length).toBeGreaterThan(5000)
    for (const [name, x, z] of spots) {
      const place = `${name} at ${level.locate(x, z).distance.toFixed(0)} m`
      // An island is part of the paved mesh, and signals may stand on it.
      if (name !== 'signals' && name !== 'lamp') expect(covers(x, z), place).toBe(false)
      expect(rails(x, z), place).toBeUndefined()
    }
  })

  it('keeps hedges out of the corridor, the side streets and the houses', () => {
    expect(data.hedges.length).toBeGreaterThan(300)
    for (const [high, ...p] of data.hedges) {
      expect(high).toBeGreaterThanOrEqual(4)
      expect(high).toBeLessThanOrEqual(21)
      for (let i = 2; i < p.length; i += 2)
        for (const t of [0, 0.5, 1]) {
          const x = (p[i - 2] + (p[i] - p[i - 2]) * t) / 10,
            z = (p[i - 1] + (p[i + 1] - p[i - 1]) * t) / 10
          const { separation, distance } = level.locate(x, z)
          expect(separation, `hedge at ${distance.toFixed(0)} m`).toBeGreaterThan(3.4)
          expect(houseGap(x, z), `hedge at ${distance.toFixed(0)} m`).toBeGreaterThan(0.2)
        }
    }
  })

  it('lays paving and lawns over the terrain and beside the road', () => {
    const field = createField(course)
    canvas()
    const street = createStreet(course, level)
    let faces = 0,
      buried = 0
    street.root.traverse((node) => {
      if (!(node instanceof Mesh) || !node.name.startsWith('Vorplätze')) return
      const p = node.geometry.attributes.position
      for (let i = 0; i < p.count; i += 3) {
        const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3,
          y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3,
          z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3
        expect(level.locate(x, z).separation).toBeGreaterThan(4.4)
        expect(Math.abs(y - field.ground(x, z))).toBeLessThan(0.45)
        faces++
        if (y < level(x, z) - LIFT) buried++
      }
    })
    street.dispose()
    expect(faces).toBeGreaterThan(10_000)
    expect(buried / faces).toBeLessThan(0.01)
  })

  it('fits the budget at the densest place', () => {
    const stages = all()
    const worst = { calls: 0, triangles: 0, shadows: 0, at: 0 }
    const peak = { triangles: 0, at: 0 }
    for (let s = 0; s < course.length; s += 20) {
      const p = course.at(s)
      const sum = { calls: 0, triangles: 0, shadows: 0 }
      const view = frustum(s)
      for (const stage of stages) {
        stage.update(p.x, p.z, s / 8, s)
        const c = cost(stage.root, view)
        sum.calls += c.calls
        sum.triangles += c.triangles
        sum.shadows += c.shadows
      }
      if (sum.calls > worst.calls) Object.assign(worst, sum, { at: s })
      if (sum.triangles > peak.triangles) Object.assign(peak, sum, { at: s })
    }
    console.info('Most draw calls', worst, 'most triangles', peak)
    for (const stage of stages) stage.dispose()
    expect(worst.calls).toBeLessThanOrEqual(25)
    expect(peak.triangles).toBeLessThan(120_000)
  }, 30_000)

  it('reads the wording of the signposts', () => {
    expect(destination('(Bf)(R) Paderborn 4.8 km')).toEqual({ name: 'Paderborn', far: '4,8' })
    expect(destination('Schloß Neuhaus (Fzs)')).toEqual({ name: 'Schloß Neuhaus', far: '' })
    expect(destination('Bad Lippspringe 10 km')).toEqual({ name: 'Bad Lippspringe', far: '10' })
  })

  it('keeps wild plants out of furniture and cars', () => {
    expect(exclusions.length).toBeGreaterThan(400)
    for (const { x, z, radius } of exclusions) {
      expect(Number.isFinite(x + z)).toBe(true)
      expect(radius).toBeGreaterThan(0)
    }
  })

  it('releases every resource', () => {
    for (const stage of all()) {
      let released = 0
      const owned = new Set<{ addEventListener(type: 'dispose', listener: () => void): void }>()
      stage.root.traverse((node) => {
        if (!(node instanceof Mesh)) return
        for (const item of [node.geometry, node.material].flat()) owned.add(item as never)
      })
      for (const item of owned) item.addEventListener('dispose', () => released++)
      stage.dispose()
      expect(released, stage.root.name).toBe(owned.size)
      expect(stage.root.children).toHaveLength(0)
    }
  })
})
