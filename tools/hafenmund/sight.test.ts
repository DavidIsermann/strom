import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { type BufferGeometry, type Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { createHafenmund } from '../../src/hafenmund'
import { banks, beach, section, shape, type Station } from '../../src/hafenmund/profile'
import { harbour, site } from '../../src/marina/layout'
import { fairway } from '../../src/riverlife/navigation'
import { decodeField, groundSampler } from '../../src/terrain/field'
import { rhine } from '../../src/terrain/grid'
import { buildMesh } from '../../src/terrain/mesh'
import { circuits } from '../../src/world/course'
import { rideCamera } from '../../src/world/rideCamera'
import { look } from './sight'

const assets = process.env.STROM_ASSETS
const course = circuits.city

/** Highest point of the mesh above a position, -Infinity beside it. */
function sampler(geometry?: BufferGeometry) {
  const cells = new Map<string, number[][]>()
  const { position } = geometry?.attributes ?? {}
  for (let i = 0; i < (geometry?.index!.count ?? 0); i += 3) {
    const t = [0, 1, 2].flatMap((k) => {
      const n = geometry!.index!.getX(i + k)
      return [position.getX(n), position.getY(n), position.getZ(n)]
    })
    const [x0, x1] = [Math.min(t[0], t[3], t[6]), Math.max(t[0], t[3], t[6])]
    const [z0, z1] = [Math.min(t[2], t[5], t[8]), Math.max(t[2], t[5], t[8])]
    for (let x = Math.floor(x0 / 4); x <= x1 / 4; x++)
      for (let z = Math.floor(z0 / 4); z <= z1 / 4; z++) {
        const key = `${x},${z}`
        const cell = cells.get(key)
        if (cell) cell.push(t)
        else cells.set(key, [t])
      }
  }
  return (x: number, z: number) => {
    let top = -Infinity
    for (const t of cells.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []) {
      const area = (t[3] - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (t[5] - t[2])
      const b = ((x - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (z - t[2])) / area
      const c = ((t[3] - t[0]) * (z - t[2]) - (x - t[0]) * (t[5] - t[2])) / area
      if (b >= -1e-6 && c >= -1e-6 && b + c <= 1 + 1e-6)
        top = Math.max(top, t[1] + b * (t[4] - t[1]) + c * (t[7] - t[1]))
    }
    return top
  }
}

describe.skipIf(!assets)('harbour mouth on the surveyed terrain', () => {
  const { heights } = assets
    ? decodeField(gunzipSync(readFileSync(join(assets, 'terrain/rhine.bin'))))
    : { heights: new Int16Array(rhine.vertices) }
  const ground = groundSampler(heights, rhine)
  const terrain = buildMesh(
    heights,
    new MeshBasicMaterial(),
    rhine,
    course.points as { x: number; y: number; z: number }[],
  )
  const stage = createHafenmund(course, ground)
  const mesh = stage.root.children[0] as Mesh<BufferGeometry>
  const [mole, spedition] = banks
  // The survey package of 2026-12-27 lowers the Lausward from 3.85 m to its natural bank.
  const low = shape(mole, ground) === 'shelf'
  const lausward = low ? beach : mole
  // Everything within a few metres of the edge, except for the run-out at the ends.
  const cell = (x: number, z: number) => `${Math.round(x / 4)},${Math.round(z / 4)}`
  const edge = (bank: Station[]) => {
    const cells = new Set<string>()
    for (const p of bank.slice(4, -4))
      for (let out = -4; out <= 14; out += 2) cells.add(cell(p.x + p.nx * out, p.z + p.nz * out))
    return cells
  }
  // Terrain below these heights belongs to the edge that the level of detail distorts.
  const edges = [
    { name: 'Lausward', cells: edge(lausward), bottom: 0, top: low ? 0.6 : 3.7 },
    { name: 'Speditionstraße', cells: edge(spedition), bottom: 0, top: 3.7 },
    ...(low ? [{ name: 'Hinterkante', cells: edge(lausward), bottom: 0.6, top: 1.2 }] : []),
  ]
  const surface = sampler(mesh?.geometry)

  it('has a shape for each bank', () => {
    console.info(`Lausward ${shape(lausward, ground)}, Speditionstraße ${shape(spedition, ground)}`)
    expect(shape(lausward, ground)).not.toBeNull()
    expect(shape(spedition, ground)).toBe('wall')
  })

  it.runIf(low)('lays a flat shelf over the low bank without a gap', () => {
    let [count, sunk, high, steep] = [0, 0, -Infinity, 0]
    lausward.forEach((p, i) => {
      if (i < 4 || i > lausward.length - 5) return
      const row = section(lausward, i, ground, 'shelf')
      const [, water] = row
      const inner = row[row.length - 1]
      for (let k = 2; k < row.length; k++)
        steep = Math.max(steep, (row[k].y - row[k - 1].y) / (row[k - 1].out - row[k].out))
      for (let out = 0.9 * inner.out; out < water.out - 0.6; out += 0.3) {
        const [x, z] = [p.x + p.nx * out, p.z + p.nz * out]
        const above = surface(x, z) - ground(x, z)
        count++
        if (above < -0.1) sunk++
        // Neither above the terrain nor above the height that DGM1 has at the edge.
        high = Math.max(high, surface(x, z) - Math.max(ground(x, z), p.height))
      }
      // The seam lies on or below the terrain, the toe below the river.
      expect(inner.y).toBeLessThan(ground(inner.x, inner.z) + 0.1)
      expect(row[0].y).toBeLessThan(-1)
    })
    console.info(
      `shelf: ${count} samples, sunk ${sunk}, at most ${high.toFixed(2)} m, 1:${(1 / steep).toFixed(1)}`,
    )
    expect(count).toBeGreaterThan(3000)
    expect(sunk / count).toBeLessThan(0.02)
    // Two rows span the foot of the steep slope on the harbour side.
    expect(high).toBeLessThan(0.7)
    expect(steep).toBeLessThan(0.75)
    // One draw call, including 210 triangles further west and 292 for the groyne.
    expect(stage.root.children).toHaveLength(1)
    expect(mesh.geometry.index!.count / 3).toBeLessThan(4600)
  })

  it('covers the bare edge without a gap and stays close to the ground', () => {
    const toe = (p: Station) => Math.max(p.water, 3.2)
    let below = 0
    let count = 0
    const steep = banks.filter((bank) => shape(bank, ground) === 'wall')
    for (const bank of steep)
      for (const p of bank.slice(4, -4)) {
        expect(surface(p.x + p.nx * (toe(p) + 0.6), p.z + p.nz * (toe(p) + 0.6))).toBeLessThan(0)
        for (let out = -0.8 * p.inland; out < toe(p) - 0.4; out += 0.4) {
          const [x, z] = [p.x + p.nx * out, p.z + p.nz * out]
          const y = surface(x, z)
          expect(y, `${x} ${z}`).toBeGreaterThan(-9)
          count++
          if (y < ground(x, z)) below++
          // Turf and crest rest on the ground. Only the steep edge is filled.
          if (out < -3 && ground(x, z) < 4.2) expect(y - ground(x, z)).toBeLessThan(1)
        }
      }
    expect(count).toBeGreaterThan(2500)
    expect(below / count).toBeLessThan(0.01)
  })

  it.each([1255, 1330, 1405, 1433, 1475, 1510])('hides the terrain triangles at %i m', (s) => {
    for (const view of ['chase', 'wide', 'cockpit'] as const) {
      const [before, after] = [null, stage.root].map((root) => {
        const counts = edges.map(() => 0)
        look(
          course,
          terrain,
          root,
          s,
          view,
        )((layer, x, y, z) => {
          if (layer !== 'terrain' || y <= 0) return
          edges.forEach(({ cells, bottom, top }, k) => {
            if (y >= bottom && y < top && cells.has(cell(x, z))) counts[k]++
          })
        })
        return counts
      })
      edges.forEach(({ name }, k) =>
        console.info(`${s} m ${view}: ${name} ${before[k]} -> ${after[k]} pixels of bare edge`),
      )
      expect(before[0] + before[1]).toBeGreaterThan(40)
      for (const k of [0, 1]) expect(after[k]).toBeLessThanOrEqual(Math.max(6, 0.02 * before[k]))
      // The seam behind the stones meets grass and silt. Some terrain should remain
      // visible here, but the strip must not disappear under coarse terrain triangles.
      if (low) {
        expect(after[2]).toBeLessThanOrEqual(Math.max(6, before[2] / 3))
        expect(after[2]).toBeLessThanOrEqual(175)
      }
    }
  })

  it('leaves the marina, its sight lines, the fairway and the route alone', () => {
    const boats = harbour().flatMap((group) => group.boats.map((b) => site(b.u, b.v)))
    const floats = harbour().flatMap((group) => group.floats.map((f) => site(f.u, f.v)))
    const lanes = [true, false].flatMap((up) => {
      const lane = fairway(course.geography, up)
      return Array.from({ length: Math.floor(lane.length / 10) }, (_, i) =>
        lane.pose(lane.start + 10 * i, 0),
      )
    })
    const position = mesh.geometry.attributes.position
    let [moored, sailing, riding] = [Infinity, Infinity, Infinity]
    for (let i = 0; i < position.count; i++) {
      const [x, z] = [position.getX(i), position.getZ(i)]
      for (const p of [...boats, ...floats]) moored = Math.min(moored, Math.hypot(p.x - x, p.z - z))
      if (i % 10) continue
      for (const p of lanes) sailing = Math.min(sailing, Math.hypot(p.x - x, p.z - z))
      riding = Math.min(riding, course.project({ x, z }).separation)
    }
    console.info(
      `marina ${moored.toFixed(0)} m, fairway ${sailing.toFixed(0)} m, route ${riding.toFixed(0)} m`,
    )
    expect(moored).toBeGreaterThan(100)
    expect(sailing).toBeGreaterThan(40)
    expect(riding).toBeGreaterThan(60)

    mesh.updateMatrixWorld()
    const ray = new Raycaster()
    for (let s = 1160; s <= 1740; s += 20)
      for (const view of ['chase', 'wide', 'side', 'cockpit'] as const) {
        const { eye } = rideCamera(course, s, view)
        const from = new Vector3(eye.x, eye.y, eye.z)
        for (const boat of boats) {
          const to = new Vector3(boat.x, 1.5, boat.z).sub(from)
          ray.far = to.length()
          ray.set(from, to.normalize())
          expect(ray.intersectObject(mesh)).toHaveLength(0)
        }
      }
  })
})
