import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { Mesh, PerspectiveCamera, Vector3 } from 'three'
import { afterAll, describe, expect, it } from 'vitest'
import { createLoerickerBogen } from '../../src/lorickerbogen'
import { decodeField, groundSampler } from '../../src/terrain/field'
import { north } from '../../src/terrain/grid'
import { circuits } from '../../src/world/course'
import { rideCamera } from '../../src/world/rideCamera'

const assets = process.env.STROM_ASSETS
const course = circuits.north

describe.skipIf(!assets)('gardens below the dyke at 9.5 km', () => {
  const ground = assets
    ? groundSampler(
        decodeField(gunzipSync(readFileSync(join(assets, 'terrain', north.file))), north).heights,
        north,
      )
    : () => 0
  const stage = createLoerickerBogen(course, ground)
  const mesh = stage.root.getObjectByName('Niederkasseler Deich · Blaue Zeder') as Mesh
  const pos = mesh.geometry.getAttribute('position')
  const points = Array.from({ length: pos.count }, (_, i) => new Vector3().fromBufferAttribute(pos, i))
  afterAll(() => stage.dispose())

  function ride(s: number) {
    const { x, z } = course.at(s)
    stage.update(x, z, s / 8)
  }

  // Peaks of DOM1 minus DGM1, Land NRW, in metres above the garden.
  it.each([
    ['Zeder', 9512, 24.6, 13.5],
    ['dunkler Nadelbaum', 9536.4, 24.7, 16.7],
    ['Nadelbaum am Südende', 9587.6, 22.6, 15.6],
    ['heller Laubbaum', 9604.3, 19, 11.2],
  ])('%s reaches its surveyed height', (_name, s, d, height) => {
    const p = course.at(s)
    const x = p.x - p.dz * d,
      z = p.z + p.dx * d
    const near = points.filter((q) => Math.hypot(q.x - x, q.z - z) < 1.6)
    const top = Math.max(...near.map((q) => q.y)) - ground(x, z)
    expect(Math.abs(top - height)).toBeLessThan(0.9)
  })

  it('stays far outside the lane and every camera', () => {
    let lane = Infinity
    for (const p of points) lane = Math.min(lane, course.project(p).separation)
    expect(lane).toBeGreaterThan(13.5)
    let eye = Infinity
    for (let s = 9440; s <= 9660; s += 4)
      for (const view of ['chase', 'side', 'cockpit', 'wide'] as const) {
        const e = new Vector3().copy(rideCamera(course, s, view).eye)
        for (const p of points) eye = Math.min(eye, e.distanceToSquared(p))
      }
    if (process.env.STROM_REPORT) console.info({ lane, eye: Math.sqrt(eye) })
    expect(Math.sqrt(eye)).toBeGreaterThan(12)
  })

  // The bank hides the foot of the gardens. Count only what rises above it.
  it.each([9440, 9480, 9496, 9519, 9560])('shows above the bank in the chase view at %d m', (s) => {
    const { eye, target, fov } = rideCamera(course, s, 'chase')
    const camera = new PerspectiveCamera(fov, 16 / 9, 0.1, 1000)
    camera.position.copy(eye)
    camera.lookAt(new Vector3().copy(target))
    camera.updateMatrixWorld()
    const columns = new Map<number, [number, number]>()
    for (const p of points) {
      const q = p.clone().project(camera)
      if (Math.abs(q.x) > 1 || Math.abs(q.y) > 1 || q.z > 1) continue
      const n = Math.ceil(p.distanceTo(camera.position))
      let hidden = false
      for (let i = 1; i < n && !hidden; i++) {
        const r = camera.position.clone().lerp(p, i / n)
        hidden = r.y < ground(r.x, r.z)
      }
      if (hidden) continue
      const c = Math.floor((q.x + 1) * 60)
      const [low, high] = columns.get(c) ?? [1, -1]
      columns.set(c, [Math.min(low, q.y), Math.max(high, q.y)])
    }
    // Area of the silhouette by columns of 1/120 of the picture's width.
    const share = [...columns.values()].reduce((sum, [low, high]) => sum + (high - low) / 2, 0) / 120
    if (process.env.STROM_REPORT) console.info({ s, share })
    expect(share).toBeGreaterThan(s < 9450 ? 0.02 : 0.05)
  })

  it('costs one draw call around the site and nothing elsewhere on the lap', () => {
    const shown: number[] = [],
      shaded: number[] = []
    let last = 0
    const far = mesh.geometry.index!.count
    for (let s = 0; s < course.length; s += 5) {
      ride(s)
      if (!mesh.visible) continue
      shown.push(s)
      if (mesh.castShadow) shaded.push(s)
      last = Math.max(last, mesh.geometry.drawRange.count)
    }
    if (process.env.STROM_REPORT)
      console.info({
        shown: [shown[0], shown.at(-1)],
        shaded: [shaded[0], shaded.at(-1)],
        triangles: far / 3,
      })
    expect(last).toBe(far)
    expect(shown[0]).toBeGreaterThan(9100)
    expect(shown.at(-1)).toBeLessThan(10000)
    expect(shown.length).toBe((shown.at(-1)! - shown[0]) / 5 + 1)
    expect(shaded[0]).toBeGreaterThan(9400)
    expect(shaded.at(-1)).toBeLessThan(9720)
    ride(shown[0])
    expect(mesh.geometry.drawRange.count).toBeLessThan(far / 2)
  })

  it('keeps rounded unit normals on the crown cards', () => {
    const normal = mesh.geometry.getAttribute('normal')
    const n = new Vector3()
    for (let i = 0; i < normal.count; i++)
      expect(Math.abs(n.fromBufferAttribute(normal, i).length() - 1)).toBeLessThan(0.03)
  })
})
