import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Box3, Mesh, Triangle, Vector3, type Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { inspection } from '../../tools/clearance/inspection'
import { columns, decodeStrip, groundSampler, rows, strips } from '../fernrelief/field'
import { createPort } from '../krefeld'
import * as geography from '../long-course'
import { createNorthBridges } from '../nordbruecken'
import { circuits } from '../world/course'
import { offset } from '../world/path'
import { photoRoom } from '../world/photoCamera'
import { rideCamera } from '../world/rideCamera'
import { boundary, bridgehead, head } from './bridgehead'
import { Harbour, type Ground } from './geometry'
import { finish } from './surfaces'
import { createHarbourEdge } from './index'

const course = circuits.long
// Level with the lane on the approach, dropping into the harbour past the abutment.
const bank: Ground = (x, z) => {
  const { distance: s, separation } = course.project({ x, z })
  const y = course.at(s).y - 0.12
  return s < 16764 ? y - Math.max(0, separation - 9) * 0.03 : y - (s - 16764) * 0.6
}

function build(ground: Ground) {
  const site = new Harbour(course, ground)
  bridgehead(site)
  const material = finish()
  const tiles = Array.from(site.cells, ([station, b]) => ({
    station,
    ...b.finish(material, 'Brückenkopf · ' + station),
  }))
  return { site, tiles, meshes: tiles.map((t) => t.mesh) }
}

function triangles(root: Object3D | Mesh[], limit = 110) {
  const result: Triangle[] = []
  const visit = (node: Object3D) => {
    if (!(node instanceof Mesh)) return
    const p = node.geometry.attributes.position,
      index = node.geometry.index!
    for (let i = 0; i < index.count; i += 3) {
      const t = new Triangle().setFromAttributeAndIndices(
        p,
        index.getX(i),
        index.getX(i + 1),
        index.getX(i + 2),
      )
      for (const v of [t.a, t.b, t.c]) v.applyMatrix4(node.matrixWorld)
      if (Math.hypot(t.a.x + 7405, t.a.z + 12745) < limit) result.push(t)
    }
  }
  if (Array.isArray(root)) root.forEach(visit)
  else {
    root.updateMatrixWorld(true)
    root.traverse(visit)
  }
  return result
}

/** Heights of upward faces above or below one plan position. */
function sampler(list: Triangle[]) {
  const n = new Vector3()
  const flat = list.filter((t) => t.getNormal(n).y > 0.5)
  return (x: number, z: number) => {
    const found: number[] = []
    for (const { a, b, c } of flat) {
      const d = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z)
      const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / d,
        v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / d
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6)
        found.push(u * a.y + v * b.y + (1 - u - v) * c.y)
    }
    return found
  }
}

const near = (from: number, to: number, step: number) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)
const fence = (s: number) => {
  const i = boundary.findIndex(([a]) => a >= s)
  const [a, r] = boundary[i - 1],
    [b, q] = boundary[i]
  return r + ((q - r) * (s - a)) / (b - a)
}

/** Paved on both sides of the lane, without gaps, buried spots or steps at the edge. */
function paved(list: Triangle[], ground: Ground) {
  const heights = sampler(list)
  const holes: string[] = [],
    buried: string[] = []
  for (const s of near(16671, 16763, 2.3)) {
    const p = course.at(s)
    const right = s < 16746 ? [2.5, 4, 6, 8.5] : s < 16760 ? [2.5, 3.6, 4.8] : [2.4, 3]
    const left = [-2.5, -3.4, -4.6, -6.1, ...(s > 16725 ? [-8.4] : [])]
    for (const r of [...left, ...right].filter((r) => r > fence(s) + 0.3)) {
      const { x, z } = offset(p, r)
      const top = Math.max(...heights(x, z).filter((y) => y < p.y + 0.35))
      const label = s.toFixed(0) + '/' + r
      if (!(top > p.y - 0.3)) holes.push(label)
      else if (top < ground(x, z) + 0.008) buried.push(label)
      if (Math.abs(r) === 2.5 && s < 16761) expect(Math.abs(top - p.y), label).toBeLessThan(0.09)
    }
  }
  expect(holes).toEqual([])
  expect(buried).toEqual([])
}

