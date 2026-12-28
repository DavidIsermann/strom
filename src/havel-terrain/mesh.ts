import * as THREE from 'three'
import { columns, rows, sampler, size, X, Z, type Field } from './field'
import { fixed } from './road'

const reach = 4000,
  block = 8,
  extent = size * block

function buffers(capacity: number) {
  const vertices = capacity + 4 * (2 * Math.ceil(reach / size) + 2) ** 2
  const p = new THREE.BufferAttribute(new Float32Array(3 * vertices), 3)
  const n = new THREE.BufferAttribute(new Int8Array(3 * vertices), 3, true)
  const parent = new THREE.BufferAttribute(new Int8Array(3 * vertices), 3, true)
  const morph = new THREE.BufferAttribute(new Int16Array(2 * vertices), 2)
  const edge = new THREE.BufferAttribute(new Uint8Array(vertices), 1, true)
  const index = new THREE.BufferAttribute(new Uint32Array(3 * capacity), 1)
  const attributes = [p, n, parent, morph, edge, index]
  for (const attr of attributes) attr.setUsage(THREE.DynamicDrawUsage)
  function bind(g: THREE.BufferGeometry) {
    g.setAttribute('position', p)
    g.setAttribute('normal', n)
    g.setAttribute('havelParent', parent)
    g.setAttribute('havelMorph', morph)
    g.setAttribute('havelEdge', edge)
    g.setIndex(index)
  }
  return { p, n, parent, morph, edge, index, attributes, bind }
}

