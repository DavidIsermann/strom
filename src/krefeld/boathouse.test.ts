import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Mesh, Vector3, type BufferGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { inspection } from '../../tools/clearance/inspection'
import { columns, decodeStrip, groundSampler, rows, strips } from '../fernrelief/field'
import * as geography from '../long-course'
import { circuits } from '../world/course'
import { rideCamera } from '../world/rideCamera'
import { createPort } from './index'
import { berths } from './berths'
import { bank, boathouse, coping, dolphins, floatingBoathouse, gangway, walkway } from './boathouse'
import { Yard, type Ground, type Plan } from './geometry'
import { paint } from './paint'
import { terminalFence } from './roadside'

const course = circuits.long
const [[ax, az], [bx, bz]] = bank
const length = Math.hypot(bx - ax, bz - az)
/** Metres from the west bank, positive over the water. */
const offshore = (x: number, z: number) => ((bz - az) * -(x - ax) + (bx - ax) * (z - az)) / length
// Same section as the DGM1 terrain in the game, without needing its files.
const slope: Ground = (x, z) => {
  const d = -offshore(x, z)
  return d < 2 ? Math.max(-3.6, 1.95 * d) : Math.min(8, 3.9 + Math.max(0, d - 4) * 0.45)
}
const material = paint()

function build(ground: Ground) {
  const yard = new Yard(ground)
  floatingBoathouse(yard)
  return { yard, tiles: yard.finish(material) }
}

function vertices(meshes: Mesh<BufferGeometry>[]) {
  return meshes.flatMap((mesh) => {
    const p = mesh.geometry.attributes.position
    return Array.from({ length: p.count }, (_, i) =>
      new Vector3().fromBufferAttribute(p, i).add(mesh.position),
    )
  })
}

function hallCorners(margin = 0): Plan[] {
  const { x, z, angle } = boathouse
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return [-1, 1].flatMap((i) =>
    [-1, 1].map((j): Plan => {
      const u = i * (boathouse.length / 2 + margin),
        v = j * (boathouse.width / 2 + margin)
      return [x + c * u - s * v, z + s * u + c * v]
    }),
  )
}

