import * as T from 'three'
import { clamp, offset, type Path, type Section } from '../world/path'
import type { Ground } from './pavement'

/** The parcels interpolate between ground samples up to 3.45 m apart. Read their
 * actual triangles, excluding the paint and tree wells in the close range.
 * Store only offsets into the existing tile buffers. */
export function pavementHeight(
  root: T.Group,
  bays: readonly { at: Section }[],
  lanes: readonly { path: Path; r: number; start: number; length: number }[],
) {
  const tiles = root.children.filter(
    (m): m is T.Mesh => m instanceof T.Mesh && m.name === 'Eichkamp · Straßenraum',
  )
  const bins = new Map<number, number[]>()
  const cell = (x: number) => Math.floor(x / 4)
  // Reserve only cells near a lane or an occupied bay. A 4 m margin
  // covers both the half-diagonal of a wheelbase and the sampling step.
  function reserve(x: number, z: number) {
    for (let i = cell(x) - 1; i <= cell(x) + 1; i++)
      for (let j = cell(z) - 1; j <= cell(z) + 1; j++) bins.set(i * 65536 + j, [])
  }
  for (const { at } of bays) reserve(at.x, at.z)
  for (const { path, r, start, length } of lanes) {
    for (let d = 0; d < length + 4; d += 4) {
      const p = offset(path.at(start + Math.min(length, d), 5), r)
      reserve(p.x, p.z)
    }
  }
  for (const [id, { geometry }] of tiles.entries()) {
    const p = geometry.attributes.position
    const index = geometry.index!
    for (let i = 0; i < geometry.userData.distantCount; i += 3) {
      const a = index.getX(i),
        b = index.getX(i + 1),
        c = index.getX(i + 2)
      const l = cell(Math.min(p.getX(a), p.getX(b), p.getX(c)))
      const r = cell(Math.max(p.getX(a), p.getX(b), p.getX(c)))
      const lo = cell(Math.min(p.getZ(a), p.getZ(b), p.getZ(c)))
      const hi = cell(Math.max(p.getZ(a), p.getZ(b), p.getZ(c)))
      for (let u = l; u <= r; u++)
        for (let v = lo; v <= hi; v++) {
          bins.get(u * 65536 + v)?.push(id, i)
        }
    }
  }
  return (x: number, z: number, level: Ground) => {
    const bin = bins.get(cell(x) * 65536 + cell(z))
    if (!bin) return level(x, z)
    let height: number | undefined
    for (let i = 0; i < bin.length; i += 2) {
      const g = tiles[bin[i]].geometry
      const p = g.attributes.position
      const idx = g.index!,
        j = bin[i + 1]
      const a = idx.getX(j),
        b = idx.getX(j + 1),
        c = idx.getX(j + 2)
      const ax = p.getX(a),
        az = p.getZ(a)
      const bx = p.getX(b) - ax,
        bz = p.getZ(b) - az,
        cx = p.getX(c) - ax,
        cz = p.getZ(c) - az
      const det = bx * cz - bz * cx
      if (Math.abs(det) < 1e-8) continue
      const u = ((x - ax) * cz - (z - az) * cx) / det
      if (u < 0 || u > 1) continue
      const v = ((z - az) * bx - (x - ax) * bz) / det
      if (v < 0 || u + v > 1) continue
      const h = p.getY(a) * (1 - u - v) + p.getY(b) * u + p.getY(c) * v
      // At grade separations stay on the deck nearest the route height.
      if (height === undefined) height = h
      else {
        const y = level(x, z)
        if (Math.abs(h - y) < Math.abs(height - y)) height = h
      }
    }
    return height ?? level(x, z)
  }
}

export function suspension() {
  return { matrix: new T.Matrix4(), travel: new T.Vector4(), shadow: new T.Matrix4() }
}
export type Suspension = ReturnType<typeof suspension>

/** Right, up, rear. Keep the deck pitch but let the springs absorb some of
 * the high crossfall of the bays. Each tyre independently follows its patch. */
export function settle(
  p: Section,
  level: Ground,
  surface: ReturnType<typeof pavementHeight>,
  { track, axle }: { track: number; axle: number },
  car: Suspension,
) {
  const y = (r: number, f: number) =>
    surface(p.x - p.dz * r + p.dx * f, p.z + p.dx * r + p.dz * f, level)
  const a = y(-track, -axle),
    b = y(track, -axle),
    c = y(track, axle),
    d = y(-track, axle)
  const h = (a + b + c + d) * 0.25
  const pitch = (c + d - a - b) / (4 * axle)
  const bank = (b + c - a - d) / (4 * track)
  const roll = bank - clamp(bank * 0.69, -0.056 / track, 0.056 / track)
  car.matrix.set(
    -p.dz,
    p.dz * roll - p.dx * pitch,
    -p.dx,
    p.x,
    roll,
    1,
    -pitch,
    h,
    p.dx,
    -p.dx * roll - p.dz * pitch,
    -p.dz,
    p.z,
    0,
    0,
    0,
    1,
  )
  const rise = pitch * axle,
    lean = roll * track
  car.travel.set(a - h + rise + lean, b - h + rise - lean, c - h - rise - lean, d - h - rise + lean)
  car.shadow.set(
    -p.dz * track,
    0,
    -p.dx * axle,
    p.x,
    bank * track,
    1,
    -rise,
    h + 0.021,
    p.dx * track,
    0,
    -p.dz * axle,
    p.z,
    0,
    0,
    0,
    1,
  )
  return car
}

/** One alpha blended draw. The centres of the tyre marks are the four
 * corners of the unit square in the fitted road plane. */
export function contactShadow(capacity: number) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  function patch(cx: number, cz: number, width: number, length: number, strength: number) {
    const base = positions.length / 3
    for (const scale of [0.52, 1]) {
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6
        const round = (x: number) => Math.sign(x) * Math.sqrt(Math.abs(x))
        positions.push(
          cx + scale * width * round(Math.cos(a)),
          0,
          cz + scale * length * round(Math.sin(a)),
        )
        colors.push(0.004, 0.006, 0.009, scale === 1 ? 0 : strength)
        const j = base + i,
          k = base + ((i + 1) % 12)
        if (scale === 1) indices.push(j, k, k + 12, j, k + 12, j + 12)
        else if (i > 1) indices.push(base, j, j - 1)
      }
    }
  }
  patch(0, 0, 1.31, 1.62, 0.76)
  for (const s of [-1, 1]) for (const f of [-1, 1]) patch(s, f, 0.31, 0.29, 0.85)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 4))
  geometry.setIndex(indices)
  const m = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  const mesh = new T.InstancedMesh(geometry, m, capacity)
  mesh.name = 'Eichkamp · Reifenaufstand'
  mesh.frustumCulled = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.count = 0
  return mesh
}
