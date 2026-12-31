import * as T from 'three'
import { expect, it, vi } from 'vitest'
import { circuits } from '../world/course'
import { disposeGroup, StreetObjects } from '../world/geometry'
import { offset, Path } from '../world/path'
import { lights } from './lake-crossings.json'
import { createField } from './lakeField'
import grid from './lake-relief.json'
import { streets } from './lake-sites.json'
import { water } from './lakes.json'
import { lakeGeometry } from './lakes'
import { lakeSigns, signposts } from './signs'

const course = circuits.seentour
const roads = streets.map(([width, ...points]) => {
  const nodes = []
  for (let i = 0; i < points.length; i += 2)
    nodes.push({ x: points[i] / 10, z: points[i + 1] / 10, y: 0 })
  return { axis: new Path(nodes, false), width }
})

it('puts lamp posts and the full width of every PB 1 sign on dry ground clear of side streets', () => {
  const { geo } = lakeGeometry(water)
  const lakes = new T.Mesh(geo, new T.MeshBasicMaterial())
  const ray = new T.Raycaster(new T.Vector3(), new T.Vector3(0, -1, 0))
  function check(m: number, right: number) {
    const p = offset(course.at(m), right)
    const room = Math.min(...roads.map(({ axis, width }) => axis.project(p).separation - width / 2))
    expect(room, 'side road at ' + m).toBeGreaterThan(0.5)
    ray.ray.origin.set(p.x, 100, p.z)
    expect(ray.intersectObject(lakes), 'water at ' + m).toHaveLength(0)
  }
  try {
    expect(lights).toHaveLength(104)
    for (const [m, decimetres] of lights) check(m, decimetres / 10)
    for (const [m, , kind, right = 6.45] of lakeSigns) {
      const half = kind === 'place' ? 1.52 : 1.225
      for (const r of [-half, 0, half]) check(m, right + r)
    }
  } finally {
    lakes.material.dispose()
    geo.dispose()
  }
})

it('keeps the posts behind the lettering when approaching a sign', () => {
  const root = new T.Group()
  const objects = new StreetObjects()
  const field = createField(course, grid, water)
  const context = new Proxy({}, { get: () => () => {} })
  vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) })
  try {
    signposts(root, objects, course, field)
    objects.build(root, new T.MeshStandardMaterial())
    root.updateMatrixWorld(true)
    const ray = new T.Raycaster()
    for (const [m, name, , right = 6.45] of lakeSigns) {
      const p = course.at(m)
      const q = offset(p, right)
      ray.ray.direction.set(p.dx, 0, p.dz)
      ray.ray.origin.set(q.x, field.ground(q.x, q.z) + 2.54, q.z).sub(ray.ray.direction)
      expect(ray.intersectObject(root)[0]?.object.name, name + ' at ' + m).toBe(name)
    }
  } finally {
    vi.unstubAllGlobals()
    disposeGroup(root)
  }
})
