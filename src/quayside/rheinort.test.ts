import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import * as THREE from 'three'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { inspection } from '../../tools/clearance/inspection'
import { landings, pier } from '../riverlife/landings'
import { fairway } from '../riverlife/navigation'
import { groundSampler } from '../terrain/field'
import { rhine } from '../terrain/grid'
import { heightPlanes } from '../terrain/heightPlanes'
import { circuits, type Circuit } from '../world/course'
import { relief } from '../world/fallback/relief'
import { createQuay } from '../world/quay'
import { rideCamera, type CameraView } from '../world/rideCamera'
import { deck, doubleStair } from './baeckertreppe'
import { berth } from './landungsbruecke'
import { siteOf, stations } from './profile'
import { level, plan, stair, tracks } from './rheinort'

beforeEach(() => {
  vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation((_url, done) => {
    const map = new THREE.Texture<HTMLImageElement>()
    done?.(map)
    return map
  })
  const context = new Proxy({}, { get: () => () => {} })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const batches = ['steiger', 'bastionFittings', 'treppengelaender']
const isNew = (mesh: THREE.Object3D) => batches.some((n) => mesh.name === 'Rheinwerft · ' + n)
const shared = ['Hochwassermauer', 'Mauerkronen']

/** Station and signed metres to the rider's right. */
function placed(course: Circuit, p: { x: number; z: number }) {
  const { distance } = course.project(p)
  const c = course.at(distance, 4.4)
  return { s: distance, right: (p.z - c.z) * c.dx - (p.x - c.x) * c.dz }
}

/** Every world triangle of the visible quay, one record per mesh. */
function soup(root: THREE.Object3D, include: (mesh: THREE.Mesh) => boolean) {
  root.updateMatrixWorld(true)
  const list: { name: string; points: Float32Array }[] = []
  const v = new THREE.Vector3(),
    m = new THREE.Matrix4()
  root.traverse((mesh) => {
    if (!(mesh instanceof THREE.Mesh) || !include(mesh)) return
    const { position } = mesh.geometry.attributes
    const index = mesh.geometry.index!
    const copies = mesh instanceof THREE.InstancedMesh ? mesh.count : 1
    const points = new Float32Array(index.count * copies * 3)
    for (let j = 0; j < copies; j++) {
      if (mesh instanceof THREE.InstancedMesh) {
        mesh.getMatrixAt(j, m)
        m.premultiply(mesh.matrixWorld)
      } else m.copy(mesh.matrixWorld)
      for (let i = 0; i < index.count; i++)
        v.fromBufferAttribute(position, index.getX(i))
          .applyMatrix4(m)
          .toArray(points, (j * index.count + i) * 3)
    }
    list.push({ name: mesh.name, points })
  })
  return list
}

const shown = (root: THREE.Object3D) => (mesh: THREE.Object3D) => {
  for (let o: THREE.Object3D | null = mesh; o; o = o.parent) {
    if (!o.visible) return false
    if (o === root) return true
  }
  return true
}

/** Share of the picture covered by the new work, behind everything else on
 * the quay. A coarse depth buffer on the CPU, no picture and no browser. */
function coverage(course: Circuit, quay: ReturnType<typeof createQuay>, s: number, view: CameraView) {
  const W = 192,
    H = 108
  const { eye, target, fov } = rideCamera(course, s, view)
  const lens = new THREE.PerspectiveCamera(fov, W / H, 0.12, 4250)
  lens.position.copy(eye)
  lens.lookAt(target.x, target.y, target.z)
  lens.updateMatrixWorld()
  const project = new THREE.Matrix4().multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse)
  const depth = new Float32Array(W * H).fill(Infinity)
  const kind = new Uint8Array(W * H)
  const here = course.at(s)
  quay.update(here.x, here.z)
  const e = project.elements
  for (const { name, points } of soup(quay.root, shown(quay.root))) {
    const pierPart = name.endsWith('steiger')
    for (let i = 0; i < points.length; i += 9) {
      const x = [0, 0, 0],
        y = [0, 0, 0],
        w = [0, 0, 0]
      for (let k = 0; k < 3; k++) {
        const a = points[i + k * 3],
          b = points[i + k * 3 + 1],
          c = points[i + k * 3 + 2]
        w[k] = e[3] * a + e[7] * b + e[11] * c + e[15]
        x[k] = ((e[0] * a + e[4] * b + e[8] * c + e[12]) / w[k] / 2 + 0.5) * W
        y[k] = (0.5 - (e[1] * a + e[5] * b + e[9] * c + e[13]) / w[k] / 2) * H
      }
      if (Math.min(...w) < 0.2) continue
      const area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
      if (Math.abs(area) < 1e-6) continue
      let mark = 0
      const x0 = Math.max(0, Math.ceil(Math.min(...x) - 0.5)),
        x1 = Math.min(W - 1, Math.floor(Math.max(...x) - 0.5))
      const y0 = Math.max(0, Math.ceil(Math.min(...y) - 0.5)),
        y1 = Math.min(H - 1, Math.floor(Math.max(...y) - 0.5))
      if (x0 > x1 || y0 > y1) continue
      if (pierPart) mark = 2
      else if (isNew({ name } as THREE.Object3D)) mark = 1
      else if (shared.includes(name)) {
        const p = placed(course, { x: points[i], z: points[i + 2] })
        if (p.right > -11.9 && ((p.s > 343 && p.s < 367.5) || (p.s > 508 && p.s < 529))) mark = 1
      }
      for (let py = y0; py <= y1; py++)
        for (let px = x0; px <= x1; px++) {
          const u = ((px + 0.5 - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (py + 0.5 - y[0])) / area
          const t = ((x[1] - x[0]) * (py + 0.5 - y[0]) - (px + 0.5 - x[0]) * (y[1] - y[0])) / area
          if (u < 0 || t < 0 || u + t > 1) continue
          const d = 1 / ((1 - u - t) / w[0] + u / w[1] + t / w[2])
          if (d < depth[py * W + px]) {
            depth[py * W + px] = d
            kind[py * W + px] = mark
          }
        }
    }
  }
  const share = (k: number) => kind.reduce((n, v) => n + Number(v === k), 0) / kind.length
  return { stone: share(1), pier: share(2) }
}

for (const course of [circuits.city, circuits.north])
  describe('Rheinort and Bäckerstraße · ' + course.id, () => {
    it('leaves lane, walkers and all four cameras clear', () => {
      const quay = createQuay(course)
      const { scan, body, camera } = inspection(course)
      // The masonry is one mesh. Scan it once, the batches at both sites.
      scan(quay.root, { include: (m) => shared.includes(m.name) })
      for (const s of [352, 519]) {
        const p = course.at(s)
        quay.update(p.x, p.z)
        scan(quay.root, { include: (m) => m.visible && isNew(m) })
      }
      expect(body).toEqual([])
      expect(camera).toEqual([])

      // Nothing on the city side comes closer than five metres to the route.
      let left = -Infinity,
        water = Infinity,
        gate = Infinity
      const edge = siteOf(stations(course).at, 'rheinort').survey
      for (const s of [352, 519]) {
        const p = course.at(s)
        quay.update(p.x, p.z)
        for (const { name, points } of soup(quay.root, (m) => m.visible && isNew(m)))
          for (let i = 0; i < points.length; i += 3) {
            const q = placed(course, { x: points[i], z: points[i + 2] })
            if (name.endsWith('steiger')) {
              water = Math.min(water, q.right)
              const kerb = edge.river(q.s, 0, 0)
              gate = Math.min(gate, q.right - placed(course, kerb).right)
            } else left = Math.max(left, q.right)
          }
      }
      expect(left).toBeLessThan(-5.05)
      // The stage stays outside the kerb, so it cannot touch the railing.
      expect(gate).toBeGreaterThan(-0.15)
      expect(water).toBeGreaterThan(7.2)
      quay.dispose()
    }, 60000)

    it('keeps the survey: stairs fit between both levels and meet the ground', () => {
      const { at } = stations(course)
      const { survey } = siteOf(at, 'rheinort')
      for (const { treads, rise, run } of [stair(survey), doubleStair(survey)]) {
        expect(rise).toBeGreaterThan(3)
        const heights = [rise, ...treads.map((t) => t.height), 0]
        for (let i = 1; i < heights.length; i++) {
          expect(heights[i - 1] - heights[i]).toBeGreaterThan(0.155)
          expect(heights[i - 1] - heights[i]).toBeLessThan(0.172)
        }
        expect(run).toBeLessThan(6.1)
      }
      const { origin, run } = stair(survey)
      expect(origin + run).toBeCloseTo(-6.7, 0)
      const { outline, front } = tracks(survey)
      expect(outline((plan.face + survey.wall(358)) / 2)).toBeCloseTo(362.3, 1)
      expect(placed(course, front(350, 0, 0)).right).toBeCloseTo(plan.face, 1)
      // The café of the Kasematten ends before the bastion.
      expect(at(85).p.distance).toBeLessThan(plan.north - 2)
    })
  })

describe('landing stage', () => {
  const course = circuits.city
  const { survey } = siteOf(stations(course).at, 'rheinort')

  it('stays clear of ships and of the three existing piers', () => {
    const { pontoon, dolphins } = berth
    const outer = [pontoon.from, 331, pontoon.to].map((s) => survey.river(s, pontoon.far + 0.3, 0))
    const river = course.geography as Parameters<typeof landings>[0]
    let ships = Infinity
    for (const upstream of [false, true]) {
      const lane = fairway(river, upstream)
      for (let s = 0; s < lane.length; s += 4) {
        const p = lane.pose(s, 110)
        for (const q of outer) ships = Math.min(ships, Math.hypot(p.x - q.x, p.z - q.z))
      }
    }
    // Half the beam of the 110 m freighters is below six metres.
    expect(ships - 6).toBeGreaterThan(15)

    const points = [...dolphins, berth.platform.to].map((s) => survey.river(s, 5, 0))
    for (const site of landings(river)) {
      const geometry = pier(site, 0)
      geometry.computeBoundingSphere()
      const { center, radius } = geometry.boundingSphere!
      const c = center.applyAxisAngle(new THREE.Vector3(0, 1, 0), site.yaw)
      for (const p of points)
        expect(Math.hypot(p.x - site.x - c.x, p.z - site.z - c.z)).toBeGreaterThan(radius + 20)
      geometry.dispose()
    }
  })

  const file = join(process.env.STROM_ASSETS ?? 'public', 'terrain', rhine.file)
  function above(ground: (x: number, z: number) => number) {
    for (let s = berth.pontoon.from; s <= berth.pontoon.to; s += 1)
      for (const out of [berth.pontoon.near, 5, berth.pontoon.far]) {
        const p = survey.river(s, out, 0)
        expect(ground(p.x, p.z)).toBeLessThan(-0.35)
      }
    const { treads, origin } = stair(survey)
    for (const { from, to, height } of treads) {
      const p = survey.frame(364.5, origin + (from + to) / 2, height)
      expect(ground(p.x, p.z)).toBeLessThan(p.y)
    }
    const pair = doubleStair(survey)
    for (const arm of pair.arms)
      for (const { from, to, height } of pair.treads)
        for (const right of [-11.9, -10, deck.face]) {
          const p = arm((from + to) / 2, right, height)
          expect(ground(p.x, p.z)).toBeLessThan(p.y)
        }
    for (let s = 344; s < 358; s += 2) {
      const p = survey.frame(s, -11.8, level.deck)
      expect(ground(p.x, p.z)).toBeLessThan(p.y)
    }
  }
  it('floats and stands free of the fallback terrain', () => above(relief(course).ground))
  it.skipIf(!existsSync(file))('floats and stands free of DGM1', () => {
    const bytes = gunzipSync(readFileSync(file))
    const field = heightPlanes(rhine.vertices, () => rhine.stride)
    field.write(bytes.subarray(4, 4 + rhine.vertices * 2))
    above(groundSampler(field.heights, rhine))
  })
})

describe('cost and effect', () => {
  it('adds no more than three batches and fades them out', () => {
    const quay = createQuay(circuits.city)
    const list = quay.root.children.filter(isNew) as THREE.InstancedMesh[]
    // Three models, two details each.
    expect(list).toHaveLength(6)
    const at = (s: number) => {
      const p = circuits.city.at(s)
      quay.update(p.x, p.z)
      const on = list.filter((m) => m.visible)
      return {
        calls: on.length + on.filter((m) => m.castShadow).length,
        triangles: on.reduce((n, m) => n + (m.geometry.index!.count / 3) * (m.castShadow ? 2 : 1), 0),
      }
    }
    let calls = 0,
      triangles = 0
    for (let s = -400; s < 1000; s += 10) {
      const now = at(s)
      calls = Math.max(calls, now.calls)
      triangles = Math.max(triangles, now.triangles)
    }
    expect(calls).toBeLessThanOrEqual(5)
    expect(triangles).toBeLessThan(45000)
    expect(at(880).calls).toBe(0)
    for (const mesh of list) {
      const { position, normal } = mesh.geometry.attributes
      expect(position.array.every(Number.isFinite)).toBe(true)
      expect(normal.array.every(Number.isFinite)).toBe(true)
    }
    console.info('Kosten', {
      calls,
      triangles,
      parts: list.map((m) => m.name + ' ' + m.geometry.index!.count / 3),
    })
    quay.dispose()
  })

  it('is clearly in the picture from the saddle', () => {
    const quay = createQuay(circuits.city)
    const table: Record<string, string> = {}
    const best = { stone: 0, stairs: 0, pier: 0 }
    for (const view of ['chase', 'cockpit', 'wide'] as const)
      for (const s of [300, 320, 332, 342, 480, 498, 508]) {
        const { stone, pier } = coverage(circuits.city, quay, s, view)
        table[view + ' ' + s] = (stone * 100).toFixed(2) + ' % / ' + (pier * 100).toFixed(2) + ' %'
        if (s < 400) best.stone = Math.max(best.stone, stone)
        else best.stairs = Math.max(best.stairs, stone)
        best.pier = Math.max(best.pier, pier)
      }
    console.info('Bildanteil Mauerwerk / Steiger', table)
    expect(best.stone).toBeGreaterThan(0.03)
    expect(best.stairs).toBeGreaterThan(0.02)
    expect(best.pier).toBeGreaterThan(0.004)
    quay.dispose()
  }, 60000)
})