describe('Bootshaus am Rheinhafen', () => {
  it('floats off the shore used by the course, clear of the berths', () => {
    const ring = geography.basins[0]
    const edge = ring.findIndex((p) => Math.hypot(p.x - bx, p.z - bz) < 1.5)
    expect(edge).toBeGreaterThanOrEqual(0)
    expect([ring[edge - 1], ring[edge + 1]].some((p) => Math.hypot(p.x - ax, p.z - az) < 1.5)).toBe(true)
    for (const [x, z] of hallCorners()) expect(offshore(x, z)).toBeGreaterThan(6)
    for (const [x, z, a, l] of berths)
      for (const s of [-0.5, 0, 0.5])
        for (const [u, v] of hallCorners())
          expect(Math.hypot(x + Math.cos(a) * l * s - u, z + Math.sin(a) * l * s - v)).toBeGreaterThan(
            38,
          )
  })

  it('is left out where the terrain has no basin', () => {
    expect(build(() => 8).tiles).toHaveLength(0)
  })

  it('adds no draw calls and stays within a small static budget', () => {
    const { tiles } = build(slope)
    const port = createPort(geography, () => 8)
    const names = new Set(port.root.children.map((m) => m.name))
    expect(tiles.every(({ mesh }) => names.has(mesh.name))).toBe(true)
    const triangles = tiles.reduce((n, { mesh }) => n + mesh.geometry.index!.count / 3, 0)
    expect(triangles).toBeGreaterThan(1200)
    expect(triangles).toBeLessThan(2400)
    for (const p of vertices(tiles.map((t) => t.mesh)))
      expect([p.x, p.y, p.z].every(Number.isFinite)).toBe(true)
    for (const { mesh } of tiles) mesh.geometry.dispose()
    port.dispose()
  })

  it('keeps surveyed proportions above the water', () => {
    const { tiles } = build(slope)
    const all = vertices(tiles.map((t) => t.mesh))
    const { x, z, angle } = boathouse
    const roof = all.filter(
      (p) =>
        Math.abs((p.x - x) * Math.cos(angle) + (p.z - z) * Math.sin(angle)) < 12.7 &&
        Math.abs(-(p.x - x) * Math.sin(angle) + (p.z - z) * Math.cos(angle)) < 4.4,
    )
    expect(Math.max(...roof.map((p) => p.y))).toBeCloseTo(9, 1)
    for (const [u, v, top] of dolphins) {
      const pile = all.filter((p) => Math.hypot(p.x - u, p.z - v) < 0.8)
      expect(Math.max(...pile.map((p) => p.y))).toBeGreaterThanOrEqual(top - 0.01)
      expect(Math.min(...pile.map((p) => p.y))).toBeLessThan(-1)
    }
    for (const { mesh } of tiles) mesh.geometry.dispose()
  })

  it('carries the gangway over the embankment down to the pontoon', () => {
    const { height } = walkway(new Yard(slope))
    const { from, to } = gangway
    for (let t = 0; t <= 1; t += 0.02) {
      const y = slope(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t)
      expect(height(t) - y).toBeGreaterThan(0.2)
    }
    expect(height(1)).toBeCloseTo(1.46)
    const run = Math.hypot(to[0] - from[0], to[1] - from[1])
    expect((height(0) - height(1)) / run).toBeLessThan(0.3)
  })

  it('leaves the lane and the lorry gate open along the terminal fence', () => {
    for (const [x, z] of terminalFence) {
      const d = Math.min(...course.points.map((p) => Math.hypot(p.x - x, p.z - z)))
      expect(d).toBeGreaterThan(9)
    }
    expect(Math.hypot(terminalFence[0][0] + 7382, terminalFence[0][1] + 12769)).toBeGreaterThan(4)
  })
})

const assets = process.env.STROM_ASSETS
it.runIf(!!assets)(
  'clears the ride and shows the boathouse on the surveyed terrain',
  () => {
    const field = Array.from({ length: strips }, (_, i) =>
      decodeStrip(gunzipSync(readFileSync(join(assets!, 'fernrelief', i + '.bin'))), i),
    ).flat()
    const ground = groundSampler({ width: columns, depth: rows, tiles: field })
    const port = createPort(geography, ground)
    const check = inspection(course)
    check.scan(port.root, { include: (m) => m.name.startsWith('Hafen · ') })
    expect(check.body).toEqual([])
    expect(check.camera).toEqual([])
    // The slabs have to cover the terrain grid, not intersect it.
    const u = (bx - ax) / length,
      v = (bz - az) / length
    for (let d = 12; d < 112; d += 0.5)
      for (let o = 0; o < 2.3; o += 0.05) {
        const slab = coping[1] - Math.max(0, -coping[0] - o) * ((coping[1] - 1.55) / (0.95 - coping[0]))
        expect(ground(ax + u * d + v * o, az + v * d - u * o)).toBeLessThan(slab)
      }
    // Straight sight line to the near gable from the approach, above the terrain.
    for (const view of ['chase', 'cockpit', 'wide'] as const)
      for (let s = 16740; s <= 16780; s += 5) {
        const { eye } = rideCamera(course, s, view)
        const target = { x: -7548, y: 3, z: -12712.7 }
        const n = Math.ceil(Math.hypot(target.x - eye.x, target.z - eye.z))
        for (let i = 2; i < n; i++) {
          const t = i / n
          const y = eye.y + (target.y - eye.y) * t
          expect(y).toBeGreaterThan(
            ground(eye.x + (target.x - eye.x) * t, eye.z + (target.z - eye.z) * t),
          )
        }
      }
    port.dispose()
  },
  60000,
)
