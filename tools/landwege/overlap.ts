import { Box3, Triangle, Vector2, Vector3, type Mesh, type Object3D } from 'three'
import { clearance } from '../../src/nordstadt/clearance'
import { readTiles } from '../../src/nordstadt/tiles'
import { clearance as plantable, readSites } from '../../src/nordgruen/plan'
import * as geography from '../../src/long-course'

// Broad phase with boxes, then test the convex footprint including
// overhanging roofs, gutters and shutters. Only build hulls for actual
// candidates. Keep the plant exclusions square to err on the safe side.
function footprint(xyz: Float32Array) {
  const points: Vector2[] = []
  for (let i = 0; i < xyz.length; i += 3) points.push(new Vector2(xyz[i], xyz[i + 2]))
  points.sort((a, b) => a.x - b.x || a.y - b.y)
  function half() {
    const out: Vector2[] = []
    for (const c of points) {
      while (out.length >= 2) {
        const a = out.at(-2)!,
          b = out.at(-1)!
        if ((b.x - a.x) * (c.y - a.y) > (b.y - a.y) * (c.x - a.x)) break
        out.pop()
      }
      out.push(c)
    }
    out.pop()
    return out
  }
  const hull = half()
  points.reverse()
  return hull.concat(half())
}
function touches(triangle: Triangle, ring: Vector2[]) {
  const points = [triangle.a, triangle.b, triangle.c].map((p) => new Vector2(p.x, p.z))
  for (const polygon of [ring, points]) {
    let a = polygon.at(-1)!
    for (const b of polygon) {
      const axis = new Vector2(b.y - a.y, a.x - b.x)
      const u = ring.map((p) => axis.dot(p)),
        v = points.map((p) => axis.dot(p))
      if (Math.max(...u) < Math.min(...v) || Math.max(...v) < Math.min(...u)) return false
      a = b
    }
  }
  return true
}

export function overlap(root: Object3D, city: ArrayBuffer, plants: string[]) {
  const parts = new Map<Box3, Float32Array>()
  const hulls = new Map<Box3, Vector2[]>()
  function hit(box: Box3, triangle: Triangle) {
    const xyz = parts.get(box)
    if (!xyz) return true
    if (!hulls.has(box)) hulls.set(box, footprint(xyz))
    return touches(triangle, hulls.get(box)!)
  }
  const bins = new Map<number, Box3[]>()
  const labels = new Map<Box3, string>()
  const key = (x: number, z: number) => x * 65536 + z
  const cell = (x: number) => Math.floor(x / 12)
  function add(tag: string, box: Box3) {
    labels.set(box, tag)
    for (let i = cell(box.min.x); i <= cell(box.max.x); i++)
      for (let j = cell(box.min.z); j <= cell(box.max.z); j++) {
        const k = key(i, j)
        if (!bins.has(k)) bins.set(k, [])
        bins.get(k)!.push(box)
      }
  }
  const check = clearance(geography, [])
  const p = new Vector3()
  readTiles(
    city,
    () => 0,
    (...args) => {
      const [positions, , first, count, , , x, z] = args
      if (!check(...args)) return false
      const box = new Box3()
      for (let i = first; i < first + count; i++)
        box.expandByPoint(p.set(positions[3 * i], 0, positions[3 * i + 2]))
      parts.set(box, positions.slice(first * 3, (first + count) * 3))
      add('Nordstadt ' + x + ' ' + z, box)
      return false // no geometry needed after indexing
    },
  )
  const buildings = labels.size
  const allow = plantable(geography, [])
  for (const site of plants.flatMap(readSites)) {
    if (!allow(site)) continue
    const { x, z, kind } = site
    const r = kind === 'bush' ? 1.65 : 0.8
    add('Nordgrün ' + x + ' ' + z, new Box3(new Vector3(x - r, 0, z - r), new Vector3(x + r, 0, z + r)))
  }
  const hits = new Set<string>()
  const tri = new Triangle(),
    bounds = new Box3()
  for (const m of root.children as Mesh[]) {
    const g = m.geometry,
      points = g.getAttribute('position'),
      index = g.index!
    const surface = g.getAttribute('track')
    function point(v: Vector3, i: number) {
      v.fromBufferAttribute(points, index.getX(i))
      v.y = 0
    }
    for (let i = 0; i < index.count; i += 3) {
      // Soft contact shadows are allowed to reach neighbouring plots.
      if (surface && surface.getW(index.getX(i)) > 7.5) continue
      point(tri.a, i)
      point(tri.b, i + 1)
      point(tri.c, i + 2)
      bounds.makeEmpty().expandByPoint(tri.a).expandByPoint(tri.b).expandByPoint(tri.c)
      for (let a = cell(bounds.min.x); a <= cell(bounds.max.x); a++)
        for (let b = cell(bounds.min.z); b <= cell(bounds.max.z); b++)
          for (const box of bins.get(key(a, b)) ?? []) {
            if (box.intersectsBox(bounds) && box.intersectsTriangle(tri) && hit(box, tri))
              hits.add(m.name + ' / ' + labels.get(box))
          }
    }
  }
  return { buildings, plants: labels.size - buildings, overlap: [...hits] }
}
