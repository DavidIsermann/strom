import { Mesh, Vector3, type Object3D } from 'three'
import { mix, type Path, type XYZ } from '../../src/world/path'

interface Intrusion {
  from: number
  to: number
  peak: number
  height: number
}

// Diagnose burial by the actual terrain triangles. The rendered fallback
// interpolates between widely spaced river offsets, so ground(x,z) is NOT
// the height of the mesh. Restrict its affine height to every path edge.
export function buried(path: Path, terrain: Object3D, threshold: number) {
  const edges = path.points.slice(0, path.distances.length - 1).map((a, i) => ({
    a,
    b: path.points[(i + 1) % path.points.length],
    from: path.distances[i],
    to: path.distances[i + 1],
  }))
  const bins = new Map<number, typeof edges>()
  const cell = (z: number) => Math.floor(z / 16)
  for (const e of edges) {
    for (let i = cell(Math.min(e.a.z, e.b.z)); i <= cell(Math.max(e.a.z, e.b.z)); i++) {
      const row = bins.get(i)
      if (row) row.push(e)
      else bins.set(i, [e])
    }
  }
  const spans: Intrusion[] = []
  terrain.updateWorldMatrix(true, true)
  terrain.traverse((node) => {
    if (!(node instanceof Mesh)) return
    const { index, attributes } = node.geometry
    const vertex = (i: number, p: Vector3) =>
      p
        .fromBufferAttribute(attributes.position, index ? index.getX(i) : i)
        .applyMatrix4(node.matrixWorld)
    const a = new Vector3(),
      u = new Vector3(),
      v = new Vector3()
    let det: number
    function barycentric(p: XYZ) {
      const x = p.x - a.x,
        z = p.z - a.z
      const s = (v.z * x - v.x * z) / det,
        t = (u.x * z - u.z * x) / det
      return [s, t, 1 - s - t, a.y + s * u.y + t * v.y - p.y - threshold]
    }
    const count = index?.count ?? attributes.position.count
    for (let i = 0; i < count; i += 3) {
      vertex(i, a)
      vertex(i + 1, u)
      vertex(i + 2, v)
      const minX = Math.min(a.x, u.x, v.x),
        maxX = Math.max(a.x, u.x, v.x)
      const minZ = Math.min(a.z, u.z, v.z),
        maxZ = Math.max(a.z, u.z, v.z)
      const top = Math.max(a.y, u.y, v.y)
      u.sub(a)
      v.sub(a)
      det = u.x * v.z - u.z * v.x
      if (!det) continue
      for (let j = cell(minZ); j <= cell(maxZ); j++) {
        const row = bins.get(j)
        if (!row) continue
        for (const e of row) {
          if (
            Math.min(e.a.x, e.b.x) > maxX ||
            Math.max(e.a.x, e.b.x) < minX ||
            Math.min(e.a.z, e.b.z) > maxZ ||
            Math.max(e.a.z, e.b.z) < minZ ||
            Math.min(e.a.y, e.b.y) + threshold > top
          )
            continue
          const p = barycentric(e.a),
            q = barycentric(e.b)
          let lo = 0,
            hi = 1
          // All three barycentric weights and the height residual must be nonnegative.
          for (let k = 0; k < 4; k++) {
            if (p[k] < 0 && q[k] < 0) {
              hi = -1
              break
            }
            if (p[k] < 0) lo = Math.max(lo, p[k] / (p[k] - q[k]))
            if (q[k] < 0) hi = Math.min(hi, p[k] / (p[k] - q[k]))
          }
          if (hi < lo) continue
          const t = p[3] > q[3] ? lo : hi
          spans.push({
            from: mix(e.from, e.to, lo),
            to: mix(e.from, e.to, hi),
            peak: mix(e.from, e.to, t),
            height: mix(p[3], q[3], t) + threshold,
          })
        }
      }
    }
  })
  const runs: Intrusion[] = []
  for (const s of spans.sort((a, b) => a.from - b.from)) {
    const prev = runs.at(-1)
    if (!prev || s.from > prev.to + 1e-6) runs.push(s)
    else {
      prev.to = Math.max(prev.to, s.to)
      if (s.height > prev.height) {
        prev.peak = s.peak
        prev.height = s.height
      }
    }
  }
  return runs
}
