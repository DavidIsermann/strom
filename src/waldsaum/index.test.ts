import { describe, expect, it } from 'vitest'
import { DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3, type Material } from 'three'
import { Builder } from '../kaiserswerth/fabric'
import { flight } from './furniture'
import { Path } from '../world/path'
import { circuits, type Circuit } from '../world/course'
import { createWaldsaum, exclusions } from './index'
import { pavement } from './schildhorn'
import { posts } from './schildhornSurvey'
import { arms, places, stairs } from './sites'
import { rows, Tracks } from './tracks'
import type { Arm } from './types'

const straight = new Path(
  [
    { x: 0, y: 8, z: 0 },
    { x: 22000, y: 8, z: 0 },
  ],
  false,
)
const ground = (x: number, z: number) => 7.78 + 0.007 * Math.abs(z) + 0.013 * Math.sin(x)

describe('Waldsaum', () => {
  it.each([1.65, -3.15, 1.7, -5.8])('joins the shoulder and buries the tail at offset %s', (edge) => {
    const side = Math.sign(edge)
    const lane: Arm = [
      123,
      400,
      edge,
      2.7,
      'soil',
      [400, edge],
      [393, edge + side * 7],
      [394, edge + side * 26],
    ]
    const strip = rows(straight, ground, lane)
    const mid = strip[0].length >> 1
    for (const p of strip[0]) {
      expect(p.y).toBeCloseTo(8 - 0.065, 6)
      expect(p.z).toBeCloseTo(edge - side * 0.16, 6)
    }
    const shoulder = strip[3][mid]
    expect(shoulder.z).toBeCloseTo(edge + side * 0.84)
    expect(shoulder.y).toBeGreaterThan(8 - 0.045)
    expect(shoulder.y).toBeLessThan(8)
    const centre = strip[strip.length >> 1][mid]
    expect(centre.y - ground(centre.x, centre.z)).toBeCloseTo(0.06)
    for (const p of strip.at(-1)!) expect(p.y).toBeLessThan(ground(p.x, p.z))
    const batch = new Tracks()
    batch.append(straight, ground, lane)
    const geometry = batch.build()
    const normal = geometry.getAttribute('normal')
    for (let i = 0; i < normal.count; i++) expect(normal.getY(i)).toBeGreaterThan(0)
    geometry.dispose()
  })

  it('reserves the actual trail centres, furniture and both flights for planting', () => {
    const protectedAt = (x: number, z: number) =>
      exclusions.some((c) => (x - c.x) ** 2 + (z - c.z) ** 2 <= (c.radius + 1.2 + 1.5) ** 2)
    for (const [, , , x, z] of places) expect(protectedAt(x, z)).toBe(true)
    for (const axis of [...arms.map(([, , , , , ...points]) => points), ...stairs]) {
      const line = new Path(
        axis.map(([x, z]) => ({ x, y: 0, z })),
        false,
      )
      for (const { x, z, distance } of line.sections(1)) {
        if (distance < line.length - 2) expect(protectedAt(x, z)).toBe(true)
      }
    }
  })

  it('keeps mapped landmarks, both banks of the junctions and the tower window', () => {
    expect(arms.filter(([way]) => way === 23105560).map((a) => Math.sign(a[2]))).toEqual([-1, 1])
    expect(places.find(([node]) => node === 4210841301)?.[1]).toBe('postbox')
    expect(places.find(([node]) => node === 5664751521)?.[1]).toBe('havelMap')
    const metres = [...arms.map((a) => a[1]), ...places.map((p) => p[2])]
    expect(metres.every((m) => m > 380 && m < 16132 && (m < 11150 || m > 11600))).toBe(true)
  })

  it('seats both edges and the corner landing on a steep bank', () => {
    const slope = (x: number, z: number) => 8 + 0.94 * x + 0.28 * z
    const builder = new Builder()
    flight(
      builder,
      slope,
      [
        [0, 0],
        [0, 12.5],
      ],
      true,
    )
    const { geometry } = builder.build()
    const stair = new Mesh(geometry, new MeshBasicMaterial({ side: DoubleSide }))
    const ray = new Raycaster(new Vector3(), new Vector3(0, 1, 0))
    for (const [x, z] of [
      [-0.78, 1.56],
      [-0.81, 10.22],
      [0.79, 4.59],
      [-0.79, 0.65],
      [-1.71, 0.56],
      [-3.13, -0.65],
    ]) {
      ray.ray.origin.set(x, 0, z)
      const hits = ray.intersectObject(stair)
      expect(hits.length).toBeGreaterThanOrEqual(2)
      expect(hits[0].point.y).toBeLessThan(slope(x, z))
      expect(hits.at(-1)!.point.y).toBeGreaterThan(slope(x, z))
    }
    geometry.dispose()
    stair.material.dispose()
  })

  it('opens the surveyed mouth at Schildhorn upwards and lights just this tile', () => {
    const stage = createWaldsaum(circuits.havel, () => 40)
    const lit = (stage.root.children as Mesh[]).filter(
      (m) => (m.material as Material).userData.roadLight !== undefined,
    )
    expect(lit.map((m) => m.name)).toEqual(['Waldsaum · Wege 13530', 'Waldsaum · Ausstattung 13530'])
    const rows = pavement(circuits.havel)
    const width = (row: { x: number; z: number }[]) =>
      Math.hypot(row[0].x - row.at(-1)!.x, row[0].z - row.at(-1)!.z)
    // From a wide trumpet at the road to a throat, then towards the bus stop.
    expect(width(rows[0])).toBeGreaterThan(30)
    expect(Math.min(...rows.map(width))).toBeCloseTo(5, 0)
    // One winding throughout, so no cell of the trumpet folds over.
    for (let j = 1; j < rows.length; j++)
      for (let i = 1; i < rows[j].length; i++) {
        const [a, b, c, d] = [rows[j - 1][i - 1], rows[j - 1][i], rows[j][i], rows[j][i - 1]]
        const area = (c.x - a.x) * (d.z - b.z) - (c.z - a.z) * (d.x - b.x)
        expect(area).toBeLessThan(0)
      }
    expect(posts).toHaveLength(39)
    stage.dispose()
  })

  it('batches two materials and their lamplit pair, validates all atlas UVs, culls and releases each resource once', () => {
    const stage = createWaldsaum(straight as Circuit, ground)
    const scene = new Group()
    scene.add(stage.root)
    const meshes = stage.root.children as Mesh[]
    const materials = new Set(meshes.map((m) => m.material))
    expect(materials.size).toBe(4)
    const count = meshes.length
    let disposed = 0,
      bytes = 0,
      labels = 0
    for (const { geometry: g, material } of meshes) {
      expect(Array.isArray(material)).toBe(false)
      g.addEventListener('dispose', () => disposed++)
      bytes += g.index!.array.byteLength
      for (const a of Object.values(g.attributes)) {
        bytes += a.array.byteLength
        expect(a.array.every(Number.isFinite)).toBe(true)
      }
      const finish = g.getAttribute('finish'),
        uv = g.getAttribute('uv')
      if (!finish) continue
      for (let i = 0; i < finish.count; i++) {
        if (finish.getX(i) < 16) continue
        const u = uv.getX(i),
          v = uv.getY(i)
        if (u > 0 && u < 1 && v > 0 && v < 1) labels++
        else throw Error('UV außerhalb der Schildtafel')
      }
    }
    expect(bytes).toBeLessThan(4 * 1024 * 1024)
    expect(labels).toBeGreaterThan(650)
    for (const mat of materials)
      if (!Array.isArray(mat)) mat.addEventListener('dispose', () => disposed++)
    const [, , , x, z] = places[0]
    stage.update(x, z, 0)
    expect(stage.root.visible).toBe(true)
    stage.update(-50000, 50000, 0)
    expect(stage.root.visible).toBe(false)
    stage.dispose()
    stage.dispose()
    expect(scene.children).toHaveLength(0)
    expect(stage.root.children).toHaveLength(0)
    expect(disposed).toBe(count + 4)
  })
})
