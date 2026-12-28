import {
  type DataArrayTexture,
  Frustum,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  type MeshLambertMaterial,
  PerspectiveCamera,
  ShaderLib,
  type Vector2,
  Vector3,
} from 'three'
import { describe, expect, it } from 'vitest'
import { circuits } from '../world/course'
import { rideCamera } from '../world/rideCamera'
import { court, courtSurface, openCourt, site } from './court'
import { landing } from './entrances'
import { Batch, Front, type Plot } from './geometry'
import { createWestend } from './index'
import { finishes, hydrangea, lantern, roses, spray, stone, thinning } from './material'
import plots from './plots.json'

const course = circuits.havel
const rows = plots as Plot[]
const flat = () => 24
function allowed(s: number) {
  return (s >= 16050 && s <= 19120) || (s >= 21020 && s <= 21920)
}

describe('Westend', () => {
  it('keeps the signed frontages on their streets and the openings out of the planting strips', () => {
    let doors = 0,
      drives = 0
    for (const row of rows) {
      const f = new Front(row, flat)
      for (const u of [0, f.length * 0.5, f.length]) {
        const [x, , z] = f.point(u, 0, 0)
        const { distance, separation } = course.project({ x, z })
        expect(allowed(distance)).toBe(true)
        expect(separation).toBeGreaterThan(5)
        const p = course.at(distance)
        expect(Math.sign((z - p.z) * p.dx - (x - p.x) * p.dz)).toBe(row[2])
      }
      for (const [mid, width, depth, left, right, sill] of row[8]) {
        for (const [l, r] of row[7])
          expect(Math.min(r, mid + width / 2) - Math.max(l, mid - width / 2)).toBeLessThanOrEqual(1)
        if (sill < 0) continue
        expect(Math.min(left, right)).toBeGreaterThan(40)
        if (sill > 0) {
          doors++
          expect(depth).toBeGreaterThan(64)
        } else {
          drives++
          expect(depth).toBeGreaterThan(500)
          expect(width).toBeGreaterThan(265)
        }
      }
    }
    expect(doors).toBeGreaterThan(65)
    expect(drives).toBeGreaterThan(14)
  })

  it('keeps gates level, reserves the threshold and leaves an excessive cross slope open', () => {
    const plot: Plot = [17300, 2, 1, 0, 0, 1000, 0, [], []]
    const gate = [5, 1.42, 7, 1.6, 1.61, 24.3]
    const frame = new Front(plot, (x, z) => 24 + x * 0.06 + z * 0.035)
    const door = landing(frame, gate)
    expect(door.open).toBe(false)
    expect(door.walk[0].y).toBe(door.level)
    expect(door.yR).toBeGreaterThan(door.yL)
    for (const x of [door.l, door.u, door.r]) {
      expect(door.level).toBeGreaterThan(frame.floor(x))
    }
    expect(landing(new Front(plot, (x) => x * 0.76), gate).open).toBe(true)
    expect(landing(frame, [5, 1.56, 0, 0, 0, -1]).open).toBe(true)
  })

  it('interpolates the actual kerb and reaches a raised front step on the fallback relief', () => {
    const row: Plot = [17300, 2, 1, 0, 0, 1000, 0, [], []]
    const ground = (x: number, z: number) => (z < -1 && x > 4 && x < 6 ? 23.55 : 24)
    const edge = [3.5, -1.6, 6.5, -1.6]
    const gate = [5, 1.42, 8, 1.6, 1.6, 26, 0, ...edge, ...edge]
    const entry = landing(new Front(row, ground), gate)
    expect(entry.open).toBe(false)
    expect(entry.yL).toBeCloseTo(24.236, 3)
    expect(entry.yR).toBeCloseTo(entry.yL, 3)
    expect(entry.walk.at(-1)?.y).toBeCloseTo(25.7, 3)
    const short = landing(new Front(row, flat), [5, 1.22, 1.79, 0.77, 0.77, 25.44])
    expect(short.open).toBe(false)
    expect(short.walk.at(-1)?.y).toBeCloseTo(25.244, 3)
    expect(short.walk[1].v - short.walk[0].v).toBeGreaterThan(0.24)
    for (let i = 1; i < entry.walk.length; i++) {
      expect(entry.walk[i].y - entry.walk[i - 1].y).toBeLessThan(0.18)
    }
  })

  it('leads the surveyed kerb crossing to both garages and keeps the walk at the gable free', () => {
    const row = rows.find((r) => r[0] === site)!
    const plan = openCourt({ beds: row[7], gates: row[8] })
    // Only the invented driveway goes. Its replacement is built separately.
    expect(row[8].filter((g) => g[5] === 0)).toHaveLength(1)
    expect(plan.gates.some((g) => g[5] === 0)).toBe(false)
    expect(plan.gates).toHaveLength(row[8].length)
    const walk = plan.gates.at(-1)!
    for (const [l, r] of plan.beds) {
      expect(r).toBeGreaterThan(l)
      for (const [mid, width] of plan.gates)
        expect(Math.min(r, mid + width / 2) - Math.max(l, mid - width / 2)).toBeLessThanOrEqual(1)
      // Drive with both piers, from the fence line to the first beds.
      expect(r <= 5340 || l >= 5825).toBe(true)
    }
    // Rises 1.1 m from the sidewalk to the forecourt, as the DGM1 does.
    for (const ground of [
      () => 36,
      (_: number, z: number) => 35 + Math.min(1.1, (-1861.4 - z) * -0.09),
    ]) {
      const f = new Front(row, ground)
      const cells = courtSurface(f)
      const [front, end] = [cells[0], cells.at(-1)!]
      expect(front[0][0]).toBeCloseTo(53.75, 2)
      expect(end.at(-1)![0] - end[0][0]).toBeGreaterThan(6.5)
      for (const [u, y, v] of front) expect(y).toBeCloseTo(f.floor(u, v) + 0.236, 1)
      for (let i = 1; i < cells.length; i++)
        for (let j = 0; j < cells[i].length; j++) {
          const [u, y, v] = cells[i][j],
            [, below, near] = cells[i - 1][j]
          expect(y - f.floor(u, v)).toBeGreaterThan(0.05)
          expect(Math.abs(y - below) / (v - near)).toBeLessThan(0.18)
          expect(u).toBeLessThan((walk[0] - walk[1] / 2) / 100)
        }
      expect(
        landing(
          f,
          walk.map((n) => n * 0.01),
        ).open,
      ).toBe(false)
    }
  })

  it('stays behind the sidewalk, outside the rider’s space and within one small local detail', () => {
    const f = new Front(
      rows.find((r) => r[0] === site)!,
      flat,
    )
    const body = new Batch(),
      close = new Batch()
    body.start(f, 60)
    close.start(f, 60)
    court({ kind: 2, seed: 1, body, close, f })
    body.end()
    close.end()
    const root = new Group()
    const material = new MeshBasicMaterial(),
      depth = new MeshDepthMaterial()
    const parts = [
      body.build(root, material, depth, 141, true),
      close.build(root, material, depth, 54, false),
    ]
    let triangles = 0
    for (const mesh of root.children as Mesh[]) {
      const p = mesh.geometry.attributes.position
      triangles += mesh.geometry.index!.count / 3
      let nearest = Infinity
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i),
          z = p.getZ(i)
        const { distance, separation } = course.project({ x, z })
        nearest = Math.min(nearest, separation)
        expect(distance).toBeGreaterThan(17465)
        expect(distance).toBeLessThan(17500)
      }
      // The chase camera and its side view stay left of the line, the
      // rider's reserved space ends at 0.85 m, the street scene at 8.3 m.
      expect(nearest).toBeGreaterThan(8.3)
    }
    expect(triangles).toBeGreaterThan(800)
    expect(triangles).toBeLessThan(3200)
    for (const part of parts) part.dispose()
    material.dispose()
    depth.dispose()
  })

  it('stays under the draw budget, skips the start and releases shared resources once', () => {
    const stage = createWestend(course, flat)
    new Group().add(stage.root)
    const meshes = stage.root.children as Mesh[]
    expect(stage.root.visible).toBe(false)
    let triangles = 0,
      peak = 0,
      draws = 0,
      disposed = 0
    for (const mesh of meshes) {
      const { geometry: g } = mesh
      expect(g.index).toBeTruthy()
      expect(g.attributes.position.count).toBe(g.attributes.finish.count)
      expect(g.attributes.position.array.every(Number.isFinite)).toBe(true)
      expect(g.attributes.finish.array.every((n) => n >= 0 && n <= lantern)).toBe(true)
      g.addEventListener('dispose', () => disposed++)
    }
    for (let s = 0; s < course.length; s += 4) {
      const p = course.position(s)
      stage.update(p.x, p.z, s / 8)
      if (!stage.root.visible) continue
      const active = meshes.filter((m) => m.visible)
      draws = Math.max(draws, active.length)
      triangles = active.reduce((a, m) => a + m.geometry.drawRange.count / 3, 0)
      peak = Math.max(peak, triangles)
      if (s < 15600 || (s > 19300 && s < 20800)) throw Error('Unexpected garden at ' + s)
    }
    expect(peak).toBeGreaterThan(4000)
    expect(peak).toBeLessThanOrEqual(32000)
    expect(draws).toBeLessThanOrEqual(5)
    stage.setDusk?.(true)
    stage.setDusk?.(false)
    stage.dispose()
    stage.dispose()
    expect(disposed).toBe(2)
    expect(stage.root.parent).toBeNull()
    expect(stage.root.children).toHaveLength(0)
  }, 30000)

  it('adds and drops details only where every riding camera has already thinned them out', () => {
    const stage = createWestend(course, flat)
    const { geometry } = stage.root.children[1] as Mesh
    const { position } = geometry.attributes
    const camera = new PerspectiveCamera(50, 16 / 9, 0.12, 4250)
    const view = new Frustum(),
      m = new Matrix4(),
      v = new Vector3()
    let before = [0, 0],
      switches = 0,
      nearest = Infinity
    for (let s = 16000; s < 21990; s += 0.5) {
      const p = course.at(s, 3.8)
      stage.update(p.x, p.z, 0)
      const { start, count } = geometry.drawRange
      const now = stage.root.visible && stage.root.children[1].visible ? [start, start + count] : [0, 0]
      if (now[0] === before[0] && now[1] === before[1]) continue
      switches++
      for (const name of ['chase', 'side', 'wide', 'cockpit'] as const) {
        const { eye, target, fov } = rideCamera(course, s, name)
        camera.position.copy(eye)
        // Some room for the widened shot on slopes.
        camera.fov = fov + 4
        camera.updateProjectionMatrix()
        camera.lookAt(v.copy(target))
        camera.updateMatrixWorld()
        view.setFromProjectionMatrix(
          m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
        )
        for (const [a, b] of [
          [now, before],
          [before, now],
        ])
          for (let i = a[0]; i < a[1]; i++) {
            if (i >= b[0] && i < b[1]) continue
            v.fromBufferAttribute(position, geometry.index!.getX(i))
            if (view.containsPoint(v)) nearest = Math.min(nearest, v.distanceTo(camera.position))
          }
      }
      before = now
    }
    expect(switches).toBeGreaterThan(300)
    expect(nearest).toBeGreaterThan(thinning[1])
    stage.dispose()
  }, 30000)

  it('thins out twig by twig, without a jump and without touching the large forms', () => {
    const surface = finishes()
    const compile = (material: MeshLambertMaterial) => {
      const { vertexShader, fragmentShader } = ShaderLib.lambert
      const shader = { uniforms: {}, vertexShader, fragmentShader } as Parameters<
        MeshLambertMaterial['onBeforeCompile']
      >[0]
      material.onBeforeCompile(shader, {} as Parameters<typeof material.onBeforeCompile>[1])
      return shader
    }
    const near = compile(surface.detail),
      large = compile(surface.material)
    expect(near.vertexShader).toContain('gone=1.05*smoothstep')
    expect(near.fragmentShader).toContain('pattern.b<gone*pattern.a) discard')
    expect(near.vertexShader).toBe(large.vertexShader)
    expect((near.uniforms.westendThinning.value as Vector2).toArray()).toEqual([...thinning])
    expect((large.uniforms.westendThinning.value as Vector2).x).toBeGreaterThan(4250)

    const { data, width } = (near.uniforms.westendMap.value as DataArrayTexture).image as {
      data: Uint8Array
      width: number
    }
    // At 40 to 50 m a card shows the third mip level. Average like the GPU.
    const n = width / 8
    for (const layer of [stone, spray, roses, hydrangea]) {
      const cells: number[] = []
      for (let i = 0; i < n * n; i++) {
        let order = 0,
          alpha = 0
        for (let j = 0; j < 64; j++) {
          const x = (i % n) * 8 + (j % 8),
            y = Math.floor(i / n) * 8 + (j >> 3)
          const k = 4 * ((layer * width + y) * width + x)
          order += data[k + 2]
          alpha += data[k + 3]
        }
        if (alpha >= 0.32 * 64 * 255) cells.push(order / alpha)
      }
      const left = (d: number) => {
        const t = Math.min(1, Math.max(0, (d - thinning[0]) / (thinning[1] - thinning[0])))
        const gone = 1.05 * t * t * (3 - 2 * t)
        return cells.filter((c) => c >= gone).length / cells.length
      }
      expect(left(thinning[0])).toBe(1)
      expect(left(thinning[1])).toBe(0)
      expect(left(45.5)).toBeGreaterThan(0.25)
      expect(left(45.5)).toBeLessThan(0.65)
      // 17 cm are one frame at 36 km/h.
      for (let d = thinning[0]; d < thinning[1]; d += 0.17)
        expect(left(d) - left(d + 0.17)).toBeLessThan(0.09)
    }
    surface.dispose()
  })
})