describe('Östlicher Kopf der Drehbrücke', () => {
  it('paves both sides of the lane up to the fence, kerbs and railing', () => {
    const { meshes } = build(bank)
    paved(triangles(meshes), bank)
  })

  it('reuses the harbour tiles and stays within a small budget', () => {
    const flat = () => 9.3
    const { tiles, site } = build(flat)
    const edge = createHarbourEdge(course, flat)
    const names = new Set(edge.root.children.map((m) => m.name))
    for (const { station } of tiles) expect(names.has('Hafengleis · ' + station)).toBe(true)
    expect(tiles.map((t) => t.station).sort()).toEqual([16560, 16704])
    const count = tiles.reduce((n, { mesh }) => n + mesh.geometry.index!.count / 3, 0)
    expect(count).toBeGreaterThan(3500)
    expect(count).toBeLessThan(8500)
    // Thin infill and grass are the bulk and vanish first.
    const main = tiles.find((t) => t.station === 16704)!
    const at = (d: number) => {
      const { max } = main.mesh.geometry.boundingBox!
      main.update(max.x + d, main.mesh.geometry.boundingBox!.max.z)
      return main.mesh.visible ? main.mesh.geometry.drawRange.count / 3 : 0
    }
    expect(at(120)).toBeLessThan(0.65 * at(20))
    expect(at(250)).toBeLessThan(0.7 * at(120))
    expect(at(360)).toBe(0)
    expect(site.lamps).toHaveLength(2)
    for (const lamp of site.lamps) {
      const ride = course.at(course.project(lamp).distance).y
      expect(lamp.y - ride).toBeGreaterThan(5.6)
      expect(lamp.y - ride).toBeLessThan(6.6)
    }
    edge.dispose()
    for (const { mesh } of tiles) mesh.geometry.dispose()
  })

  it('shows the green lens to the rider on both signals', () => {
    const lenses = triangles(build(bank).meshes).filter(({ a, b, c }) => {
      const { distance } = course.project(a)
      const y = course.at(distance).y
      const flat = new Triangle(a, b, c).getNormal(new Vector3())
      const p = course.at(distance)
      // Small upright faces at lens height, looking back along the course.
      return (
        distance > 16753 &&
        distance < 16758 &&
        a.y > y + 2.2 &&
        Math.max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) < 0.205 &&
        flat.x * p.dx + flat.z * p.dz < -0.98
      )
    })
    expect(lenses.length).toBeGreaterThanOrEqual(2 * 3 * 8)
  })

  it('has no broken triangles or normals', () => {
    const { meshes } = build(bank)
    for (const { geometry } of meshes) {
      const { position, normal } = geometry.attributes
      expect(Array.from(position.array).every(Number.isFinite)).toBe(true)
      const broken: string[] = []
      for (let i = 0; i < normal.count; i++)
        if (Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) > 1e-3) {
          const { distance } = course.project({ x: position.getX(i), z: position.getZ(i) })
          broken.push(i + ' @ ' + distance.toFixed(1))
        }
      expect(broken).toEqual([])
    }
  })
})

