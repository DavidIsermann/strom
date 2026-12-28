import { readFileSync } from 'node:fs'
import { Mesh, Raycaster, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { sections, spans } from '../../src/havel-course'
import { decode, sampler } from '../../src/havel-terrain/field'
import { refine } from '../../src/havel-terrain/lod'
import { fitRoad } from '../../src/havel-terrain/road'
import { createMesseWest } from '../../src/messewest'
import { column, doors, junction } from '../../src/messewest/grandstand'
import { circuits } from '../../src/world/course'

const course = circuits.havel
const down = new Vector3(0, -1, 0)

function build(ground: (x: number, z: number) => number) {
  const stage = createMesseWest(course, ground)
  stage.root.updateMatrixWorld(true)
  const mesh = stage.root.getObjectByName('AVUS-Tribüne') as Mesh
  return { stage, mesh }
}

describe('AVUS-Tribüne vom Messedamm', () => {
  it('follows the mapped bays, including the offset middle block', () => {
    expect(column(0)).toBe(120)
    expect(column(33)).toBeCloseTo(-11.6, 1)
    expect(column(39)).toBeCloseTo(-36.5, 1)
    expect(column(60)).toBeCloseTo(-120, 1)
    for (let k = 1; k <= 60; k++) expect(column(k - 1) - column(k)).toBeCloseTo(4.07, 0)
    expect(doors.map((d) => d.label).join(' ')).toBe('1 2 3 4 5 6 7 8 9 10 11 M M 12 13 14 15 16 17 18')
  })

  it('opens a deep arcade between columns on the approach from km 20.6', () => {
    const { stage, mesh } = build(() => 24)
    try {
      const ray = new Raycaster()
      for (const s of [20600, 20650, 20700, 20750]) {
        const p = course.at(s)
        stage.update(p.x, p.z, 0)
        const eye = mesh.worldToLocal(new Vector3(p.x, 25.67, p.z))
        const depths = Array.from({ length: 160 }, (_, i) => {
          // Aim at the front plane, 3.4 m up, in 25 cm steps from the tip.
          const target = new Vector3(119.9 - i * 0.25, 3.4, 5)
          ray.set(
            mesh.localToWorld(eye.clone()),
            target.sub(eye).normalize().transformDirection(mesh.matrixWorld),
          )
          const hit = ray.intersectObject(mesh)[0]
          return hit ? 5 - mesh.worldToLocal(hit.point.clone()).z : NaN
        })
        const face = depths.filter((d) => Math.abs(d) < 0.02).length
        const wall = depths.filter((d) => d > 3).length
        const reveal = depths.filter((d) => d > 0.02 && d < 0.7).length
        expect(face, `Stützen bei ${s}`).toBeGreaterThan(10)
        expect(reveal, `Laibungen bei ${s}`).toBeGreaterThan(5)
        expect(wall, `Rückwand bei ${s}`).toBeGreaterThan(50)
      }
    } finally {
      stage.dispose()
    }
  })

  it('keeps new details far from the ride and removes them at a distance', () => {
    const { stage, mesh } = build(() => 24)
    try {
      const position = mesh.geometry.getAttribute('position')
      const p = new Vector3()
      let nearest = Infinity
      for (let i = 0; i < position.count; i++) {
        p.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
        nearest = Math.min(nearest, course.project(p).separation)
      }
      // Chase and side cameras stay within 8 m of the riding line.
      expect(nearest).toBeGreaterThan(12)
      const total = mesh.geometry.index!.count / 3
      expect(total).toBeLessThan(4736)
      const count = (s: number) => {
        const q = course.at(s)
        stage.update(q.x, q.z, 0)
        return mesh.visible ? mesh.geometry.drawRange.count / 3 : 0
      }
      expect(count(20700)).toBe(total)
      expect(count(20520)).toBeGreaterThan(count(20380))
      expect(count(20520)).toBeLessThan(total)
      expect(count(20000)).toBe(0)
      expect(mesh.castShadow).toBe(false)
    } finally {
      stage.dispose()
    }
  })

  it.skipIf(!process.env.AVUS_DGM)(
    'drapes the Messedamm over the actual terrain',
    async () => {
      const stream = new Response(new Uint8Array(readFileSync(process.env.AVUS_DGM!))).body!
      const field = await decode(stream.pipeThrough(new DecompressionStream('gzip')))
      fitRoad(field, { points: course.points, distances: course.distances, sections, spans })
      refine(field)
      const ground = sampler(field)
      const { stage, mesh } = build(ground)
      try {
        mesh.geometry.setDrawRange(0, Infinity)
        const ray = new Raycaster()
        ray.far = 3
        let low = Infinity,
          high = -Infinity
        for (let u = -120; u < 126; u += 5.3)
          for (let v = 5.2; v < 27.8; v += 1.13) {
            if (u > junction(v) - 1) continue
            const p = mesh.localToWorld(new Vector3(u, 0, v))
            const y = ground(p.x, p.z)
            ray.set(p.setY(y + 2), down)
            const hit = ray.intersectObject(mesh)[0]
            expect(hit, `Lücke bei ${u.toFixed(1)}/${v.toFixed(1)}`).toBeDefined()
            low = Math.min(low, hit.point.y - y)
            high = Math.max(high, hit.point.y - y)
          }
        console.info('Messedamm über DGM1', low.toFixed(3), high.toFixed(3))
        expect(low).toBeGreaterThan(0.03)
        expect(high).toBeLessThan(0.45)
      } finally {
        stage.dispose()
      }
    },
    30_000,
  )
})
