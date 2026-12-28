import { InstancedMesh, Matrix4, Mesh, Vector3, type BufferGeometry, type Object3D } from 'three'
import type { Circuit } from '../world/course'
import type { XYZ } from '../world/path'
import { rideCamera, type CameraView } from '../world/rideCamera'
import type { Ground } from './navigation'

/** CPU sightlines for the tests. Not part of the app bundle.
 * A leaf card is a cut-out texture, so each one passes half of the light. */
export const leaf = 0.5
export const views = ['chase', 'wide', 'side', 'cockpit'] as const

type Box = { x0: number; x1: number; z0: number; z1: number }

/** World triangles of everything drawn between the eye and the target. */
export function occluders(roots: Object3D[], box: Box) {
  const solid: number[] = [],
    leaves: number[] = []
  const matrix = new Matrix4(),
    v = new Vector3()
  for (const root of roots) {
    root.updateWorldMatrix(true, true)
    root.traverseVisible((node) => {
      if (!(node instanceof Mesh) || !node.geometry.attributes.position) return
      const { position, detail, origin } = node.geometry.attributes
      // GPU-instanced herbs carry no CPU position. They are below the rays.
      if (origin) return
      const index = node.geometry.index
      const { start, count } = node.geometry.drawRange
      const end = Math.min(index?.count ?? position.count, start + count)
      const copies = node instanceof InstancedMesh ? node.count : 1
      const forest = node.name.startsWith('Grunewald ') && node instanceof InstancedMesh
      const sphere =
        node.geometry.boundingSphere ??
        (node.geometry.computeBoundingSphere(), node.geometry.boundingSphere!)
      for (let k = 0; k < copies; k++) {
        if (node instanceof InstancedMesh) {
          node.getMatrixAt(k, matrix)
          matrix.premultiply(node.matrixWorld)
        } else matrix.copy(node.matrixWorld)
        v.copy(sphere.center).applyMatrix4(matrix)
        const r = sphere.radius * matrix.getMaxScaleOnAxis()
        if (v.x + r < box.x0 || v.x - r > box.x1 || v.z + r < box.z0 || v.z - r > box.z1) continue
        // Transform each vertex once. Most instances share a few vertices.
        const e = matrix.elements,
          p = position.array,
          n = position.count
        const xyz = new Float32Array(3 * n)
        for (let i = 0; i < n; i++) {
          const x = p[3 * i],
            y = p[3 * i + 1],
            z = p[3 * i + 2]
          xyz[3 * i] = e[0] * x + e[4] * y + e[8] * z + e[12]
          xyz[3 * i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]
          xyz[3 * i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]
        }
        for (let i = start; i + 2 < end; i += 3) {
          const a = 3 * (index ? index.getX(i) : i),
            b = 3 * (index ? index.getX(i + 1) : i + 1),
            c = 3 * (index ? index.getX(i + 2) : i + 2)
          if (
            Math.max(xyz[a], xyz[b], xyz[c]) < box.x0 ||
            Math.min(xyz[a], xyz[b], xyz[c]) > box.x1 ||
            Math.max(xyz[a + 2], xyz[b + 2], xyz[c + 2]) < box.z0 ||
            Math.min(xyz[a + 2], xyz[b + 2], xyz[c + 2]) > box.z1
          )
            continue
          const target = forest && detail.getX(a / 3) >= 0 ? leaves : solid
          for (const j of [a, b, c]) target.push(xyz[j], xyz[j + 1], xyz[j + 2])
        }
      }
    })
  }
  return { solid: Float32Array.from(solid), leaves: Float32Array.from(leaves) }
}

function hits(tris: Float32Array, a: XYZ, b: XYZ, first: boolean) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z
  let n = 0
  for (let i = 0; i < tris.length; i += 9) {
    const ax = tris[i],
      ay = tris[i + 1],
      az = tris[i + 2]
    const ux = tris[i + 3] - ax,
      uy = tris[i + 4] - ay,
      uz = tris[i + 5] - az
    const vx = tris[i + 6] - ax,
      vy = tris[i + 7] - ay,
      vz = tris[i + 8] - az
    const px = dy * vz - dz * vy,
      py = dz * vx - dx * vz,
      pz = dx * vy - dy * vx
    const det = ux * px + uy * py + uz * pz
    if (Math.abs(det) < 1e-12) continue
    const sx = a.x - ax,
      sy = a.y - ay,
      sz = a.z - az
    const u = (sx * px + sy * py + sz * pz) / det
    if (u < 0 || u > 1) continue
    const qx = sy * uz - sz * uy,
      qy = sz * ux - sx * uz,
      qz = sx * uy - sy * ux
    const v = (dx * qx + dy * qy + dz * qz) / det
    if (v < 0 || u + v > 1) continue
    const t = (vx * qx + vy * qy + vz * qz) / det
    // Stop short of the target so that it does not hide itself.
    if (t > 1e-4 && t < 0.997) {
      if (first) return 1
      n++
    }
  }
  return n
}

