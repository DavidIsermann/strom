import { Group, MeshStandardMaterial, Raycaster, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { offset, Path } from '../world/path'
import { buildingGround } from './buildingGround'
import { course, field } from './site.fixture'
import { streets } from './sites.json'
import { columns } from './terraces.json'
import { district } from './town'

it('keeps the entire support of each fitted vertex beyond eight metres', () => {
  let nearest = Infinity
  for (const [x, north, ...cm] of columns)
    for (let i = 0; i < cm.length; i++) {
      const z = north + 2 * i
      nearest = Math.min(nearest, course.project({ x, z }).separation)
      expect(field.ground(x, z)).toBeCloseTo(cm[i] / 100, 5)
    }
  expect(nearest - 2 * Math.SQRT2).toBeGreaterThan(8)
})

// Independent DGM1 probes, 25 cm past the start and every 16 m thereafter.
// Way distance increases against the riding direction at all three locations.
const runs = [
  { id: 1087, start: 584, end: 696, levels: [52.77, 52, 51.17, 50.28, 49.49, 48.6, 47.73] },
  { id: 1087, start: 84, end: 192, levels: [72.47, 72.05, 71.66, 71.22, 70.83, 70.39, 69.9] },
  { id: 52, start: 420, end: 532, levels: [26.45, 26.42, 26.37, 26.33, 26.26, 26.24, 26.2] },
]

it('carries both sides of the pavement along the surveyed climbs and the stadium terrace', async () => {
  const road = { root: new Group(), asphalt: new MeshStandardMaterial() }
  const town = await district(
    field,
    async () => {},
    { buildings: [], streets: [streets[1087], streets[52]] },
    road,
  )
  town.root.add(...road.root.children.slice())
  const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0))
  const ground = buildingGround(field)
  try {
    for (const { id, start, end, levels } of runs) {
      const [width, ...coords] = streets[id]
      const points = []
      for (let i = 0; i < coords.length; i += 2)
        points.push({ x: coords[i] / 10, z: coords[i + 1] / 10, y: 0 })
      const axis = new Path(points, false)
      for (const [i, y] of levels.entries()) {
        const { x, z } = axis.position(start + 0.25 + 16 * i)
        expect(Math.abs(ground(x, z) - y)).toBeLessThan(0.13)
      }
      const foot = width === 2
      const meshes = town.root.children.filter((o) => o.name === (foot ? 'Fußwege' : 'Nebenstraßen'))
      const edge: number[] = []
      let drop = 0
      for (let d = start; d <= end; d++) {
        const p = axis.at(d)
        const probe = (r: number) => {
          const q = offset(p, r)
          ray.ray.origin.set(q.x, 100, q.z)
          return ray.intersectObjects(meshes, false)[0]?.point.y
        }
        // Follow the actual upper edge, including the taper of the narrower B7 path.
        let inside = 0,
          outside = width
        for (let k = 0; k < 9; k++) {
          const r = (inside + outside) / 2
          if (probe(r) === undefined) outside = r
          else inside = r
        }
        expect(inside).toBeGreaterThan(0.05)
        const q = offset(p, inside)
        const right = probe(inside)
        expect(right, String(d)).toBeCloseTo(ground(q.x, q.z) + (foot ? 0.054 : 0.042), 3)
        const left = probe(0.1 - width / 2)
        expect(left).toBeDefined()
        edge.push(right)
        drop = Math.max(drop, Math.abs(right - left))
      }
      const kinks = edge.slice(2).map((v, i) => Math.abs(v - 2 * edge[i + 1] + edge[i]))
      expect(Math.max(...kinks)).toBeLessThan(0.05)
      expect(kinks.reduce((sum, k) => sum + k, 0) / kinks.length).toBeLessThan(0.015)
      expect(drop).toBeLessThan(foot ? 0.35 : 0.47)
    }
  } finally {
    town.dispose()
  }
}, 15000)