const assets = process.env.STROM_ASSETS
describe.runIf(!!assets)('Drehbrückenkopf auf dem DGM1', () => {
  const load = () => {
    const field = Array.from({ length: strips }, (_, i) =>
      decodeStrip(gunzipSync(readFileSync(join(assets!, 'fernrelief', i + '.bin'))), i),
    ).flat()
    return groundSampler({ width: columns, depth: rows, tiles: field })
  }

  it('covers the terrain without gaps', () => {
    const ground = load()
    paved(triangles(build(ground).meshes), ground)
  })

  it('clears the rider, four cameras and the free camera', () => {
    const { meshes } = build(load())
    const check = inspection(course, true)
    for (const mesh of meshes) check.scan(mesh)
    expect(check.body).toEqual([])
    expect(check.camera).toEqual([])
    const tight: string[] = []
    for (const [s, l, r] of check.room!.bins)
      if (s > 16600 && s < 16830)
        for (let d = -4; d <= 8; d++)
          if (photoRoom(course, s + d, false) + 0.38 > l || photoRoom(course, s + d, true) + 0.38 > r)
            tight.push(s.toFixed(0) + ' ' + l + ' ' + r)
    expect(tight).toEqual([])
  }, 30000)

  it('keeps the boathouse in view and stands clear of the harbour and the bridge', () => {
    const ground = load()
    const own = triangles(build(ground).meshes)
    // Share of rays from the eye to the two visible walls that hit something new.
    const hit = new Vector3()
    for (const s of [16720, 16740, 16760, 16780]) {
      const eye = new Vector3().copy(rideCamera(course, s, 'chase').eye)
      let blocked = 0,
        rays = 0
      for (let i = 0; i <= 20; i++)
        for (const y of near(1.5, 8.5, 1)) {
          // Near gable to the far end of the wall on the basin side.
          const target = new Vector3(-7548 - (18 * i) / 20, y, -12712.7 - (17 * i) / 20)
          const reach = target.distanceTo(eye)
          const dir = target.clone().sub(eye).normalize()
          // The crest of the bank hides the lower rows from afar even without us.
          const open = near(4, reach - 12, 1).every(
            (d) => eye.y + dir.y * d > ground(eye.x + dir.x * d, eye.z + dir.z * d) + 0.12,
          )
          if (!open) continue
          const v = new Vector3(),
            w = new Vector3(),
            p = new Vector3(),
            q = new Vector3()
          rays++
          const covered = own.some(({ a, b, c }) => {
            v.subVectors(b, a)
            w.subVectors(c, a)
            p.crossVectors(dir, w)
            const det = v.dot(p)
            if (Math.abs(det) < 1e-9) return false
            hit.subVectors(eye, a)
            const m = hit.dot(p) / det
            if (m < 0 || m > 1) return false
            q.crossVectors(hit, v)
            const n = dir.dot(q) / det
            return n >= 0 && m + n <= 1 && w.dot(q) / det > 0.1
          })
          if (covered) blocked++
        }
      console.info('Bootshaus bei', s, 'verdeckt', blocked, 'von', rays)
      expect(rays).toBeGreaterThan(8)
      expect(blocked / rays, 'Bootshaus bei ' + s).toBeLessThan(0.2)
    }
    // Anything standing above the paving against the existing neighbours.
    // The lane lies between 9.2 and 9.8 m here, so absolute heights will do.
    const standing = (list: Triangle[]) =>
      list.filter(({ a, b, c }) => Math.max(a.y, b.y, c.y) > 10 && Math.min(a.y, b.y, c.y) < 18)
    const upright = standing(own)
    for (const stage of [createPort(geography, ground), createNorthBridges(geography, ground)]) {
      const others = standing(triangles(stage.root, 60)).map((t) => ({
        t,
        box: new Box3().setFromPoints([t.a, t.b, t.c]),
      }))
      let gap = 0.5,
        where = ''
      for (const t of upright) {
        const box = new Box3().setFromPoints([t.a, t.b, t.c]).expandByScalar(gap)
        for (const o of others) {
          if (!o.box.intersectsBox(box)) continue
          for (const [v, face] of [
            ...[t.a, t.b, t.c].map((v) => [v, o.t] as const),
            ...[o.t.a, o.t.b, o.t.c].map((v) => [v, t] as const),
          ]) {
            const d = face.closestPointToPoint(v, hit).distanceTo(v)
            if (d < gap) {
              gap = d
              const p = course.project(v)
              where = p.distance.toFixed(1) + ' / ' + p.separation.toFixed(2) + ' / ' + v.y.toFixed(2)
            }
          }
        }
      }
      console.info(stage.root.name, others.length, 'Nachbardreiecke, kleinster Abstand', gap, where)
      expect(others.length).toBeGreaterThan(50)
      expect(gap, stage.root.name + ' ' + where).toBeGreaterThan(0.1)
      stage.dispose()
    }
  }, 60000)
})
