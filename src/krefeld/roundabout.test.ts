import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import type { Mesh } from 'three'
import { afterAll, describe, expect, it } from 'vitest'
import { inspection } from '../../tools/clearance/inspection'
import { columns, decodeStrip, groundSampler, rows, strips } from '../fernrelief/field'
import { createHarbourEdge } from '../hafengleis'
import * as geography from '../long-course'
import { circuits } from '../world/course'
import { offset } from '../world/path'
import { createPort } from './index'
import { Yard, type Ground, type Plan } from './geometry'
import { avenue, planted, thicket, understorey } from './grove'
import { paint } from './paint'
import { arms, junction, laneEdge, masts, roundabout } from './roundabout'

const course = circuits.long
const lane = Array.from({ length: 1100 }, (_, i) => course.at(17250 + i / 2))
const material = paint()
afterAll(() => material.dispose())

type Triangle = [number, number, number][]
/** Every vertex position once, to keep the sweep along the lane short. */
function corners(meshes: Mesh[]) {
  const seen = new Map<string, [number, number, number]>()
  for (const p of triangles(meshes).flat()) seen.set(p.map((v) => v.toFixed(2)).join(), p)
  return [...seen.values()]
}
function triangles(meshes: Mesh[]) {
  return meshes.flatMap((mesh) => {
    const p = mesh.geometry.attributes.position,
      ids = mesh.geometry.index!
    return Array.from({ length: ids.count / 3 }, (_, i) =>
      [0, 1, 2].map((k) => {
        const j = ids.getX(3 * i + k)
        return [p.getX(j) + mesh.position.x, p.getY(j), p.getZ(j) + mesh.position.z]
      }),
    ) as Triangle[]
  })
}
function beside(x: number, z: number) {
  let best = Infinity,
    r = 0,
    y = 0,
    s = 0
  for (const p of lane) {
    const d = (p.x - x) ** 2 + (p.z - z) ** 2
    if (d >= best) continue
    best = d
    r = (z - p.z) * p.dx - (x - p.x) * p.dz
    y = p.y
    s = p.distance
  }
  return { r, y, s }
}
const flat: Ground = (x, z) => beside(x, z).y - 0.1

function build(ground: Ground) {
  const yard = new Yard(ground)
  junction(yard, geography.route)
  return { yard, meshes: yard.finish(material).map((t) => t.mesh) }
}

/** Is the point on one of the carriageways? */
function onRoad([x, z]: Plan, margin = 0) {
  const d = Math.hypot(x - roundabout.x, z - roundabout.z)
  if (d > roundabout.inner - margin && d < roundabout.outer + margin) return true
  return arms.some((arm) =>
    arm.slice(1).some(([u, v, q], i) => {
      const [a, b, w] = arm[i]
      const t = ((x - a) * (u - a) + (z - b) * (v - b)) / ((u - a) ** 2 + (v - b) ** 2)
      if (t < 0 || t > 1) return false
      return Math.hypot(a + (u - a) * t - x, b + (v - b) * t - z) < (w + (q - w) * t) / 2 + margin
    }),
  )
}

describe('Kreisverkehr Düsseldorfer Straße', () => {
  it('is left out on any other alignment', () => {
    for (const route of [
      [],
      geography.route.slice(0, 50),
      circuits.north.points as typeof geography.route,
    ]) {
      const yard = new Yard(() => 8)
      junction(yard, route)
      expect(yard.finish(material)).toHaveLength(0)
    }
  })

  it('stays inside its stretch and budget with at most one more tile', () => {
    const { meshes, yard } = build(flat)
    const all = triangles(meshes)
    expect(all.length).toBeGreaterThan(2000)
    expect(all.length).toBeLessThan(3000)
    expect(all.flat(2).every(Number.isFinite)).toBe(true)
    const empty = createPort({ ...geography, route: geography.route.slice(900) }, flat)
    const names = new Set(empty.root.children.map((m) => m.name))
    expect(meshes.filter((m) => !names.has(m.name))).toHaveLength(1)
    empty.dispose()
    expect(yard.lamps).toHaveLength(masts.length)
    for (const [x, , z] of corners(meshes)) {
      const { r, s } = beside(x, z)
      expect(s).toBeGreaterThan(17355)
      if (s > 17735) expect(Math.abs(r)).toBeGreaterThan(20)
    }
    for (const m of meshes) m.geometry.dispose()
  }, 30000)

  it('paves up to the shoulder of the lane and never onto it', () => {
    const { meshes } = build(flat)
    let nearest = Infinity,
      raised = Infinity
    for (const [x, y, z] of corners(meshes)) {
      const { r, y: level } = beside(x, z)
      nearest = Math.min(nearest, Math.abs(r))
      if (y > level + 0.2) raised = Math.min(raised, Math.abs(r))
    }
    expect(nearest).toBeGreaterThan(laneEdge - 0.03)
    expect(nearest).toBeLessThan(laneEdge + 0.03)
    expect(raised).toBeGreaterThan(2.9)
    for (const m of meshes) m.geometry.dispose()
  }, 30000)

  it('plants and mounts nothing on a carriageway', () => {
    for (const [x, z] of [...avenue, ...thicket, ...understorey, ...planted])
      expect(onRoad([x, z], 0.4)).toBe(false)
    for (const [x, z] of masts) expect(onRoad([x, z], 0.2)).toBe(false)
    for (const [x, z] of [...avenue, ...thicket, ...understorey, ...masts])
      expect(Math.abs(beside(x, z).r)).toBeGreaterThan(4.5)
  })
})

