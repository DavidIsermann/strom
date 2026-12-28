// Which surface does the rider see at the harbour mouth? A small depth raster on the CPU with
// the real level of detail of the terrain, its morph and the depth bias of the riprap.
import {
  type BufferGeometry,
  Matrix4,
  type Mesh,
  type Object3D,
  PerspectiveCamera,
  Vector3,
} from 'three'
import type { buildMesh } from '../../src/terrain/mesh'
import type { Circuit } from '../../src/world/course'
import { type CameraView, rideCamera } from '../../src/world/rideCamera'

const width = 800
const height = 450
const near = 0.12 // src/world/renderer.ts

export type Terrain = ReturnType<typeof buildMesh>
export type Layer = 'terrain' | 'water' | 'bank'
type Seen = (
  layer: Layer,
  x: number,
  y: number,
  z: number,
  distance: number,
  /** Column and row of the sample. */
  at: [number, number],
) => void

/** 1920 × 1080 with 2 × 2 samples per pixel, as antialiasing resolves a line thinner than a pixel. */
export const fine = { width: 3840, height: 2160 }

export function look(
  course: Circuit,
  terrain: Terrain,
  bank: Object3D | null,
  s: number,
  view: CameraView,
  /** Fill the raster with the part of the fine picture around this point. */
  focus?: { x: number; y: number; z: number },
) {
  const rider = course.at(s)
  terrain.update(rider.x, rider.z)
  const { eye, target, fov } = rideCamera(course, s, view)
  const camera = new PerspectiveCamera(fov, width / height, near, 4250)
  camera.position.set(eye.x, eye.y, eye.z)
  camera.lookAt(target.x, target.y, target.z)
  camera.updateMatrixWorld()
  if (focus) {
    const { x, y } = new Vector3(focus.x, focus.y, focus.z).project(camera)
    const left = Math.round(((x + 1) * fine.width - width) / 2)
    const top = Math.round(((1 - y) * fine.height - height) / 2)
    camera.setViewOffset(fine.width, fine.height, left, top, width, height)
  }
  const project = new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  // Inverse distance, nearest wins. A depth unit of polygonOffset is 2^-24 of the depth range.
  const depth = new Float64Array(width * height)
  const point = new Float32Array(3 * width * height)
  const layers = new Uint8Array(width * height)
  const names: Layer[] = ['terrain', 'water', 'bank']
  const w = [0, 0, 0]
  const u = [0, 0, 0]
  const v = [0, 0, 0]
  const e = project.elements

  function triangle(p: Float64Array, layer: number, bias: number) {
    for (let k = 0; k < 3; k++) {
      const [x, y, z] = [p[3 * k], p[3 * k + 1], p[3 * k + 2]]
      const d = e[3] * x + e[7] * y + e[11] * z + e[15]
      if (d < 0.5) return
      w[k] = 1 / d
      u[k] = (((e[0] * x + e[4] * y + e[8] * z + e[12]) / d + 1) * width) / 2
      v[k] = ((1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / d) * height) / 2
    }
    const area = (u[1] - u[0]) * (v[2] - v[0]) - (u[2] - u[0]) * (v[1] - v[0])
    if (area >= 0) return // seen from behind
    const left = Math.max(0, Math.ceil(Math.min(...u) - 0.5))
    const right = Math.min(width - 1, Math.floor(Math.max(...u) - 0.5))
    const bottom = Math.min(height - 1, Math.floor(Math.max(...v) - 0.5))
    for (let j = Math.max(0, Math.ceil(Math.min(...v) - 0.5)); j <= bottom; j++)
      for (let i = left; i <= right; i++) {
        const [x, y] = [i + 0.5 - u[0], j + 0.5 - v[0]]
        const b = (x * (v[2] - v[0]) - (u[2] - u[0]) * y) / area
        const c = ((u[1] - u[0]) * y - x * (v[1] - v[0])) / area
        if (b < 0 || c < 0 || b + c > 1) continue
        const a = 1 - b - c
        const d = a * w[0] + b * w[1] + c * w[2]
        const at = j * width + i
        if (d + bias <= depth[at]) continue
        depth[at] = d + bias
        layers[at] = layer
        for (let k = 0; k < 3; k++)
          point[3 * at + k] = (a * w[0] * p[k] + b * w[1] * p[3 + k] + c * w[2] * p[6 + k]) / d
      }
  }

  const corners = new Float64Array(9)
  function draw(geometry: BufferGeometry, layer: number, bias = 0) {
    const { position, terrainMorph: morph } = geometry.attributes
    const index = geometry.index!
    const { start, count } = geometry.drawRange
    const end = Math.min(index.count, start + count)
    for (let i = start; i < end; i += 3) {
      for (let k = 0; k < 3; k++) {
        const n = index.getX(i + k)
        const [x, z] = [position.getX(n), position.getZ(n)]
        let y = position.getY(n)
        const radius = morph?.getX(n)
        if (radius) {
          const t = Math.min(1, Math.max(0, (Math.hypot(x - rider.x, z - rider.z) - radius + 6) / 6))
          y += morph.getY(n) * 0.005 * t * t * (3 - 2 * t)
        }
        corners.set([x, y, z], 3 * k)
      }
      triangle(corners, layer, bias)
    }
  }
  for (const chunk of terrain.root.children as Mesh<BufferGeometry>[]) draw(chunk.geometry, 0)
  for (let x = -2400; x < 0; x += 60)
    for (let z = -600; z < 2300; z += 60) {
      triangle(new Float64Array([x, 0, z, x, 0, z + 60, x + 60, 0, z]), 1, 0)
      triangle(new Float64Array([x + 60, 0, z, x, 0, z + 60, x + 60, 0, z + 60]), 1, 0)
    }
  bank?.traverse((object) => {
    const mesh = object as Mesh<BufferGeometry>
    if (!mesh.isMesh) return
    const { polygonOffset, polygonOffsetUnits } = mesh.material as {
      polygonOffset: boolean
      polygonOffsetUnits: number
    }
    draw(mesh.geometry, 2, polygonOffset ? (-polygonOffsetUnits * 2 ** -24) / near : 0)
  })

  const p = new Vector3()
  return (seen: Seen) => {
    for (let i = 0; i < depth.length; i++) {
      if (!depth[i]) continue
      p.fromArray(point, 3 * i)
      seen(names[layers[i]], p.x, p.y, p.z, p.distanceTo(camera.position), [
        i % width,
        Math.floor(i / width),
      ])
    }
  }
}
