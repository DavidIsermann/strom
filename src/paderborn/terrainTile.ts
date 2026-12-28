import * as T from 'three'
import { seeded } from '../world/path'
import type { Grid } from './corridor'

const palette = [0x87964e, 0x708741, 0xabaf56, 0xc3a766, 0x8c8a78, 0x91a158, 0x4e622f, 0x557061].map(
  (n) => new T.Color(n),
)

/** Repeating fine grain for the grass and stubble, also in the offline build. */
export function grain(seed: number, amount: number) {
  const random = seeded(seed)
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = pixels[i + 1] = pixels[i + 2] = 255 * (1 - amount * random() ** 2)
    pixels[i + 3] = 255
  }
  const map = new T.DataTexture(pixels, size, size)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

/** Farmland is sampled every 24 m. In cells along the road and the river
 * the grid tightens to 3 m, or 1.5 m in the Dubelohstraße cutting. */
interface Terrain {
  grid: Grid
  width: number
  depth: number
  ground: (x: number, z: number) => number
  subdivisions: (i: number, j: number) => number
}
export function tile(
  field: Terrain,
  x0: number,
  z0: number,
  size: number,
  material: T.Material,
  vertexColors = false,
) {
  const {
    grid: { x: west, z: north, cells, step },
    width,
    depth,
  } = field
  const coords: number[] = [],
    colors: number[] = [],
    indices: number[] = [],
    uv: number[] = []
  const vertices = new Map<number, number>()
  const rand = seeded((z0 + 1) * 65537 + x0)
  function vertex(i: number, j: number) {
    const key = (j * 4096 + i) * 8
    const found = vertices.get(key)
    if (found !== undefined) return found
    const n = coords.length / 3
    vertices.set(key, n)
    const x = west + i * step,
      z = north + j * step
    coords.push(x, field.ground(x, z), z)
    if (vertexColors) {
      uv.push(x / 8, z / 8)
      const c = palette[((cells[Math.round(j)][Math.round(i)] % 10) + 10) % 10]
      const light = 0.85 + rand() * 0.21
      colors.push(c.r * light, c.g * light, c.b * light)
    }
    return n
  }
  for (let j = z0; j < Math.min(z0 + size, depth); j++) {
    for (let i = x0; i < Math.min(x0 + size, width); i++) {
      const count = field.subdivisions(i, j)
      for (let z = 0; z < count; z++)
        for (let x = 0; x < count; x++) {
          const a = i + x / count,
            b = j + z / count,
            d = 1 / count
          const nw = vertex(a, b),
            ne = vertex(a + d, b),
            sw = vertex(a, b + d),
            se = vertex(a + d, b + d)
          indices.push(nw, sw, se, nw, se, ne)
        }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
  if (vertexColors) {
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  }
  geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  const mesh = new T.Mesh(geo, material)
  mesh.receiveShadow = true
  mesh.name = 'Paderborner Hochfläche'
  return mesh
}