export function mesh(field: Field, material: THREE.Material) {
  const ground = sampler(field)
  const { offsets, steps, heights: h, radii, verge } = field
  const root = new THREE.Group()
  root.name = field.measured ? 'Grunewald · Berlin DGM1' : 'Grunewald · Basismodell'
  let capacity = 104_000
  let front = buffers(capacity),
    back = buffers(capacity)
  const pages: { i: number; j: number; x: number; z: number; page: THREE.Mesh; end: number }[] = []
  for (let j = 0; j < rows; j += block) {
    for (let i = 0; i < columns; i += block) {
      const x = X + i * size,
        z = Z + j * size
      const g = new THREE.BufferGeometry()
      front.bind(g)
      g.boundingBox = new THREE.Box3(
        new THREE.Vector3(x, -4, z),
        new THREE.Vector3(x + extent, 105, z + extent),
      )
      g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere())
      const page = new THREE.Mesh(g, material)
      page.receiveShadow = true
      page.matrixAutoUpdate = false
      pages.push({ i, j, x, z, page, end: 0 })
    }
  }

  let first = 0,
    next = 0,
    indices = 0
  let cx = 0,
    cz = 0,
    ox = 0,
    oz = 0,
    start = 0,
    step = 0,
    stride = 0
  let border: Uint8Array | undefined
  const normalCache: Int8Array[] = []
  let rim: Int8Array
  const local = new Int32Array((size + 1) ** 2)
  function vertex(v: number, a = 0, b = 0, radius = 0) {
    if (local[v] >= first) return
    const id = (local[v] = next++)
    const u = v % stride,
      w = (v / stride) | 0,
      p = start + v
    const x = ox + u * step,
      z = oz + w * step
    back.p.setXYZ(id, x, h[p] * 0.01, z)
    back.edge.array[id] = border?.[v] ?? 0
    const n = back.n.array,
      k = 3 * id
    if (u && w && u < stride - 1 && w < stride - 1) {
      const dx = h[p - 1] - h[p + 1],
        dz = h[p - stride] - h[p + stride],
        dy = 200 * step
      const scale = 127 / Math.sqrt(dx * dx + dy * dy + dz * dz)
      n[k] = Math.round(dx * scale)
      n[k + 1] = Math.round(dy * scale)
      n[k + 2] = Math.round(dz * scale)
    } else {
      // The many far tiles use mostly perimeter vertices. Cache their
      // cross-tile normals instead of repeating four height queries each.
      const j = 3 * (!u ? w : !w ? stride + u : u === stride - 1 ? 2 * stride + w : 3 * stride + u)
      if (!rim[j + 1]) {
        const dx = ground(x - 1, z) - ground(x + 1, z)
        const dz = ground(x, z - 1) - ground(x, z + 1)
        const scale = 127 / Math.sqrt(dx * dx + 4 + dz * dz)
        rim[j] = Math.round(dx * scale)
        rim[j + 1] = Math.round(2 * scale)
        rim[j + 2] = Math.round(dz * scale)
      }
      n[k] = rim[j]
      n[k + 1] = rim[j + 1]
      n[k + 2] = rim[j + 2]
    }
    if (radius && radius < fixed) {
      back.morph.setXY(id, h[start + a] + h[start + b], radius)
      const l = 3 * local[a],
        r = 3 * local[b]
      for (let i = 0; i < 3; i++) back.parent.array[k + i] = (n[l + i] + n[r + i]) * 0.5
    } else {
      back.morph.setXY(id, 0, 0)
    }
  }

  function triangle(a: number, b: number, c: number, level: number) {
    if (level) {
      const v = (a + b) >> 1,
        radius = radii[start + v]
      const dx = ox + (v % stride) * step - cx,
        dz = oz + ((v / stride) | 0) * step - cz
      if (dx * dx + dz * dz < radius * radius) {
        vertex(v, a, b, radius)
        triangle(c, a, v, level - 1)
        triangle(b, c, v, level - 1)
        return
      }
    }
    const ids = back.index.array
    ids[indices++] = local[a]
    ids[indices++] = local[b]
    ids[indices++] = local[c]
  }

  function tile(id: number) {
    first = next
    start = offsets[id]
    step = steps[id]
    stride = size / step + 1
    border = verge[id]
    rim = normalCache[id] ??= new Int8Array(12 * stride)
    const end = stride * stride - 1,
      level = 2 * Math.log2(stride - 1)
    vertex(0)
    vertex(end)
    vertex(stride - 1)
    vertex(end - stride + 1)
    triangle(0, end, stride - 1, level)
    triangle(end, 0, end - stride + 1, level)
  }

  // Assemble the next view without touching visible draw ranges. For normal
  // riding each frame does only one slice. A jump publishes immediately.
  function* collect(x: number, z: number): Generator<void, void> {
    cx = x
    cz = z
    local.fill(-1)
    indices = next = 0
    let slice = 18_000
    for (const area of pages) {
      if (
        area.x <= x + reach &&
        area.x + extent >= x - reach &&
        area.z <= z + reach &&
        area.z + extent >= z - reach
      ) {
        for (let j = area.j; j < area.j + block; j++) {
          oz = Z + j * size
          for (let i = area.i; i < area.i + block; i++) {
            ox = X + i * size
            if ((ox + size / 2 - x) ** 2 + (oz + size / 2 - z) ** 2 > reach ** 2) continue
            tile(j * columns + i)
            if (indices >= slice) {
              slice = indices + 18_000
              yield
            }
          }
        }
      }
      area.end = indices
    }
    if (indices > back.index.count || next > back.p.count) {
      // Only exceptional views need larger buffers. No partial upload.
      capacity = Math.ceil(Math.max(indices / 3, next) * 1.12)
      back = buffers(capacity)
      yield* collect(x, z)
      return
    }
    if (front.index.count !== back.index.count) {
      front = buffers(capacity)
      for (const { page } of pages) {
        page.geometry.dispose()
        front.bind(page.geometry)
      }
    }
    let from = 0
    for (const { page, end } of pages) {
      page.geometry.setDrawRange(from, end - from)
      if (end > from) {
        if (!page.parent) root.add(page)
      } else if (page.parent) page.removeFromParent()
      from = end
    }
    for (let i = 0; i < front.attributes.length; i++) {
      const visible = front.attributes[i],
        staging = back.attributes[i]
      const old = visible.array
      visible.array = staging.array
      staging.array = old
      visible.clearUpdateRanges()
      visible.addUpdateRange(0, visible === front.index ? indices : next * visible.itemSize)
      visible.needsUpdate = true
    }
  }

  let lastX = Infinity,
    lastZ = Infinity
  let pending: Generator<void, void> | undefined
  function update(x: number, z: number) {
    const moved = (x - lastX) ** 2 + (z - lastZ) ** 2
    if (!pending && moved < 3.5 ** 2) return
    if (!pending || (x - cx) ** 2 + (z - cz) ** 2 > 6 ** 2) pending = collect(x, z)
    do {
      if (pending.next().done) {
        lastX = cx
        lastZ = cz
        pending = undefined
        break
      }
    } while (moved >= 6 ** 2)
  }

  function dispose() {
    pending = undefined
    root.removeFromParent()
    root.clear()
    for (const { page } of pages) page.geometry.dispose()
  }
  return { root, update, ground, dispose }
}
