import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Mesh, MeshBasicMaterial, type InstancedBufferGeometry } from 'three'
import { expect, it } from 'vitest'
import { sites } from '../../src/grunewald/plan'
import { sections, spans } from '../../src/havel-course'
import { fallback } from '../../src/havel-terrain/fallback'
import { decode, sampler } from '../../src/havel-terrain/field'
import { fitRoad } from '../../src/havel-terrain/road'
import { refine } from '../../src/havel-terrain/lod'
import { mesh } from '../../src/havel-terrain/mesh'
import { harbours, lanes } from '../../src/havelwind/layout'
import { createSchilf } from '../../src/schilf'
import banks from '../../src/schilf/banks.json'
import { grow, stride } from '../../src/schilf/growth'
import { circuits } from '../../src/world/course'
import { havelSites } from '../../src/world/havelSites'
import { probes } from './relief'

const assets = process.env.STROM_ASSETS
const survey = process.env.SCHILF_SURVEY
const course = circuits.havel
const route = { points: course.points, distances: course.distances, sections, spans }
const obstacles: { x: number; z: number; radius: number }[] = []

it.skipIf(!assets).each(['dgm', 'base'])(
  'checks root contact, free space and peak load at the Havel (%s)',
  async (mode) => {
    const field =
      mode === 'base'
        ? fallback(route)
        : await decode(
            new Response(
              readFileSync(join(assets!, 'havel-terrain/grunewald-v1.bin')),
            ).body!.pipeThrough(new DecompressionStream('gzip')),
          )
    fitRoad(field, route)
    refine(field)
    const ground = sampler(field)
    const masks = havelSites(course, ground)
    const exclusions = [...masks.trees, ...masks.verges]
    if (survey) {
      obstacles.push(...exclusions)
      if (mode === 'base') {
        const trees = [...sites()].filter((t) => t.x < -2200)
        writeFileSync(survey, JSON.stringify({ trees, obstacles, harbours, lanes }))
      }
    }
    const stands = banks.map((b) => grow(b, ground))
    let count = 0,
      anchor = 0,
      reach = 0,
      minRoad = Infinity,
      gap = Infinity
    const types = [0, 0, 0, 0, 0]
    for (const [k, disc] of banks.entries()) {
      const x = disc[0] / 10,
        z = disc[1] / 10,
        r = disc[2] / 10
      const p = course.project({ x, z })
      minRoad = Math.min(minRoad, p.separation - 6.63 - r)
      expect(p.distance - r).toBeGreaterThan(7600)
      expect(p.distance + r).toBeLessThan(15880)
      for (const other of exclusions) {
        if (Math.abs(other.z - z) > other.radius + r + 2) continue
        gap = Math.min(gap, Math.hypot(x - other.x, z - other.z) - r - other.radius)
      }
      const group = stands[k]
      for (let i = 0; i < group.length; i += stride) {
        const a = group[i],
          y = group[i + 1],
          b = group[i + 2],
          h = group[i + 3]
        anchor = Math.max(anchor, Math.abs(y - ground(a, b)))
        const width = Math.hypot(group[i + 4], group[i + 5])
        reach = Math.max(reach, (Math.hypot(a - x, b - z) + width + h * 0.046) / r)
        if (disc[3] < 2 && (y < -0.611 || y > 0.291)) throw Error('Reeds off the shore')
        if (disc[3] === 4 ? y > -0.19 : disc[3] >= 2 && y < 0.089) throw Error('Water on dry land')
        types[disc[3]]++
        count++
      }
    }
    const material = new MeshBasicMaterial()
    const terrain = mesh(field, material)
    const roots = probes(stands)
    for (const s of [
      8349, 8420, 8495, 8660, 8850, 9100, 9320, 9500, 9600, 9650, 9710, 9770, 9795, 9840, 9910, 9950,
      10000, 13460, 13550, 13610, 13720, 13820, 13920, 14010, 14110, 14260, 14345, 14410, 14520, 14620,
      14735, 14805, 14950, 15135, 15200, 15255, 15300, 15360, 15410, 15545, 15650, 15750,
    ]) {
      const p = course.position(s)
      terrain.update(p.x, p.z)
      roots.measure(terrain.root, p)
    }
    terrain.dispose()
    material.dispose()
    const stats = roots.stats()
    const stage = createSchilf(course, ground)
    // The mapped SW corner opens onto a recessed strip. Keep all faces off
    // the building itself, with both below-grade cores buried on both fields.
    const quay = stage.root.getObjectByName('Fischereiamt · Ufermauer')
    if (!(quay instanceof Mesh)) throw Error('Missing quay')
    const vertices = quay.geometry.attributes.position
    let foot = -Infinity,
      returnGap = Infinity,
      top = -Infinity
    for (let i = 0; i < vertices.count; i++) {
      const x = vertices.getX(i),
        y = vertices.getY(i),
        z = vertices.getZ(i)
      top = Math.max(top, y)
      if (y < -0.7) foot = Math.max(foot, y - ground(x, z))
      const offset = -0.427745 * (x + 2362.26) + 0.903899 * (z + 2202.84)
      returnGap = Math.min(returnGap, offset)
      minRoad = Math.min(minRoad, course.project({ x, z }).separation - 6.63)
      for (const other of exclusions) {
        if (Math.abs(other.z - z) > other.radius + 2) continue
        gap = Math.min(gap, Math.hypot(x - other.x, z - other.z) - other.radius)
      }
      for (const [a, b, size] of banks) {
        if (Math.abs(b / 10 - z) > 6) continue
        gap = Math.min(gap, Math.hypot(x - a / 10, z - b / 10) - size / 10)
      }
    }
    expect(foot).toBeLessThan(-0.2)
    expect(returnGap).toBeGreaterThan(5)
    expect(top).toBeGreaterThan(1.3)
    expect(top).toBeLessThan(1.65)
    const stop = course.position(15545)
    stage.update(stop.x, stop.z, 0)
    expect(quay.visible).toBe(true)
    let peak = 0,
      calls = 0,
      station = 0
    const maxima = [0, 0]
    for (let s = 0; s < course.length; s += 2.1) {
      const p = course.position(s)
      stage.update(p.x, p.z, s / 8)
      let tris = 0,
        n = 0
      // Both the quay and Fischereiamt now live inside the estate group.
      // Count visible descendants and honour the cut down index range at distance.
      stage.root.traverseVisible((m) => {
        if (!(m instanceof Mesh)) return
        const g = m.geometry as InstancedBufferGeometry
        const count = Math.min(g.index!.count, g.drawRange.count)
        const instances = g.isInstancedBufferGeometry ? g.instanceCount : 1
        if (!count || !instances) return
        n++
        const i = stage.root.children.indexOf(m)
        if (i === 0 || i === 1) maxima[i] = Math.max(maxima[i], instances)
        tris += (count / 3) * instances
      })
      calls = Math.max(calls, n)
      if (tris > peak) {
        peak = tris
        station = Math.round(s)
      }
    }
    console.log(
      mode,
      { types, count, minRoad, gap, anchor, reach, peak, station, calls, maxima, foot, returnGap, top },
      stats,
    )
    expect(stage.root.children).toHaveLength(3)
    stage.dispose()
    expect(types.every((n) => n > 20)).toBe(true)
    expect(gap).toBeGreaterThan(0)
    expect(minRoad).toBeGreaterThan(5)
    expect(anchor).toBeLessThan(0.001)
    expect(reach).toBeLessThan(1)
    expect(maxima[0]).toBeLessThan(2700)
    expect(maxima[1]).toBeLessThan(120)
    expect(peak).toBeLessThan(25000)
    expect(calls).toBeLessThanOrEqual(3)
    expect(stats.checks).toBeGreaterThan(10000)
    expect(stats.exposed).toBeLessThan(0.16)
    expect(stats.buried).toBeLessThan(0.6)
    expect(stats.pad).toBeLessThan(0)
  },
  360000,
)
