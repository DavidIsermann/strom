import type { XYZ } from '../path'

// Right triangles on a sparse lattice. Like the DGM meshes, split the
// hypotenuse in *both* incident faces. Only the quay needs one-metre cells.
const tile = 512
// Signed z in the Rhine survey, including the horizon, fits in 16 bits.
const stride = 65536
const key = (x: number, z: number) => stride * x + z

export function grid() {
  const vertices = new Map<number, number>()
  let minX = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity

  // At scale d a square centre depends on two opposite edge midpoints.
  // An edge midpoint in turn needs the centres of both adjacent squares.
  // Following these parents produces a conforming mesh without a dense DEM.
  function requireVertex(x: number, z: number) {
    const k = key(x, z)
    if (vertices.has(k)) return
    vertices.set(k, vertices.size)
    const d = (x | z) & -(x | z)
    if (!d || d >= tile) return
    const u = x & d ? d : 0
    const v = z & d ? d : 0
    if (u && v) {
      const dz = (x ^ z) & (2 * d) ? d : -d
      requireVertex(x - d, z - dz)
      requireVertex(x + d, z + dz)
    } else {
      requireVertex(x - v, z - u)
      requireVertex(x + v, z + u)
    }
  }

  function refine(a: XYZ, b: XYZ, pad: number, step: 1 | 2 | 4 | 8 | 32) {
    const x0 = Math.floor((Math.min(a.x, b.x) - pad) / step) * step
    const x1 = Math.ceil((Math.max(a.x, b.x) + pad) / step) * step
    const z0 = Math.floor((Math.min(a.z, b.z) - pad) / step) * step
    const z1 = Math.ceil((Math.max(a.z, b.z) + pad) / step) * step
    minX = Math.min(minX, x0)
    minZ = Math.min(minZ, z0)
    maxX = Math.max(maxX, x1)
    maxZ = Math.max(maxZ, z1)
    for (let x = x0; x <= x1; x += step) for (let z = z0; z <= z1; z += step) requireVertex(x, z)
  }

  function build() {
    const left = Math.floor(minX / tile) - 8,
      right = Math.ceil(maxX / tile) + 8
    const top = Math.floor(minZ / tile) - 8,
      bottom = Math.ceil(maxZ / tile) + 8
    for (let i = left; i <= right; i++)
      for (let j = top; j <= bottom; j++) requireVertex(i * tile, j * tile)

    const positions = new Float32Array(vertices.size * 3)
    for (const [k, i] of vertices) {
      const x = Math.round(k / stride)
      positions[i * 3] = x
      positions[i * 3 + 2] = k - x * stride
    }

    // A planar triangulation has fewer than two faces per vertex.
    const Index = vertices.size > 65535 ? Uint32Array : Uint16Array
    const indices = new Index(vertices.size * 6)
    let count = 0
    function draw(
      a: number,
      b: number,
      c: number,
      ia = vertices.get(a)!,
      ib = vertices.get(b)!,
      ic = vertices.get(c)!,
    ) {
      const m = (a + b) / 2
      const im = vertices.get(m)
      if (im === undefined) {
        indices[count++] = ia
        indices[count++] = ib
        indices[count++] = ic
      } else {
        draw(c, a, m, ic, ia, im)
        draw(b, c, m, ib, ic, im)
      }
    }
    const size = tile * stride
    for (let i = left; i < right; i++)
      for (let j = top; j < bottom; j++) {
        const a = key(i * tile, j * tile),
          b = a + size,
          c = b + tile,
          d = a + tile
        if ((i ^ j) & 1) {
          draw(b, d, c)
          draw(d, b, a)
        } else {
          draw(a, c, b)
          draw(c, a, d)
        }
      }

    // Follow the same splits with barycentric weights. Road shoulders,
    // tree roots and building foundations see exactly the rendered plane.
    const height = (k: number) => positions[3 * vertices.get(k)! + 1]
    function ground(x: number, z: number) {
      const s = x / tile,
        t = z / tile
      const i = Math.floor(s),
        j = Math.floor(t)
      if (i < left || i >= right || j < top || j >= bottom) return 6
      const flip = (i ^ j) & 1
      const u = flip ? 1 - (s - i) : s - i,
        v = t - j
      const origin = key(i * tile, j * tile)
      let a = origin + (flip ? size : 0)
      let b = origin + (flip ? 0 : size) + tile
      let c = u > v ? b - tile : a + tile
      let wa = 1 - Math.max(u, v),
        wb = Math.min(u, v),
        wc = Math.abs(u - v)
      for (;;) {
        const m = (a + b) / 2
        if (!vertices.has(m)) return wa * height(a) + wb * height(b) + wc * height(c)
        const next = 2 * Math.min(wa, wb)
        if (wa >= wb) {
          b = a
          a = c
          wb = wa - wb
          wa = wc
        } else {
          a = b
          b = c
          wa = wb - wa
          wb = wc
        }
        c = m
        wc = next
      }
    }
    return { positions, indices: indices.subarray(0, count), ground }
  }
  return { refine, build }
}
