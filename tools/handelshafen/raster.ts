// A small software depth buffer: which surface does the rider see? CPU only, one thread.
import { type InstancedMesh, Matrix4, type Mesh, type Object3D, PerspectiveCamera } from 'three'
import type { Circuit } from '../../src/world/course'
import { type CameraView, rideCamera } from '../../src/world/rideCamera'

export const width = 960
export const height = 540
const near = 0.12 // src/world/renderer.ts

export interface Frame {
  /** Inverse view depth, 0 in the sky. */
  depth: Float32Array
  /** Index into `labels`, -1 in the sky. */
  owner: Int16Array
  labels: string[]
  /** World z of the surface. */
  south: Float32Array
}

export function look(course: Circuit, s: number, view: CameraView) {
  const { eye, target, fov } = rideCamera(course, s, view)
  const camera = new PerspectiveCamera(fov, width / height, near, 4250)
  camera.position.set(eye.x, eye.y, eye.z)
  camera.lookAt(target.x, target.y, target.z)
  camera.updateMatrixWorld()
  return new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
}

export function frame(): Frame {
  return {
    depth: new Float32Array(width * height),
    owner: new Int16Array(width * height).fill(-1),
    labels: [],
    south: new Float32Array(width * height),
  }
}

/** Draws every visible mesh below `root`. Sheets are opaque, so foliage hides more than in the app. */
export function draw(f: Frame, project: Matrix4, root: Object3D, include = (_: Mesh) => true) {
  const m = new Matrix4()
  const full = new Matrix4()
  const c = [0, 1, 2].map(() => new Float64Array(7))
  root.updateMatrixWorld(true)
  root.traverseVisible((node) => {
    const mesh = node as InstancedMesh
    if (!mesh.isMesh || !include(mesh)) return
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    if (!material || material.visible === false || material.opacity < 0.5) return
    const { position } = mesh.geometry.attributes
    const index = mesh.geometry.index
    const total = index ? index.count : position.count
    const start = mesh.geometry.drawRange.start
    const end = Math.min(total, start + mesh.geometry.drawRange.count)
    const label = f.labels.push(`${mesh.name}`) - 1
    const both = material.side === 2
    // Stands in for the partial coverage of railings.
    const sparse = !!mesh.geometry.attributes.lace
    const offset = material.polygonOffset ? (-material.polygonOffsetUnits * 2 ** -24) / near : 0
    for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count : 1); k++) {
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt(k, m)
        m.premultiply(mesh.matrixWorld)
      } else m.copy(mesh.matrixWorld)
      const w = m.elements
      const e = full.multiplyMatrices(project, m).elements
      if (mesh.isInstancedMesh) {
        // One corner far outside the picture is enough to skip small instances.
        const d = e[15]
        if (d < -40 || Math.abs(e[12]) > 1.6 * Math.abs(d) + 60) continue
      }
      for (let i = start; i < end; i += 3) {
        let ok = true
        for (let j = 0; j < 3; j++) {
          const n = index ? index.getX(i + j) : i + j
          const x = position.getX(n)
          const y = position.getY(n)
          const z = position.getZ(n)
          const d = e[3] * x + e[7] * y + e[11] * z + e[15]
          if (d < 0.3) {
            ok = false
            break
          }
          const q = c[j]
          q[0] = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / d + 1) * 0.5 * width
          q[1] = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / d) * 0.5 * height
          q[2] = 1 / d
          q[3] = w[0] * x + w[4] * y + w[8] * z
          q[4] = w[1] * x + w[5] * y + w[9] * z
          q[5] = w[2] * x + w[6] * y + w[10] * z
          q[6] = n
        }
        if (!ok) continue
        const [p, q, r] = c
        const area = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])
        if (!area || (area > 0 && !both)) continue
        const left = Math.max(0, Math.ceil(Math.min(p[0], q[0], r[0]) - 0.5))
        const right = Math.min(width - 1, Math.floor(Math.max(p[0], q[0], r[0]) - 0.5))
        const top = Math.max(0, Math.ceil(Math.min(p[1], q[1], r[1]) - 0.5))
        const bottom = Math.min(height - 1, Math.floor(Math.max(p[1], q[1], r[1]) - 0.5))
        if (left > right || top > bottom) continue
        for (let y = top; y <= bottom; y++)
          for (let x = left; x <= right; x++) {
            const a = x + 0.5 - p[0]
            const b = y + 0.5 - p[1]
            const s = (a * (r[1] - p[1]) - (r[0] - p[0]) * b) / area
            const t = ((q[0] - p[0]) * b - a * (q[1] - p[1])) / area
            if (s < 0 || t < 0 || s + t > 1) continue
            const d = p[2] + s * (q[2] - p[2]) + t * (r[2] - p[2]) + offset
            const at = y * width + x
            if (sparse && (x + 2 * y) % 5 > 1) continue
            if (d <= f.depth[at]) continue
            f.depth[at] = d
            f.owner[at] = label
            f.south[at] = (p[2] * p[5] * (1 - s - t) + q[2] * q[5] * s + r[2] * r[5] * t) / (d - offset)
          }
      }
    }
  })
}
