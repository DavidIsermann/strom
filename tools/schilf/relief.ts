import { MathUtils, Mesh, type BufferGeometry, type Group } from 'three'
import { stride } from '../../src/schilf/growth'

type Root = { x: number; z: number; y: number; tile: number; h: number; reach: number }
type Sample = { q: Root; d: number; y: number }

/** Reconstruct the animated ground height beneath active clumps from the
 * actual indexed triangles, including the vertex shader's morph interval. */
export function probes(clumps: Float32Array[]) {
  const cells = new Map<number, Root[]>()
  function bin(x: number, z: number) {
    return Math.floor(x / 8) + 4096 * Math.floor(z / 8)
  }
  for (const data of clumps) {
    for (let i = 0; i < data.length; i += stride) {
      const x = data[i],
        z = data[i + 2]
      const key = bin(x, z)
      let cell = cells.get(key)
      if (!cell) cells.set(key, (cell = []))
      cell.push({ x, z, y: data[i + 1], h: data[i + 3], tile: data[i + 8], reach: data[i + 11] })
    }
  }
  let exposed = 0,
    buried = 0,
    pad = -Infinity,
    checks = 0
  let airAt: Sample | undefined, lowAt: Sample | undefined
  function measure(root: Group, eye: { x: number; z: number }) {
    for (const page of root.children) {
      if (!(page instanceof Mesh)) throw Error('Missing terrain geometry')
      const g: BufferGeometry = page.geometry
      const { start, count } = g.drawRange
      const p = g.attributes.position,
        m = g.attributes.havelMorph,
        indices = g.index!.array
      function height(i: number) {
        const r = m.getY(i)
        if (!r) return p.getY(i)
        const d = Math.hypot(p.getX(i) - eye.x, p.getZ(i) - eye.z)
        const t = MathUtils.smoothstep(d, r - 6 - Math.min(0.24 * r, 55), r - 6)
        return MathUtils.lerp(p.getY(i), 0.005 * m.getX(i), t)
      }
      for (let k = start; k < start + count; k += 3) {
        const a = indices[k],
          b = indices[k + 1],
          c = indices[k + 2]
        const x = p.getX(a),
          z = p.getZ(a)
        if (Math.abs(x - eye.x) > 200 || Math.abs(z - eye.z) > 200) continue
        const u = p.getX(b) - x,
          v = p.getZ(b) - z,
          w = p.getX(c) - x,
          t = p.getZ(c) - z
        const det = u * t - v * w
        for (let j = Math.floor((z + Math.min(0, v, t)) / 8); j <= (z + Math.max(0, v, t)) / 8; j++) {
          for (let i = Math.floor((x + Math.min(0, u, w)) / 8); i <= (x + Math.max(0, u, w)) / 8; i++) {
            const roots = cells.get(i + j * 4096)
            if (!roots) continue
            for (const q of roots) {
              const s = ((q.x - x) * t - (q.z - z) * w) / det
              const f = ((q.z - z) * u - (q.x - x) * v) / det
              if (s < 0 || f < 0 || s + f > 1) continue
              const d = Math.hypot(q.x - eye.x, q.z - eye.z)
              if (d >= q.reach) continue
              const y = (1 - s - f) * height(a) + s * height(b) + f * height(c)
              checks++
              if (q.tile === 4) {
                pad = Math.max(pad, y)
                continue
              }
              const gap = q.y - Math.max(0, y)
              if (gap > exposed) {
                exposed = gap
                airAt = { q, d, y }
              }
              const covered = (y - Math.max(0, q.y)) / q.h
              if (covered > buried) {
                buried = covered
                lowAt = { q, d, y }
              }
            }
          }
        }
      }
    }
  }
  return { measure, stats: () => ({ exposed, buried, checks, pad, airAt, lowAt }) }
}
