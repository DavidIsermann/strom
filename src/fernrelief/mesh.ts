import * as THREE from 'three'
import { groundSampler, pageSize, tileSize, X, Z, type Field, type Tile } from './field'

const budget = 125_000
const reach = 3040
const perPage = pageSize / tileSize
const capacity = budget + 4 * (2 * Math.ceil(reach / tileSize) + 2) ** 2

export function buildMesh(field: Field, material: THREE.Material) {
  const ground = groundSampler(field)
  const root = new THREE.Group()
  root.name = 'Rhein · Golzheim – Uerdingen · DGM1'
  const positions = new THREE.BufferAttribute(new Float32Array(3 * capacity), 3)
  const normals = new THREE.BufferAttribute(new Int8Array(3 * capacity), 3, true)
  const morph = new THREE.BufferAttribute(new Float32Array(2 * capacity), 2)
  const indices = new THREE.BufferAttribute(new Uint32Array(3 * budget), 1)
  const staging = [positions, normals, morph, indices]
  const attributes = staging.map((attr) => attr.clone())
  for (const attr of attributes) attr.setUsage(THREE.DynamicDrawUsage)
  const pages: Page[] = []
  for (let j = 0; j < field.depth; j += perPage) {
    for (let i = 0; i < field.width; i += perPage) {
      const x = X + i * tileSize,
        z = Z + j * tileSize
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', attributes[0])
      geometry.setAttribute('normal', attributes[1])
      geometry.setAttribute('collapse', attributes[2])
      geometry.setIndex(attributes[3])
      geometry.boundingBox = new THREE.Box3(
        new THREE.Vector3(x, -4, z),
        new THREE.Vector3(x + pageSize, 80, z + pageSize),
      )
      geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere())
      const mesh = new THREE.Mesh(geometry, material)
      mesh.receiveShadow = true
      mesh.matrixAutoUpdate = false
      pages.push({ x, z, i, j, mesh, photo: field.tiles[j * field.width + i].photo })
    }
  }

  let first = 0,
    next = 0,
    count = 0,
    originX = 0,
    originZ = 0,
    cx = Infinity,
    cz = Infinity
  let tile: Tile, edgeNormals: Int8Array
  const borders: Int8Array[] = []
  const lookup = new Int32Array((tileSize + 1) ** 2)
  function vertex(p: number, collapseY = 0, radius = 0) {
    if (lookup[p] >= first) return lookup[p]
    const id = next++
    lookup[p] = id
    const { step, stride, heights: h } = tile
    const u = p % stride,
      v = (p / stride) | 0
    const x = originX + u * step,
      z = originZ + v * step
    positions.setXYZ(id, x, h[p] * 0.01, z)
    morph.setXY(id, collapseY, radius)
    const n = normals.array
    if (!u || !v || u === stride - 1 || v === stride - 1) {
      // Share a consistent normal at resolution changes. Cache only the
      // perimeter as it is reused at every LOD, even on distant tiles.
      const k = 3 * (!u ? v : !v ? stride + u : u === stride - 1 ? 2 * stride + v : 3 * stride + u)
      if (!edgeNormals[k + 1]) {
        const nx = (ground(x - 1, z) - ground(x + 1, z)) * 0.5
        const nz = (ground(x, z - 1) - ground(x, z + 1)) * 0.5
        const scale = 127 / Math.sqrt(1 + nx * nx + nz * nz)
        edgeNormals[k] = Math.round(nx * scale)
        edgeNormals[k + 1] = Math.round(scale)
        edgeNormals[k + 2] = Math.round(nz * scale)
      }
      n[3 * id] = edgeNormals[k]
      n[3 * id + 1] = edgeNormals[k + 1]
      n[3 * id + 2] = edgeNormals[k + 2]
    } else {
      const nx = h[p - 1] - h[p + 1],
        nz = h[p - stride] - h[p + stride],
        ny = 200 * step
      const scale = 127 / Math.sqrt(nx * nx + ny * ny + nz * nz)
      n[3 * id] = Math.round(nx * scale)
      n[3 * id + 1] = Math.round(ny * scale)
      n[3 * id + 2] = Math.round(nz * scale)
    }
    return id
  }

  function triangle(a: number, b: number, c: number, level: number) {
    if (level > 0) {
      const m = (a + b) >> 1
      const radius = tile.radii[m]
      const x = originX + (m % tile.stride) * tile.step
      const z = originZ + ((m / tile.stride) | 0) * tile.step
      if ((x - cx) ** 2 + (z - cz) ** 2 < radius * radius) {
        // Fade between the parent edge and the finer height in the shader.
        vertex(m, (tile.heights[a] + tile.heights[b]) * 0.005, radius)
        triangle(c, a, m, level - 1)
        triangle(b, c, m, level - 1)
        return
      }
    }
    indices.array[count++] = lookup[a]
    indices.array[count++] = lookup[b]
    indices.array[count++] = lookup[c]
  }

  const ends = new Uint32Array(pages.length)
  function* collect(x: number, z: number) {
    cx = x
    cz = z
    lookup.fill(-1)
    count = next = 0
    let chunk = 0,
      limit = 18000
    for (const { x: px, z: pz, i, j } of pages) {
      if (
        px < cx + reach &&
        px + pageSize > cx - reach &&
        pz < cz + reach &&
        pz + pageSize > cz - reach
      ) {
        for (let row = j; row < Math.min(j + perPage, field.depth); row++) {
          originZ = Z + row * tileSize
          for (let col = i; col < Math.min(i + perPage, field.width); col++) {
            originX = X + col * tileSize
            if ((originX + tileSize / 2 - x) ** 2 + (originZ + tileSize / 2 - z) ** 2 > reach * reach)
              continue
            first = next
            const key = row * field.width + col
            tile = field.tiles[key]
            edgeNormals = borders[key] ??= new Int8Array(12 * tile.stride)
            const end = tile.heights.length - 1
            vertex(0)
            vertex(end)
            vertex(tile.stride - 1)
            vertex(end - tile.stride + 1)
            const level = tile.step === 1 ? 14 : 10
            triangle(0, end, tile.stride - 1, level)
            triangle(end, 0, end - tile.stride + 1, level)
            if (count >= limit) {
              limit = count + 18000
              yield
            }
          }
        }
      }
      ends[chunk++] = count
    }
    if (count > indices.count || next > capacity)
      throw new Error('Long terrain triangle budget exceeded')
    let start = 0
    for (let i = 0; i < pages.length; i++) {
      const { mesh } = pages[i]
      mesh.geometry.setDrawRange(start, ends[i] - start)
      if (ends[i] > start) {
        if (!mesh.parent) root.add(mesh)
      } else if (mesh.parent) mesh.removeFromParent()
      start = ends[i]
    }
    // Publish all draw ranges and vertex buffers together. The GPU sees a
    // single consistent mesh while the next LOD is being prepared.
    for (let i = 0; i < attributes.length; i++) {
      const attr = attributes[i],
        back = staging[i]
      const prev = attr.array
      attr.array = back.array
      back.array = prev
      attr.clearUpdateRanges()
      attr.addUpdateRange(0, back === indices ? count : next * attr.itemSize)
      attr.needsUpdate = true
    }
  }

  let pending: Generator | undefined
  let lastX = Infinity,
    lastZ = Infinity
  function update(x: number, z: number) {
    const moved = (x - lastX) ** 2 + (z - lastZ) ** 2
    if (!pending && moved < 12.25) return
    // Spread normal riding updates over several frames. Jumps (including
    // the initial placement) still produce an immediately usable mesh.
    if (!pending || (x - cx) ** 2 + (z - cz) ** 2 > 36) pending = collect(x, z)
    do {
      if (pending.next().done) {
        pending = undefined
        lastX = cx
        lastZ = cz
        break
      }
    } while (moved >= 36)
  }

  function dispose() {
    root.removeFromParent()
    root.clear()
    for (const page of pages) page.mesh.geometry.dispose()
  }
  return { root, update, dispose, pages, ground }
}

export type Page = {
  x: number
  z: number
  i: number
  j: number
  photo: boolean
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>
}