const assets = process.env.STROM_ASSETS
describe.runIf(!!assets)('Kreisverkehr auf dem DGM1', () => {
  const field = () =>
    groundSampler({
      width: columns,
      depth: rows,
      tiles: Array.from({ length: strips }, (_, i) =>
        decodeStrip(gunzipSync(readFileSync(join(assets!, 'fernrelief', i + '.bin'))), i),
      ).flat(),
    })

  it('clears the rider and all four cameras', () => {
    const { meshes } = build(field())
    const check = inspection(course)
    for (const m of meshes) check.scan(m, { label: m.name })
    expect(check.body).toEqual([])
    expect(check.camera).toEqual([])
    for (const m of meshes) m.geometry.dispose()
  }, 60000)

  it('covers the terrain and leaves the neighbouring yards and lanes alone', () => {
    const ground = field()
    const { meshes } = build(ground)
    // Horizontal faces near the ground: sample between the vertices.
    let buried = 0,
      samples = 0
    const low = triangles(meshes).filter((t) =>
      t.every(([x, y, z]) => y - ground(x, z) < 0.45 && y - ground(x, z) > 0.02),
    )
    for (const [a, b, c] of low)
      for (const [u, v] of [
        [1 / 3, 1 / 3],
        [0.5, 0.25],
        [0.25, 0.5],
        [0.2, 0.2],
      ]) {
        const at = (k: number) => a[k] * (1 - u - v) + b[k] * u + c[k] * v
        samples++
        if (at(1) < ground(at(0), at(2))) buried++
      }
    expect(samples).toBeGreaterThan(5000)
    expect(buried / samples).toBeLessThan(0.02)
    // Solid parts of the harbour roads next door must not meet trees or masts.
    const edge = createHarbourEdge(course, ground)
    let gap = Infinity,
      checked = 0
    const sites = [...avenue, ...thicket, ...understorey, ...masts]
    for (const mesh of edge.root.children as Mesh[]) {
      const p = mesh.geometry.attributes.position
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + mesh.position.x,
          v = p.getZ(i) + mesh.position.z
        if (Math.abs(u - roundabout.x) > 200 || Math.abs(v - roundabout.z) > 200) continue
        if (p.getY(i) < ground(u, v) + 0.5) continue
        checked++
        for (const site of sites) gap = Math.min(gap, Math.hypot(u - site[0], v - site[1]))
      }
    }
    expect(checked).toBeGreaterThan(500)
    expect(gap).toBeGreaterThan(2)
    edge.dispose()
    for (const m of meshes) m.geometry.dispose()
  }, 60000)

  it('shows the junction from the lane where there was only grass', () => {
    const port = createPort(geography, field())
    const p = course.at(17476)
    port.update(p.x, p.z, 0)
    const shown = port.root.children.filter((m) => m.visible && (m as Mesh).isMesh)
    const eye = offset(course.at(17476 - 5.24), -0.58, 1.88)
    const forward = offset(p, 0, 0, 1)
    const ahead = [forward.x - p.x, forward.z - p.z]
    // Within the horizontal field of view of the chase camera at 16:9.
    const seen = (x: number, z: number) => {
      const [u, v] = [x - eye.x, z - eye.z]
      return (u * ahead[0] + v * ahead[1]) / Math.hypot(u, v) > Math.cos((39 * Math.PI) / 180)
    }
    expect(seen(roundabout.x, roundabout.z)).toBe(true)
    expect(avenue.concat(thicket, understorey).filter(([x, z]) => seen(x, z)).length).toBeGreaterThan(30)
    expect(shown.length).toBeLessThan(36)
    port.dispose()
  }, 60000)
})
