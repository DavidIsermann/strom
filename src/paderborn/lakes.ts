import * as T from 'three'
import { waterSurface } from '../world/water'
import type { Lake } from './shore'

/** One indexed mesh across all levels, with the islands cut out. Earcut's
 * winding in the XZ plane is reversed so the normals point up. */
export function lakeGeometry(water: Lake[]) {
  const vertices: number[] = [],
    indices: number[] = []
  const basins: { x: number; z: number; waterLine: number }[][] = []
  for (const { level, rings } of water) {
    const [rim, ...holes] = rings.map((points) => {
      const ring: T.Vector2[] = []
      for (let i = 0; i < points.length; i += 2)
        ring.push(new T.Vector2(points[i] / 10, points[i + 1] / 10))
      return ring
    })
    const triangles = T.ShapeUtils.triangulateShape(rim, holes)
    const start = vertices.length / 3
    for (const [a, b, c] of triangles) indices.push(a + start, c + start, b + start)
    for (const ring of [rim, ...holes]) {
      const shore = ring.map((p) => ({ x: p.x, z: p.y, waterLine: level / 10 }))
      basins.push(shore)
      for (const p of shore) vertices.push(p.x, p.waterLine, p.z)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.computeVertexNormals()
  const last = new T.Vector3(Infinity, Infinity, Infinity)
  let level = 0
  function levelAt(eye: T.Vector3) {
    if (last.distanceToSquared(eye) < 4) return level
    last.copy(eye)
    let nearest = Infinity
    for (const ring of basins) {
      let a = ring[ring.length - 1]
      for (const b of ring) {
        const dx = b.x - a.x,
          dz = b.z - a.z
        const u = eye.x - a.x,
          v = eye.z - a.z
        const t = T.MathUtils.clamp((dx * u + dz * v) / (dx * dx + dz * dz || 1), 0, 1)
        const gap = (u - t * dx) ** 2 + (v - t * dz) ** 2
        if (gap < nearest) {
          nearest = gap
          level = b.waterLine
        }
        a = b
      }
    }
    return level
  }
  return { geo, basins, levelAt }
}

export function lakeSurfaces(water: Lake[], sun = new T.Vector3(0, 1, 0), quality?: () => string) {
  const mesh = lakeGeometry(water)
  const surface = waterSurface(sun, mesh.geo, mesh)
  surface.root.name = 'Paderborn · Seen, Lippe und Pader'
  return {
    ...surface,
    update(_x: number, _z: number, seconds: number) {
      const setting = quality?.()
      surface.update(seconds, setting === 'high' ? 1 : setting === 'eco' ? 5 : 3)
    },
  }
}