export type Scene = ReturnType<typeof occluders>

/** Share of light arriving from b at a: 0 behind the hill, a wall or a trunk. */
export function open(scene: Scene, ground: Ground, a: XYZ, b: XYZ) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 2)
  for (let i = 1; i < n - 2; i++) {
    const t = i / n
    if (ground(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) > a.y + (b.y - a.y) * t) return 0
  }
  if (hits(scene.solid, a, b, true)) return 0
  return leaf ** hits(scene.leaves, a, b, false)
}

/** Camera of the ride for a 1920 × 1080 frame. */
export function lens(course: Circuit, metres: number, view: CameraView) {
  const { eye, target, fov } = rideCamera(course, metres, view)
  const forward = new Vector3(target.x - eye.x, target.y - eye.y, target.z - eye.z).normalize()
  const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize()
  const up = new Vector3().crossVectors(right, forward)
  return { eye, forward, right, up, focal: 540 / Math.tan((fov * Math.PI) / 360) }
}

/** What the lens sees of one mesh: a small depth buffer with one sample per
 * step × step pixels. Each sample carries its world position and the
 * orientation of the nearest triangle. Only the mesh hides itself here. */
export function silhouette(geometry: BufferGeometry, cam: ReturnType<typeof lens>, step: number) {
  const { eye, forward: f, right: r, up: u, focal } = cam
  const w = Math.floor(1920 / step),
    h = Math.floor(1080 / step)
  const depth = new Float64Array(w * h),
    facing = new Int8Array(w * h)
  const p = geometry.attributes.position.array,
    index = geometry.index!.array
  const s = new Float64Array(p.length)
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] - eye.x,
      y = p[i + 1] - eye.y,
      z = p[i + 2] - eye.z
    const d = x * f.x + y * f.y + z * f.z
    s[i] = (960 + (focal * (x * r.x + y * r.y + z * r.z)) / d) / step - 0.5
    s[i + 1] = (540 - (focal * (x * u.x + y * u.y + z * u.z)) / d) / step - 0.5
    s[i + 2] = d
  }
  const last = Math.min(index.length, geometry.drawRange.start + geometry.drawRange.count)
  for (let t = geometry.drawRange.start; t < last; t += 3) {
    const a = index[t] * 3,
      b = index[t + 1] * 3,
      c = index[t + 2] * 3
    if (Math.min(s[a + 2], s[b + 2], s[c + 2]) < 0.5) continue
    const area = (s[b] - s[a]) * (s[c + 1] - s[a + 1]) - (s[b + 1] - s[a + 1]) * (s[c] - s[a])
    if (Math.abs(area) < 1e-9) continue
    const x1 = Math.min(w - 1, Math.floor(Math.max(s[a], s[b], s[c])))
    const y1 = Math.min(h - 1, Math.floor(Math.max(s[a + 1], s[b + 1], s[c + 1])))
    for (let y = Math.max(0, Math.ceil(Math.min(s[a + 1], s[b + 1], s[c + 1]))); y <= y1; y++) {
      for (let x = Math.max(0, Math.ceil(Math.min(s[a], s[b], s[c]))); x <= x1; x++) {
        const i = ((s[b] - x) * (s[c + 1] - y) - (s[b + 1] - y) * (s[c] - x)) / area
        const j = ((s[c] - x) * (s[a + 1] - y) - (s[c + 1] - y) * (s[a] - x)) / area
        if (i < 0 || j < 0 || i + j > 1) continue
        const near = i / s[a + 2] + j / s[b + 2] + (1 - i - j) / s[c + 2]
        if (near <= depth[y * w + x]) continue
        depth[y * w + x] = near
        facing[y * w + x] = area < 0 ? 1 : -1
      }
    }
  }
  const samples: (XYZ & { front: boolean })[] = []
  for (let i = 0; i < depth.length; i++) {
    if (!depth[i]) continue
    const d = 1 / depth[i]
    const a = (((i % w) + 0.5) * step - 960) * (d / focal),
      b = (540 - (Math.floor(i / w) + 0.5) * step) * (d / focal)
    samples.push({
      x: eye.x + f.x * d + r.x * a + u.x * b,
      y: eye.y + f.y * d + r.y * a + u.y * b,
      z: eye.z + f.z * d + r.z * a + u.z * b,
      front: facing[i] > 0,
    })
  }
  return samples
}
