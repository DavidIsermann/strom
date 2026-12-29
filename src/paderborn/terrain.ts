import * as T from 'three'
import { disposeGroup, Surface } from '../world/geometry'
import type { Circuit } from '../world/course'
import type { Checkpoint } from '../world/assembly'
import { seeded, type XYZ } from '../world/path'
import { cellSplit, depth, north, step, west, width, type Field } from './field'
import { groundMaterial } from './vegetation/ground'

/** Repeating fine grain for paths, roofs and verges, also in the offline build. */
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
 * the grid tightens to 3 m, returning to the same bilinear edges at the seam. */
function tile(field: Field, x0: number, z0: number, size: number, material: T.Material) {
  const coords: number[] = [],
    indices: number[] = []
  const vertices = new Map<number, number>()
  function vertex(i: number, j: number) {
    const key = (j * 4096 + i) * 8
    const found = vertices.get(key)
    if (found !== undefined) return found
    const n = coords.length / 3
    vertices.set(key, n)
    const x = west + i * step,
      z = north + j * step
    coords.push(x, field.ground(x, z), z)
    return n
  }
  for (let j = z0; j < Math.min(z0 + size, depth); j++) {
    for (let i = x0; i < Math.min(x0 + size, width); i++) {
      const count = field.detailed(i, j) ? cellSplit : 1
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
  geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  const mesh = new T.Mesh(geo, material)
  mesh.receiveShadow = true
  mesh.name = 'Paderborner Hochfläche'
  return mesh
}

export async function landscape(course: Circuit, field: Field, step: Checkpoint) {
  const root = new T.Group()
  root.name = 'Paderborn · Gelände'
  const soil = await groundMaterial()
  const span = 24
  try {
    for (let j = 0; j < depth; j += span) {
      for (let i = 0; i < width; i += span) root.add(tile(field, i, j, span, soil.material))
      if (j % (span * 3) === 0) await step()
    }
    const { westBank: left, eastBank: right } = course.geography
    const stream = new Surface(6)
    // Reach below both banks, so that the ground alone draws the water's edge.
    const wide = (a: XYZ, b: XYZ) => ({ x: a.x + (a.x - b.x) * 0.2, y: a.y, z: a.z + (a.z - b.z) * 0.2 })
    for (let i = 1; i < left.length; i++)
      stream.quad(
        wide(left[i - 1], right[i - 1]),
        wide(right[i - 1], left[i - 1]),
        wide(right[i], left[i]),
        wide(left[i], right[i]),
        0,
        i,
        12.6,
        1,
      )
    stream.build(
      root,
      new T.MeshStandardMaterial({ color: 0x537a78, roughness: 0.27, side: T.DoubleSide }),
      'Alme',
    )
    return {
      root,
      update() {},
      dispose() {
        disposeGroup(root)
        soil.dispose()
      },
    }
  } catch (e) {
    disposeGroup(root)
    soil.dispose()
    throw e
  }
}
